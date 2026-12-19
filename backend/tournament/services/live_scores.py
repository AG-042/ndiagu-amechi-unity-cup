from django.db import transaction
from django.db.models import F
from django.utils import timezone

from ..models import Edition, Match
from .results import audit, require

# Live edits go public immediately, just like self-publishing an official result.
LIVE_PERMISSIONS = ("submit_result", "approve_result", "publish_own_result")


class LiveConflict(Exception):
    pass


@transaction.atomic
def update_live_score(user, match_id, action, match_version, live_version, home_score=None, away_score=None):
    for permission in LIVE_PERMISSIONS:
        require(user, permission)

    edition_id = Match.objects.values_list("edition_id", flat=True).get(pk=match_id)
    edition = Edition.objects.select_for_update().get(pk=edition_id)
    match = Match.objects.select_for_update().get(pk=match_id)
    if match.edition_id != edition.pk or match.version != match_version or match.live_version != live_version:
        raise LiveConflict("The fixture or live score changed. Refresh before retrying.")

    if (not edition.published or not match.published or match.status != "scheduled"
            or not match.home_id or not match.away_id or match.approved_revision_id
            or match.home_score is not None or match.away_score is not None):
        raise LiveConflict("Only scheduled, published fixtures with two teams can be scored live.")

    if action == "start":
        if match.is_live:
            raise LiveConflict("The match is already live.")
        home_score, away_score = 0, 0
    elif action != "score" or not match.is_live:
        raise LiveConflict("Start the match before updating its live score.")

    if match.live_score == [home_score, away_score]:
        return match

    Match.objects.filter(pk=match.pk).update(
        live_home_score=home_score,
        live_away_score=away_score,
        live_version=F("live_version") + 1,
    )
    audit(user, "match started" if action == "start" else "live score updated", match, f"{home_score}–{away_score}")
    Edition.objects.filter(pk=edition.pk).update(data_revision=F("data_revision") + 1, updated_at=timezone.now())
    match.refresh_from_db()
    return match
