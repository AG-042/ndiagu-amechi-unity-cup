from django.contrib.auth.models import Group, Permission
from django.core.management.base import BaseCommand


class Command(BaseCommand):
    help = "Create Score Editor and Publisher groups without creating accounts or passwords."

    def handle(self, *args, **options):
        views = [f"view_{name}" for name in ("edition", "team", "match", "player", "news", "resultrevision")]
        for name, codes in {
            "Score Editor": views + ["submit_result"],
            "Publisher": views + ["submit_result", "approve_result", "publish_own_result"] + [f"{action}_{model}" for action in ("add", "change") for model in ("edition", "team", "match", "player", "news")],
        }.items():
            group, _ = Group.objects.get_or_create(name=name)
            group.permissions.set(Permission.objects.filter(content_type__app_label="tournament", codename__in=codes))
        self.stdout.write("Score Editor and Publisher roles are ready. Assign active staff accounts to the appropriate group.")
