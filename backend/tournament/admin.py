from django.contrib import admin, messages
from django.core.exceptions import PermissionDenied, ValidationError
from .models import ControlAudit, Edition, Match, News, Player, PlayerStat, ResultRevision, Team
from .services.results import decide_revision, submit_revision

admin.site.site_header = "NACU maintenance admin"
admin.site.site_title = "NACU maintenance"
admin.site.register([Edition, Team, Player, News])


@admin.register(Match)
class MatchAdmin(admin.ModelAdmin):
    list_display = ("__str__", "edition", "stage", "kickoff", "status", "published")
    list_filter = ("edition", "stage", "status", "published")
    readonly_fields = tuple(field.name for field in Match._meta.fields)
    def has_add_permission(self, request): return False
    def has_delete_permission(self, request, obj=None): return False


@admin.register(ResultRevision)
class ResultAdmin(admin.ModelAdmin):
    list_display = ("match", "home_score", "away_score", "state", "author", "reviewer")
    list_filter = ("state", "match__edition")
    readonly_fields = tuple(field.name for field in ResultRevision._meta.fields)
    actions = ["submit", "approve"]
    def has_add_permission(self, request): return False
    def has_delete_permission(self, request, obj=None): return False

    @admin.action(description="Submit own draft revisions")
    def submit(self, request, queryset):
        for revision in queryset:
            try: submit_revision(request.user, revision.pk)
            except (ValidationError, PermissionDenied) as error: self.message_user(request, str(error), messages.ERROR)

    @admin.action(description="Approve submitted revisions")
    def approve(self, request, queryset):
        for revision in queryset:
            try: decide_revision(request.user, revision.pk, True)
            except (ValidationError, PermissionDenied) as error: self.message_user(request, str(error), messages.ERROR)


class ReadOnlyAdmin(admin.ModelAdmin):
    def get_readonly_fields(self, request, obj=None): return tuple(field.name for field in self.model._meta.fields)
    def has_add_permission(self, request): return False
    def has_delete_permission(self, request, obj=None): return False


admin.site.register(PlayerStat, ReadOnlyAdmin)
admin.site.register(ControlAudit, ReadOnlyAdmin)
