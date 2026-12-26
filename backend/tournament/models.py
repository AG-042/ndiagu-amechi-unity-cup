from django.core.exceptions import ValidationError
from django.db import models
from django.conf import settings
from django.utils import timezone


class Edition(models.Model):
    name = models.CharField(max_length=120)
    slug = models.SlugField(unique=True)
    published = models.BooleanField(default=False)
    is_active = models.BooleanField(default=False)
    starts_on = models.DateField(null=True, blank=True)
    ends_on = models.DateField(null=True, blank=True)
    venue = models.CharField(max_length=120, blank=True)
    rules_text = models.TextField(blank=True)
    rules_confirmed = models.BooleanField(default=False)
    qualification_rules_confirmed = models.BooleanField(default=True)
    progression_status = models.CharField(max_length=40, default="waiting_groups")
    data_revision = models.PositiveIntegerField(default=0)
    updated_at = models.DateTimeField(default=timezone.now)

    class Meta:
        constraints = [
            models.UniqueConstraint(fields=["is_active"], condition=models.Q(is_active=True), name="one_active_edition"),
            models.CheckConstraint(condition=models.Q(is_active=False) | models.Q(published=True), name="active_edition_published"),
        ]

    def clean(self):
        if self.is_active and not self.published:
            raise ValidationError("The active edition must be published.")
        if self.starts_on and self.ends_on and self.ends_on < self.starts_on:
            raise ValidationError("The end date must follow the start date.")
        if self.rules_confirmed and not self.rules_text.strip():
            raise ValidationError("Enter the organizer-confirmed rules before confirming them.")

    def __str__(self):
        return self.name


class Team(models.Model):
    edition = models.ForeignKey(Edition, on_delete=models.CASCADE, related_name="teams")
    name = models.CharField(max_length=80)
    sponsor = models.CharField(max_length=120, blank=True)
    group = models.CharField(max_length=1, blank=True, default="", choices=[("A", "Group A"), ("B", "Group B")])

    class Meta:
        constraints = [models.UniqueConstraint(fields=("edition", "name"), name="unique_edition_team")]

    def clean(self):
        if self.pk:
            previous = Team.objects.filter(pk=self.pk).first()
            if previous and (previous.edition_id != self.edition_id or previous.group != self.group):
                used = Match.objects.filter(models.Q(home_id=self.pk) | models.Q(away_id=self.pk))
                if used.filter(revisions__isnull=False).exists():
                    raise ValidationError("Group and edition are locked after results have been recorded for this team.")
                if previous.edition_id != self.edition_id and (used.exists() or self.players.exists()):
                    raise ValidationError("A participating team cannot move to another edition.")

    def __str__(self):
        return self.name


class Match(models.Model):
    class Stage(models.TextChoices):
        GROUP = "group", "Group stage"
        SEMI = "semi", "Semifinal"
        THIRD = "third", "Third place"
        FINAL = "final", "Final"

    edition = models.ForeignKey(Edition, on_delete=models.CASCADE, related_name="matches")
    stage = models.CharField(max_length=5, choices=Stage, default=Stage.GROUP)
    home = models.ForeignKey(Team, on_delete=models.PROTECT, null=True, blank=True, related_name="+")
    away = models.ForeignKey(Team, on_delete=models.PROTECT, null=True, blank=True, related_name="+")
    home_label = models.CharField(max_length=80, blank=True)
    away_label = models.CharField(max_length=80, blank=True)
    home_score = models.PositiveSmallIntegerField(null=True, blank=True)
    away_score = models.PositiveSmallIntegerField(null=True, blank=True)
    kickoff = models.DateTimeField(null=True, blank=True)
    venue = models.CharField(max_length=120, blank=True)
    published = models.BooleanField(default=False)
    status = models.CharField(max_length=12, choices=[("scheduled", "Scheduled"), ("postponed", "Postponed"), ("cancelled", "Cancelled"), ("finished", "Finished")], default="scheduled")
    approved_revision = models.ForeignKey("ResultRevision", null=True, blank=True, on_delete=models.PROTECT, related_name="+")
    auto_assigned = models.BooleanField(default=False)
    bracket_slot = models.CharField(max_length=8, blank=True, default="", choices=[("semi1", "Semifinal 1"), ("semi2", "Semifinal 2"), ("third", "Third place"), ("final", "Final")])
    version = models.PositiveIntegerField(default=1)
    live_home_score = models.PositiveSmallIntegerField(null=True, blank=True, editable=False)
    live_away_score = models.PositiveSmallIntegerField(null=True, blank=True, editable=False)
    live_version = models.PositiveIntegerField(db_default=0, default=0, editable=False)
    live_details = models.JSONField(db_default={}, default=dict, editable=False)

    class Meta:
        constraints = [
            models.UniqueConstraint(fields=["edition", "bracket_slot"], condition=~models.Q(bracket_slot=""), name="one_match_per_bracket_slot"),
            models.CheckConstraint(
                condition=models.Q(live_home_score__isnull=True, live_away_score__isnull=True)
                | models.Q(live_home_score__isnull=False, live_away_score__isnull=False, published=True,
                           status="scheduled", home__isnull=False, away__isnull=False,
                           approved_revision__isnull=True, home_score__isnull=True, away_score__isnull=True),
                name="live_score_requires_open_fixture",
            ),
        ]

    @property
    def is_live(self):
        return self.live_home_score is not None and self.live_away_score is not None

    @property
    def live_score(self):
        return [self.live_home_score, self.live_away_score] if self.is_live else None

    def _live_detail(self, key):
        # An earlier backend can still write scores during rollback. Never revive
        # metadata from a previous score or live session.
        if self.is_live and isinstance(self.live_details, dict) and self.live_details.get("version") == self.live_version:
            return self.live_details.get(key, [])
        return []

    @property
    def live_scorers(self):
        return self._live_detail("scorers")

    @property
    def live_assists(self):
        return self._live_detail("assists")

    def clean(self):
        if self.bracket_slot and ((self.bracket_slot.startswith("semi") and self.stage != self.Stage.SEMI) or (self.bracket_slot == "final" and self.stage != self.Stage.FINAL) or (self.bracket_slot == "third" and self.stage != self.Stage.THIRD)):
            raise ValidationError("The bracket slot must match the stage.")
        if any(team and team.edition_id != self.edition_id for team in (self.home, self.away)):
            raise ValidationError("Both teams must be from the same edition as the match.")
        if self.home_id and self.home_id == self.away_id:
            raise ValidationError("A team cannot play itself.")
        if self.stage == self.Stage.GROUP and (self.home_id or self.away_id) and (
            not self.home_id or not self.away_id or not self.home.group or self.home.group != self.away.group
        ):
            raise ValidationError("A group match needs two teams from the same group.")
        scores = [self.home_score is not None, self.away_score is not None]
        if any(scores) and (not all(scores) or not self.home_id or not self.away_id):
            raise ValidationError("A result needs both scores and both teams.")

    def __str__(self):
        home = str(self.home) if self.home_id else self.home_label or "TBD"
        away = str(self.away) if self.away_id else self.away_label or "TBD"
        return f"{home} vs {away}"


class Player(models.Model):
    team = models.ForeignKey(Team, on_delete=models.CASCADE, related_name="players")
    name = models.CharField(max_length=100)
    is_keeper = models.BooleanField(default=False)
    published = models.BooleanField(default=False)

    def clean(self):
        if self.pk:
            previous = Player.objects.filter(pk=self.pk).first()
            if previous and (previous.team_id != self.team_id or previous.is_keeper != self.is_keeper):
                if any(any(stat["player"] == self.pk for stat in revision.statistics) for revision in ResultRevision.objects.all()):
                    raise ValidationError("Team and goalkeeper identity are locked after a result records this player.")

    def __str__(self):
        return self.name


class PlayerStat(models.Model):
    match = models.ForeignKey(Match, on_delete=models.CASCADE, related_name="player_stats")
    player = models.ForeignKey(Player, on_delete=models.CASCADE, related_name="match_stats")
    goals = models.PositiveSmallIntegerField(default=0)
    assists = models.PositiveSmallIntegerField(default=0)
    saves = models.PositiveSmallIntegerField(default=0)  # Preserved legacy data; no longer a public metric.
    clean_sheet = models.BooleanField(default=False)

    class Meta:
        constraints = [models.UniqueConstraint(fields=("match", "player"), name="unique_match_player_stat")]

    def clean(self):
        if self.player_id and self.match_id and self.player.team_id not in (self.match.home_id, self.match.away_id):
            raise ValidationError("The player must be on one of the match teams.")
        if self.saves and self.player_id and not self.player.is_keeper:
            raise ValidationError("Saves are tracked for goalkeepers only.")


class News(models.Model):
    edition = models.ForeignKey(Edition, on_delete=models.CASCADE, related_name="news")
    title = models.CharField(max_length=140)
    body = models.TextField()
    published_at = models.DateTimeField(null=True, blank=True)

    def __str__(self):
        return self.title


class ResultRevision(models.Model):
    match = models.ForeignKey(Match, on_delete=models.PROTECT, related_name="revisions")
    home_score = models.PositiveSmallIntegerField()
    away_score = models.PositiveSmallIntegerField()
    extra_home = models.PositiveSmallIntegerField(null=True, blank=True)
    extra_away = models.PositiveSmallIntegerField(null=True, blank=True)
    shootout_home = models.PositiveSmallIntegerField(null=True, blank=True)
    shootout_away = models.PositiveSmallIntegerField(null=True, blank=True)
    statistics = models.JSONField(default=list, blank=True)
    reason = models.TextField(blank=True)
    author = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL, related_name="result_authored")
    reviewer = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL, related_name="result_reviewed")
    state = models.CharField(max_length=10, choices=[("draft", "Draft"), ("submitted", "In review"), ("approved", "Approved"), ("rejected", "Rejected")], default="draft")
    base_revision = models.ForeignKey("self", null=True, blank=True, on_delete=models.PROTECT, related_name="+")
    match_version = models.PositiveIntegerField(default=1)
    created_at = models.DateTimeField(auto_now_add=True)
    submitted_at = models.DateTimeField(null=True, blank=True)
    decided_at = models.DateTimeField(null=True, blank=True)
    decision_note = models.TextField(blank=True)
    self_approval_authorized = models.BooleanField(default=False)

    class Meta:
        permissions = [("submit_result", "Can submit result revisions"), ("approve_result", "Can approve result revisions"), ("publish_own_result", "Can publish own result revisions")]
        constraints = [models.CheckConstraint(condition=~models.Q(author=models.F("reviewer")) | models.Q(author__isnull=True) | models.Q(reviewer__isnull=True) | models.Q(self_approval_authorized=True), name="authorized_result_reviewer")]

    def __str__(self):
        return f"{self.match} · {self.home_score}–{self.away_score} · {self.get_state_display()}"

    def clean(self):
        if not self.match_id:
            return
        match = self.match
        match.full_clean(exclude=["approved_revision"])
        if not match.home_id or not match.away_id:
            raise ValidationError("Confirm both teams before entering a result.")
        if match.status in ("postponed", "cancelled"):
            raise ValidationError("A postponed or cancelled match cannot receive a result.")
        for home, away in ((self.extra_home, self.extra_away), (self.shootout_home, self.shootout_away)):
            if (home is None) != (away is None):
                raise ValidationError("Enter both scores in each score pair.")
        if match.stage == Match.Stage.GROUP and (self.extra_home is not None or self.shootout_home is not None):
            raise ValidationError("Group scores cannot include extra time or a shootout.")
        if self.shootout_home is not None:
            if self.home_score + (self.extra_home or 0) != self.away_score + (self.extra_away or 0):
                raise ValidationError("A shootout requires a tied match score.")
            if self.shootout_home == self.shootout_away:
                raise ValidationError("A completed shootout must have a winner.")
        if not isinstance(self.statistics, list):
            raise ValidationError("Player statistics must be a list.")
        seen = set()
        goals = {match.home_id: 0, match.away_id: 0}
        for stat in self.statistics:
            if not isinstance(stat, dict) or set(stat) != {"player", "goals", "assists", "clean_sheet"}:
                raise ValidationError("Each statistic needs player, goals, assists and clean_sheet.")
            if type(stat["clean_sheet"]) is not bool:
                raise ValidationError("Clean sheet must be checked or unchecked.")
            if any(type(stat[key]) is not int or stat[key] < 0 for key in ("player", "goals", "assists")):
                raise ValidationError("Player IDs and statistics must be non-negative whole numbers.")
            player = Player.objects.filter(pk=stat["player"]).first()
            if not player or player.team_id not in goals:
                raise ValidationError("Every player must belong to a participating team.")
            if player.pk in seen:
                raise ValidationError("A player can appear only once in a result.")
            if stat["clean_sheet"]:
                if not player.is_keeper:
                    raise ValidationError("Only goalkeepers can record a clean sheet.")
                conceded = self.away_score + (self.extra_away or 0) if player.team_id == match.home_id else self.home_score + (self.extra_home or 0)
                if conceded != 0:
                    raise ValidationError("A clean sheet requires no goals conceded.")
            seen.add(player.pk)
            goals[player.team_id] += stat["goals"]
        if goals[match.home_id] > self.home_score + (self.extra_home or 0) or goals[match.away_id] > self.away_score + (self.extra_away or 0):
            raise ValidationError("Player goals cannot exceed the team score. Shootout goals are excluded.")
        if self.base_revision_id and not self.reason.strip():
            raise ValidationError("A correction requires a reason.")

    def save(self, *args, **kwargs):
        if self.pk:
            raise ValidationError("Result snapshots are immutable. Create a new revision instead.")
        self.full_clean()
        return super().save(*args, **kwargs)


class ControlAudit(models.Model):
    actor = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, on_delete=models.SET_NULL)
    action = models.CharField(max_length=80)
    object_type = models.CharField(max_length=40)
    object_id = models.PositiveBigIntegerField()
    at = models.DateTimeField(auto_now_add=True)
    note = models.TextField(blank=True)

    class Meta:
        ordering = ["-at", "-pk"]


class QualificationDecision(models.Model):
    edition = models.ForeignKey(Edition, on_delete=models.PROTECT, related_name="qualification_decisions")
    group = models.CharField(max_length=1, choices=[("A", "Group A"), ("B", "Group B")])
    team_order = models.JSONField()
    source_revisions = models.JSONField()
    note = models.TextField()
    author = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.PROTECT)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-pk"]
