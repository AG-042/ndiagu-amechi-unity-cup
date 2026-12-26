import unicodedata

from django.contrib.auth import authenticate, login, logout
from django.core.exceptions import PermissionDenied as DjangoPermissionDenied, ValidationError as DjangoValidationError
from django.db import transaction
from django.db.models import F, Q
from django.middleware.csrf import get_token
from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework import serializers
from rest_framework.authentication import SessionAuthentication
from rest_framework.exceptions import PermissionDenied, ValidationError
from rest_framework.permissions import AllowAny, BasePermission
from rest_framework.response import Response
from rest_framework.throttling import SimpleRateThrottle
from rest_framework.views import APIView
from .models import ControlAudit, Edition, Match, News, Player, ResultRevision, Team
from .services.results import audit, create_revision, decide_revision, require, submit_revision
from .services.live_scores import LIVE_PERMISSIONS, LiveConflict, update_live_score


class StaffAccess(BasePermission):
    def has_permission(self, request, view):
        user = request.user
        return bool(user.is_authenticated and user.is_active and user.is_staff and user.has_perm("tournament.view_edition"))


class LoginThrottle(SimpleRateThrottle):
    scope = "staff_login"
    rate = "10/min"
    def get_cache_key(self, request, view):
        return self.cache_format % {"scope": self.scope, "ident": self.get_ident(request)}


class ControlView(APIView):
    authentication_classes = [SessionAuthentication]
    permission_classes = [StaffAccess]

    def finalize_response(self, request, response, *args, **kwargs):
        response = super().finalize_response(request, response, *args, **kwargs)
        response["Cache-Control"] = "private, no-store"
        return response

    def handle_exception(self, exc):
        if isinstance(exc, DjangoValidationError):
            exc = ValidationError(getattr(exc, "message_dict", None) or {"detail": exc.messages})
        elif isinstance(exc, DjangoPermissionDenied):
            exc = PermissionDenied(str(exc))
        return super().handle_exception(exc)


def identity(user):
    return dict(id=user.pk, username=user.username, can_manage=user.has_perm("tournament.change_match"),
                can_publish_live=all(user.has_perm(f"tournament.{permission}") for permission in LIVE_PERMISSIONS),
                can_publish_self=user.has_perm("tournament.publish_own_result"), can_submit=user.has_perm("tournament.submit_result"), can_review=user.has_perm("tournament.approve_result"))


class CsrfView(ControlView):
    permission_classes = [AllowAny]
    def get(self, request):
        return Response({"csrfToken": get_token(request._request)})


class LoginView(ControlView):
    permission_classes = [AllowAny]
    throttle_classes = [LoginThrottle]
    def post(self, request):
        # SessionAuthentication only checks CSRF for authenticated sessions. Login must check it too.
        SessionAuthentication().enforce_csrf(request)
        username, password = request.data.get("username"), request.data.get("password")
        if not isinstance(username, str) or not isinstance(password, str):
            raise ValidationError("Enter your username and password.")
        user = authenticate(request._request, username=username, password=password)
        if not user or not user.is_active or not user.is_staff or not user.has_perm("tournament.view_edition"):
            return Response({"detail": "Username or password is incorrect, or organizer access is unavailable."}, status=400)
        login(request._request, user)
        return Response(identity(user))


class LogoutView(ControlView):
    permission_classes = [AllowAny]
    def post(self, request):
        SessionAuthentication().enforce_csrf(request)
        logout(request._request)
        return Response({"detail": "Signed out."})


class SessionView(ControlView):
    def get(self, request):
        return Response(identity(request.user))


class EditionSerializer(serializers.ModelSerializer):
    class Meta:
        model = Edition
        fields = ("id", "name", "slug", "published", "is_active", "starts_on", "ends_on", "venue", "rules_text", "rules_confirmed", "qualification_rules_confirmed", "progression_status", "data_revision", "updated_at")
        read_only_fields = ("data_revision", "updated_at", "progression_status")


class TeamSerializer(serializers.ModelSerializer):
    class Meta:
        model = Team
        fields = ("id", "edition", "name", "sponsor", "group")


class PlayerSerializer(serializers.ModelSerializer):
    class Meta:
        model = Player
        fields = ("id", "team", "name", "is_keeper", "published")


class MatchSerializer(serializers.ModelSerializer):
    home_name = serializers.CharField(source="home.name", read_only=True, default="")
    away_name = serializers.CharField(source="away.name", read_only=True, default="")
    is_live = serializers.BooleanField(read_only=True)
    live_score = serializers.ListField(child=serializers.IntegerField(), read_only=True, allow_null=True)
    live_scorers = serializers.ReadOnlyField()
    live_assists = serializers.ReadOnlyField()
    class Meta:
        model = Match
        fields = ("id", "edition", "stage", "home", "away", "home_name", "away_name", "home_label", "away_label", "kickoff", "published", "status", "approved_revision", "version", "home_score", "away_score", "is_live", "live_score", "live_version", "live_scorers", "live_assists")
        read_only_fields = ("approved_revision", "version", "home_score", "away_score", "live_version")


class NewsSerializer(serializers.ModelSerializer):
    class Meta:
        model = News
        fields = ("id", "edition", "title", "body", "published_at")
        read_only_fields = ("published_at",)


class RevisionSerializer(serializers.ModelSerializer):
    author_name = serializers.CharField(source="author.username", read_only=True, default="Legacy import")
    reviewer_name = serializers.CharField(source="reviewer.username", read_only=True, default="")
    class Meta:
        model = ResultRevision
        fields = ("id", "match", "home_score", "away_score", "extra_home", "extra_away", "shootout_home", "shootout_away", "statistics", "reason", "author", "author_name", "reviewer_name", "state", "base_revision", "match_version", "created_at", "submitted_at", "decided_at", "decision_note")
        read_only_fields = fields


RESOURCES = {"editions": (Edition, EditionSerializer), "teams": (Team, TeamSerializer), "players": (Player, PlayerSerializer), "matches": (Match, MatchSerializer), "news": (News, NewsSerializer)}


class ResourcesView(ControlView):
    def resource(self, name):
        if name not in RESOURCES:
            from rest_framework.exceptions import NotFound
            raise NotFound()
        return RESOURCES[name]

    def get(self, request, resource, pk=None):
        model, serializer = self.resource(resource)
        require(request.user, f"view_{model._meta.model_name}")
        if pk is not None:
            return Response(serializer(get_object_or_404(model, pk=pk)).data)
        qs = model.objects.order_by("pk")
        edition = request.query_params.get("edition")
        if edition:
            if not edition.isdecimal():
                raise ValidationError("Invalid edition.")
            qs = qs.filter(**({"pk": edition} if model == Edition else {"team__edition_id": edition} if model == Player else {"edition_id": edition}))
        return Response(serializer(qs, many=True).data)

    @transaction.atomic
    def write(self, request, resource, pk=None):
        model, serializer_type = self.resource(resource)
        # Small organizer workload: serialize management writes with result publication.
        list(Edition.objects.select_for_update().order_by("pk").values_list("pk", flat=True))
        require(request.user, f"{'change' if pk else 'add'}_{model._meta.model_name}")
        obj = get_object_or_404(model.objects.select_for_update(), pk=pk) if pk else None
        if model == Edition and request.data.get("is_active") is True:
            Edition.objects.exclude(pk=pk).filter(is_active=True).update(is_active=False)
        serializer = serializer_type(obj, data=request.data, partial=bool(pk))
        serializer.is_valid(raise_exception=True)
        values = serializer.validated_data
        if model == Match:
            if any(key in request.data for key in ("home_score", "away_score", "approved_revision", "live_score", "is_live", "live_version", "live_home_score", "live_away_score", "live_details", "live_scorers", "live_assists")):
                raise ValidationError("Enter scores through Results & review or Live scoring.")
            if any(key in values and (not obj or values[key] != getattr(obj, key)) for key in ("home", "away")):
                values["auto_assigned"] = False
            if pk and request.data.get("version") != obj.version:
                raise ValidationError("This fixture changed. Refresh before saving.")
            if values.get("status") == "finished" and (not obj or not obj.approved_revision_id):
                raise ValidationError("Publish a reviewed result to mark a match as finished.")
            if obj and obj.approved_revision_id and values.get("status", obj.status) != "finished":
                raise ValidationError("A published result must be corrected through result review.")
            if obj and obj.is_live:
                if any(key in values and values[key] != getattr(obj, key) for key in ("home", "away", "edition", "stage")):
                    raise ValidationError("Participants and stage are locked while a match is live.")
                if values.get("status", obj.status) != "scheduled" or not values.get("published", obj.published):
                    values.update(live_home_score=None, live_away_score=None, live_details={}, live_version=obj.live_version + 1)
            if obj and obj.revisions.exists() and any(key in values and values[key] != getattr(obj, key) for key in ("home", "away", "edition", "stage")):
                raise ValidationError("Participants and stage are locked once result revisions exist.")
        if model == Team and obj and "edition" in values and values["edition"].pk != obj.edition_id and (obj.players.exists() or Match.objects.filter(Q(home=obj) | Q(away=obj)).exists()):
            raise ValidationError("A participating team cannot move to another edition.")
        if model == Player and obj and any(key in values and values[key] != getattr(obj, key) for key in ("team", "is_keeper")):
            if any(any(s["player"] == obj.pk for s in r.statistics) for r in ResultRevision.objects.all()):
                raise ValidationError("Team and keeper identity are locked after a result records this player.")
        candidate = obj or model()
        for key, value in values.items():
            setattr(candidate, key, value)
        if model == News and not candidate.published_at:
            candidate.published_at = timezone.now()
        if model == Edition and candidate.is_active:
            Edition.objects.exclude(pk=candidate.pk).filter(is_active=True).update(is_active=False)
        if model == Match and candidate.stage == Match.Stage.THIRD:
            candidate.bracket_slot = "third"
        candidate.full_clean()
        if model == Edition and obj and not candidate.published:
            candidate.matches.filter(live_home_score__isnull=False).update(
                live_home_score=None, live_away_score=None, live_details={}, live_version=F("live_version") + 1,
            )
        if model == Match and obj:
            update_values = {field.attname: getattr(candidate, field.attname) for field in model._meta.concrete_fields if field.name not in ("id", "version", "approved_revision", "home_score", "away_score")}
            if not Match.objects.filter(pk=obj.pk, version=request.data["version"]).update(**update_values, version=F("version") + 1):
                raise ValidationError("This fixture changed. Refresh before saving.")
            candidate.refresh_from_db()
        else:
            candidate.save()
        audit(request.user, "updated" if pk else "created", candidate)
        edition_id = candidate.pk if model == Edition else candidate.team.edition_id if model == Player else candidate.edition_id
        Edition.objects.filter(pk=edition_id).update(data_revision=F("data_revision") + 1, updated_at=timezone.now())
        from .services.progression import advance
        advance(edition_id, request.user)
        return Response(serializer_type(candidate).data, status=200 if pk else 201)

    def post(self, request, resource, pk=None):
        if pk:
            return Response(status=405)
        return self.write(request, resource)

    def patch(self, request, resource, pk=None):
        if pk is None:
            return Response(status=405)
        return self.write(request, resource, pk)


class LivePlayerName(serializers.CharField):
    def to_internal_value(self, data):
        if not isinstance(data, str) or any(unicodedata.category(c) in ("Cc", "Cf", "Cs") for c in data):
            raise ValidationError("Enter a player name without control characters.")
        return super().to_internal_value(unicodedata.normalize("NFC", " ".join(data.split())))


class LiveCreditInput(serializers.Serializer):
    side = serializers.ChoiceField(choices=("home", "away"))
    name = LivePlayerName(max_length=100)


class LiveScorerInput(LiveCreditInput):
    goals = serializers.IntegerField(min_value=1, max_value=32767)


class LiveAssistInput(LiveCreditInput):
    assists = serializers.IntegerField(min_value=1, max_value=32767)


class LiveScoreInputSerializer(serializers.Serializer):
    action = serializers.ChoiceField(choices=("start", "score"))
    match_version = serializers.IntegerField(min_value=1)
    live_version = serializers.IntegerField(min_value=0)
    home_score = serializers.IntegerField(min_value=0, max_value=32767, required=False)
    away_score = serializers.IntegerField(min_value=0, max_value=32767, required=False)
    live_scorers = LiveScorerInput(many=True, required=False, max_length=100)
    live_assists = LiveAssistInput(many=True, required=False, max_length=100)

    def validate(self, attrs):
        scores = ("home_score" in attrs, "away_score" in attrs)
        if attrs["action"] == "score" and not all(scores):
            raise ValidationError("Enter both scores.")
        if attrs["action"] == "start" and (any(scores) or "live_scorers" in attrs or "live_assists" in attrs):
            raise ValidationError("A live match starts at 0–0. Enter scores and player credits separately.")
        return attrs


class LiveScoreView(ControlView):
    def post(self, request, pk):
        for permission in LIVE_PERMISSIONS:
            require(request.user, permission)
        serializer = LiveScoreInputSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        get_object_or_404(Match, pk=pk)
        try:
            match = update_live_score(request.user, pk, **serializer.validated_data)
        except Match.DoesNotExist:
            return Response({"detail": "Fixture no longer exists."}, status=404)
        except LiveConflict as exc:
            return Response({"detail": str(exc)}, status=409)
        return Response(MatchSerializer(match).data)


class RevisionInputSerializer(serializers.Serializer):
    publish = serializers.BooleanField(default=False)
    match = serializers.IntegerField(min_value=1)
    match_version = serializers.IntegerField(min_value=1)
    home_score = serializers.IntegerField(min_value=0, max_value=32767)
    away_score = serializers.IntegerField(min_value=0, max_value=32767)
    extra_home = serializers.IntegerField(min_value=0, max_value=32767, allow_null=True, required=False)
    extra_away = serializers.IntegerField(min_value=0, max_value=32767, allow_null=True, required=False)
    shootout_home = serializers.IntegerField(min_value=0, max_value=32767, allow_null=True, required=False)
    shootout_away = serializers.IntegerField(min_value=0, max_value=32767, allow_null=True, required=False)
    statistics = serializers.JSONField(default=list)
    reason = serializers.CharField(allow_blank=True, required=False)


class RevisionsView(ControlView):
    def get(self, request):
        require(request.user, "view_resultrevision")
        qs = ResultRevision.objects.select_related("author", "reviewer").order_by("-pk")
        edition = request.query_params.get("edition")
        if edition:
            if not edition.isdecimal():
                raise ValidationError("Invalid edition.")
            qs = qs.filter(match__edition_id=edition)
        return Response(RevisionSerializer(qs, many=True).data)

    @transaction.atomic
    def post(self, request):
        serializer = RevisionInputSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data
        publish = data.pop("publish")
        if publish:
            require(request.user, "publish_own_result")
        match_id, version = data.pop("match"), data.pop("match_version")
        match = get_object_or_404(Match, pk=match_id)
        if publish:
            # Final approval and live updates both lock the edition before the fixture.
            edition_id = match.edition_id
            Edition.objects.select_for_update().get(pk=edition_id)
            match = get_object_or_404(Match.objects.select_for_update(), pk=match_id)
            if match.edition_id != edition_id or match.version != version:
                raise ValidationError("The match changed. Refresh before entering a result.")
        revision = create_revision(request.user, match_id, version, **data)
        if publish:
            submit_revision(request.user, revision.pk)
            revision = decide_revision(request.user, revision.pk, True)
        return Response(RevisionSerializer(revision).data, status=201)


class RevisionActionView(ControlView):
    def post(self, request, pk, action):
        get_object_or_404(ResultRevision, pk=pk)
        if action == "submit":
            revision = submit_revision(request.user, pk)
        elif action in ("approve", "reject"):
            note = request.data.get("note", "")
            if not isinstance(note, str):
                raise ValidationError("Enter a review note.")
            revision = decide_revision(request.user, pk, action == "approve", note)
        else:
            return Response(status=404)
        return Response(RevisionSerializer(revision).data)


class DashboardView(ControlView):
    def get(self, request):
        edition = request.query_params.get("edition")
        if edition and not edition.isdecimal():
            raise ValidationError("Invalid edition.")
        matches = Match.objects.filter(edition_id=edition) if edition else Match.objects.all()
        revisions = ResultRevision.objects.filter(match__in=matches)
        events = ControlAudit.objects.select_related("actor")[:12]
        return Response(dict(matches=matches.count(), scheduled=matches.filter(status="scheduled").count(), in_review=revisions.filter(state="submitted").count(), approved=matches.filter(approved_revision__isnull=False).count(),
            activity=[dict(id=e.pk, action=e.action, object_type=e.object_type, object_id=e.object_id, at=e.at, actor=e.actor.username if e.actor else "Legacy import") for e in events]))


class QualificationView(ControlView):
    def post(self, request):
        from .services.progression import resolve_tie
        edition = request.data.get("edition")
        if type(edition) is not int:
            raise ValidationError("Choose an edition.")
        get_object_or_404(Edition, pk=edition)
        decision = resolve_tie(request.user, edition, request.data.get("group"), request.data.get("team_order"), request.data.get("note"))
        return Response({"id": decision.pk, "detail": "Decision recorded. The bracket has been checked."}, status=201)
