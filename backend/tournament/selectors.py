from collections import defaultdict
from django.db.models import F
from django.utils import timezone
from .models import Edition, Player
from .services.standings import standings


def public_edition(slug=None):
    qs = Edition.objects.filter(published=True)
    return (qs.filter(slug=slug) if slug else qs).order_by("-is_active", "-pk").first()


def match_data(match, players):
    revision = match.approved_revision if match.status == "finished" else None
    if revision and (revision.state != "approved" or revision.match_id != match.pk):
        revision = None
    return {
        "id": match.pk, "stage": match.get_stage_display(), "stage_code": match.stage, "status": match.status,
        "is_live": match.is_live, "live_score": match.live_score,
        "live_scorers": match.live_scorers, "live_assists": match.live_assists,
        "kickoff": match.kickoff, "home": match.home.name if match.home_id else match.home_label or "TBD",
        "away": match.away.name if match.away_id else match.away_label or "TBD", "home_id": match.home_id, "away_id": match.away_id,
        "venue": match.edition.venue, "score": [revision.home_score + (revision.extra_home or 0), revision.away_score + (revision.extra_away or 0)] if revision else None,
        "regulation_score": [revision.home_score, revision.away_score] if revision else None,
        "extra_time_score": [revision.extra_home, revision.extra_away] if revision and revision.extra_home is not None else None,
        "shootout_score": [revision.shootout_home, revision.shootout_away] if revision and revision.shootout_home is not None else None,
        "result_revision": revision.pk if revision else None, "result_published_at": revision.decided_at if revision else None,
        "statistics": [dict(stat, name=players[stat["player"]].name, team_id=players[stat["player"]].team_id) for stat in revision.statistics if stat["player"] in players and players[stat["player"]].team_id in (match.home_id, match.away_id)] if revision else [],
    }


def overview(edition):
    teams = list(edition.teams.order_by("name"))
    matches = list(edition.matches.filter(published=True).select_related("home", "away", "approved_revision", "edition").order_by(F("kickoff").asc(nulls_last=True), "pk"))
    players = {p.pk: p for p in Player.objects.filter(team__edition=edition, published=True).select_related("team")}
    public_matches = [match_data(m, players) for m in matches]
    totals = defaultdict(lambda: dict(goals=0, assists=0, clean_sheets=0))
    for match in public_matches:
        for stat in match["statistics"]:
            for metric in ("goals", "assists", "clean_sheets"):
                totals[stat["player"]][metric] += int(stat["clean_sheet"]) if metric == "clean_sheets" else stat[metric]
    leaders = {}
    for metric in ("goals", "assists", "clean_sheets"):
        ranked = sorted((pid for pid in totals if totals[pid][metric] and (metric != "clean_sheets" or players[pid].is_keeper)), key=lambda pid: (-totals[pid][metric], players[pid].name.casefold(), pid))
        leaders[metric] = [dict(id=pid, name=players[pid].name, team=players[pid].team.name, total=totals[pid][metric]) for pid in ranked]
    groups = standings(teams, matches)
    from .services.progression import qualifying_order
    for group in ("A", "B"):
        order = qualifying_order(edition, matches, group, groups[group])
        if order and set(order) == {row["id"] for row in groups[group]}:
            groups[group].sort(key=lambda row: order.index(row["id"]))
    return dict(name=edition.name, slug=edition.slug, matches=public_matches, standings=groups, leaders=leaders,
        teams=[dict(id=t.pk, name=t.name, sponsor=t.sponsor, group=t.group) for t in teams],
        news=list(edition.news.filter(published_at__lte=timezone.now()).order_by("-published_at", "-pk").values("id", "title", "body", "published_at")),
        venue=edition.venue, data_revision=edition.data_revision, updated_at=edition.updated_at, rules_status="confirmed" if edition.rules_confirmed else "pending",
        rules_text=edition.rules_text if edition.rules_confirmed else "", qualification_rules_confirmed=edition.qualification_rules_confirmed, qualification_status=edition.progression_status)
