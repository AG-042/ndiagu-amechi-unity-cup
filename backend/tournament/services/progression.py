from itertools import combinations
from django.core.exceptions import ValidationError
from django.db import transaction
from django.db.models import F
from django.utils import timezone
from ..models import Edition, Match, QualificationDecision
from .standings import standings
from .results import audit, require


def completed_groups(edition):
    teams = list(edition.teams.order_by("pk"))
    groups = {g: [t for t in teams if t.group == g] for g in ("A", "B")}
    matches = list(edition.matches.filter(stage="group", published=True).exclude(status="cancelled").select_related("approved_revision", "home", "away"))
    if len(teams) != 6 or any(len(group) != 3 for group in groups.values()) or len(matches) != 6:
        return None
    for group in groups.values():
        ids = {t.pk for t in group}
        fixtures = [m for m in matches if m.home_id in ids and m.away_id in ids]
        expected = {tuple(sorted(pair)) for pair in combinations(ids, 2)}
        if len(fixtures) != 3 or {tuple(sorted((m.home_id, m.away_id))) for m in fixtures} != expected:
            return None
    if any(not m.published or m.status != "finished" or not m.approved_revision or m.approved_revision.state != "approved" for m in matches):
        return None
    return teams, matches, standings(teams, matches)


def fingerprint(matches, ids):
    return [[m.pk, m.approved_revision_id] for m in sorted(matches, key=lambda m: m.pk) if m.stage == "group" and m.home_id in ids]


def metric(row):
    return row["points"], row["gd"], row["gf"]


def qualifying_order(edition, matches, group, rows):
    if len({metric(r) for r in rows}) == len(rows):
        return [r["id"] for r in rows]
    decision = edition.qualification_decisions.filter(group=group).first()
    ids = {r["id"] for r in rows}
    if decision and decision.source_revisions == fingerprint(matches, ids):
        return decision.team_order
    return None


def winner(match):
    revision = match.approved_revision
    if not revision or match.status != "finished" or revision.state != "approved" or not match.published:
        return None
    home, away = revision.home_score + (revision.extra_home or 0), revision.away_score + (revision.extra_away or 0)
    if home != away:
        return match.home_id if home > away else match.away_id
    # A recorded shootout is reviewed separately; no winner is inferred from the clock.
    if revision.shootout_home is not None and revision.shootout_home != revision.shootout_away:
        return match.home_id if revision.shootout_home > revision.shootout_away else match.away_id
    return None


def bracket_match(edition, slot, stage):
    match = edition.matches.filter(bracket_slot=slot).first()
    if match:
        return match
    unslotted = list(edition.matches.filter(stage=stage, bracket_slot="").order_by("pk"))
    if unslotted:
        match = unslotted[0]
        Match.objects.filter(pk=match.pk).update(bracket_slot=slot)
        match.bracket_slot = slot
        return match
    return Match.objects.create(edition=edition, stage=stage, bracket_slot=slot, home_label="To be confirmed", away_label="To be confirmed", published=True)


def assign(edition, match, home, away, actor):
    if (match.home_id, match.away_id) == (home, away):
        return True
    if match.is_live or match.revisions.exists() or ((match.home_id or match.away_id) and not match.auto_assigned):
        return False  # Never silently replace manually assigned or played participants.
    Match.objects.filter(pk=match.pk).update(home_id=home, away_id=away, auto_assigned=True, version=F("version") + 1)
    match.refresh_from_db()
    audit(actor, "automatic bracket assignment", match, f"{match.bracket_slot}: teams {home} and {away}; points, goal difference, goals scored; crossed semifinals.")
    Edition.objects.filter(pk=edition.pk).update(data_revision=F("data_revision") + 1, updated_at=timezone.now())
    return True


def invalidate_unplayed(edition, actor):
    conflict = False
    for match in edition.matches.filter(auto_assigned=True):
        if not match.home_id and not match.away_id:
            continue
        if match.is_live or match.revisions.exists():
            conflict = True
            continue
        Match.objects.filter(pk=match.pk).update(home=None, away=None, version=F("version") + 1)
        audit(actor, "automatic assignment withdrawn", match, "Group completion or qualification decision changed; date preserved.")
        Edition.objects.filter(pk=edition.pk).update(data_revision=F("data_revision") + 1, updated_at=timezone.now())
    return conflict


@transaction.atomic
def advance(edition_id, actor):
    edition = Edition.objects.select_for_update().get(pk=edition_id)
    state = "waiting_groups"
    completed = completed_groups(edition)
    if not edition.qualification_rules_confirmed:
        state = "rules_pending"
    elif completed:
        _, matches, tables = completed
        orders = {g: qualifying_order(edition, matches, g, tables[g]) for g in ("A", "B")}
        if not all(orders.values()):
            state = "unresolved_tie"
        else:
            first, second = bracket_match(edition, "semi1", "semi"), bracket_match(edition, "semi2", "semi")
            if not assign(edition, first, orders["A"][0], orders["B"][1], actor) or not assign(edition, second, orders["B"][0], orders["A"][1], actor):
                state = "manual_bracket_conflict"
            else:
                state = "waiting_semifinals"
                first.refresh_from_db(); second.refresh_from_db()
                home, away = winner(first), winner(second)
                third = edition.matches.filter(stage="third", published=True).exclude(status="cancelled").first()
                if home and away:
                    final = bracket_match(edition, "final", "final")
                    # The playoff is optional by edition; only the organizer schedules it.
                    # Derive the losers from the same approved semifinal results as the finalists.
                    third_ok = not third or assign(edition, third,
                        first.away_id if home == first.home_id else first.home_id,
                        second.away_id if away == second.home_id else second.home_id, actor)
                    if assign(edition, final, home, away, actor) and third_ok:
                        state = "completed" if winner(final) else "final_tie_pending" if final.status == "finished" else "final_ready"
                    else:
                        state = "manual_bracket_conflict"
                else:
                    downstream = edition.matches.filter(stage__in=("final", "third"), auto_assigned=True)
                    for match in downstream:
                        if not match.home_id and not match.away_id:
                            continue
                        if match.is_live or match.revisions.exists():
                            state = "manual_bracket_conflict"
                            continue
                        Match.objects.filter(pk=match.pk).update(home=None, away=None, version=F("version") + 1)
                        audit(actor, "automatic assignment withdrawn", match, "Semifinal winner no longer confirmed; date preserved.")
                        Edition.objects.filter(pk=edition.pk).update(data_revision=F("data_revision") + 1, updated_at=timezone.now())
                    if state != "manual_bracket_conflict" and any(m.status == "finished" and not winner(m) for m in (first, second)):
                        state = "knockout_tie_pending"
    if state in ("waiting_groups", "rules_pending", "unresolved_tie") and invalidate_unplayed(edition, actor):
        state = "manual_bracket_conflict"
    Edition.objects.filter(pk=edition.pk).update(progression_status=state)
    return state


@transaction.atomic
def resolve_tie(user, edition_id, group, team_order, note):
    require(user, "approve_result")
    edition = Edition.objects.select_for_update().get(pk=edition_id)
    completed = completed_groups(edition)
    if not completed:
        raise ValidationError("Publish the complete six-match group schedule and approve every group result first.")
    if group not in ("A", "B") or not isinstance(team_order, list) or any(type(pk) is not int for pk in team_order) or not isinstance(note, str) or not note.strip():
        raise ValidationError("Choose a group, all three team positions and a reason.")
    _, matches, tables = completed
    rows = tables[group]
    by_id = {r["id"]: r for r in rows}
    if len(team_order) != 3 or set(team_order) != set(by_id):
        raise ValidationError("Select each group team exactly once.")
    if [metric(by_id[pk]) for pk in team_order] != [metric(r) for r in rows]:
        raise ValidationError("Only teams tied on points, goal difference and goals scored can change order.")
    decision = QualificationDecision.objects.create(edition=edition, group=group, team_order=team_order, note=note, source_revisions=fingerprint(matches, set(by_id)), author=user)
    audit(user, "group tie resolved", decision, note)
    Edition.objects.filter(pk=edition.pk).update(data_revision=F("data_revision") + 1, updated_at=timezone.now())
    advance(edition.pk, user)
    return decision
