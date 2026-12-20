from django.core.exceptions import PermissionDenied, ValidationError
from django.db import transaction
from django.db.models import F
from django.utils import timezone
from ..models import ControlAudit, Edition, Match, ResultRevision


def require(user, permission):
    if not user.is_active or not user.is_staff or not user.has_perm(f"tournament.{permission}"):
        raise PermissionDenied("Your account does not have permission for this action.")


def audit(user, action, obj, note=""):
    ControlAudit.objects.create(actor=user, action=action, object_type=obj._meta.model_name, object_id=obj.pk, note=note)


@transaction.atomic
def create_revision(user, match_id, expected_version, **values):
    require(user, "submit_result")
    match = Match.objects.select_for_update().get(pk=match_id)
    if match.version != expected_version:
        raise ValidationError("The match changed. Refresh before entering a result.")
    revision = ResultRevision(match=match, author=user, base_revision_id=match.approved_revision_id,
                              match_version=match.version, **values)
    revision.save()
    audit(user, "result drafted", revision)
    return revision


@transaction.atomic
def submit_revision(user, revision_id):
    require(user, "submit_result")
    revision = ResultRevision.objects.select_for_update().select_related("match").get(pk=revision_id)
    if revision.author_id != user.pk:
        raise PermissionDenied("Only the author may submit this draft.")
    revision.full_clean()
    if revision.match.version != revision.match_version:
        raise ValidationError("The match changed. Create a new revision from the current match.")
    changed = ResultRevision.objects.filter(pk=revision.pk, state="draft").update(state="submitted", submitted_at=timezone.now())
    if not changed:
        raise ValidationError("Only a draft can be submitted.")
    audit(user, "result submitted", revision)
    revision.refresh_from_db()
    return revision


@transaction.atomic
def decide_revision(user, revision_id, approve, note=""):
    require(user, "approve_result")
    source = ResultRevision.objects.select_related("match").get(pk=revision_id)
    Edition.objects.select_for_update().get(pk=source.match.edition_id)
    revision = ResultRevision.objects.select_for_update().select_related("match").get(pk=revision_id)
    match = Match.objects.select_for_update().get(pk=revision.match_id)
    if revision.state != "submitted":
        raise ValidationError("Only a submitted result can be reviewed.")
    if revision.author_id == user.pk and not user.has_perm("tournament.publish_own_result"):
        raise PermissionDenied("A different organizer must review your result.")
    if not approve and not note.strip():
        raise ValidationError("Give the editor a reason for rejection.")
    if approve:
        revision.full_clean()
        changed = Match.objects.filter(pk=match.pk, version=revision.match_version,
                                       approved_revision_id=revision.base_revision_id).update(
            approved_revision=revision, status="finished", published=True, version=F("version") + 1,
            live_home_score=None, live_away_score=None, live_details={}, live_version=F("live_version") + 1,
            home_score=revision.home_score + (revision.extra_home or 0),
            away_score=revision.away_score + (revision.extra_away or 0))
        if not changed:
            raise ValidationError("A newer match or result is already published. Create a new revision.")
        Edition.objects.filter(pk=match.edition_id).update(data_revision=F("data_revision") + 1, updated_at=timezone.now())
    changed = ResultRevision.objects.filter(pk=revision.pk, state="submitted").update(
        state="approved" if approve else "rejected", reviewer=user, decided_at=timezone.now(), decision_note=note,
        self_approval_authorized=revision.author_id == user.pk and user.has_perm("tournament.publish_own_result"))
    if not changed:
        raise ValidationError("This revision was already reviewed.")
    audit(user, "result approved" if approve else "result rejected", revision, note)
    if approve:
        from .progression import advance
        advance(match.edition_id, user)
    revision.refresh_from_db()
    return revision
