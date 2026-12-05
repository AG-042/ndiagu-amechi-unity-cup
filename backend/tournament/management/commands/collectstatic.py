"""Run a one-time, secret-gated setup when Vercel packages production static files."""
import os

from django.conf import settings
from django.contrib.auth import get_user_model
from django.contrib.auth.models import Group
from django.contrib.auth.password_validation import validate_password
from django.contrib.staticfiles.management.commands import collectstatic
from django.core.management import CommandError, call_command
from django.db import transaction

from tournament.models import Edition


class Command(collectstatic.Command):
    def handle(self, **options):
        password = os.getenv("NAUC_BOOTSTRAP_PASSWORD")
        if settings.ON_VERCEL and os.getenv("VERCEL_ENV") == "production" and password:
            if settings.DATABASES["default"]["ENGINE"] != "django.db.backends.postgresql":
                raise CommandError("Production setup requires PostgreSQL.")
            validate_password(password)
            call_command("migrate", interactive=False, verbosity=1)
            call_command("setup_control_roles")
            User = get_user_model()
            with transaction.atomic():
                user = User.objects.filter(username="nauc-admin").first()
                if user is None:
                    user = User.objects.create_superuser("nauc-admin", password=password)
                elif not (user.is_superuser and user.is_active and user.check_password(password)):
                    raise CommandError("Existing admin not changed; verify its credentials.")
                user.groups.add(Group.objects.get(name="Publisher"))
                if not Edition.objects.exists():
                    Edition.objects.create(
                        name="Ndiagu Amechi Unity Cup",
                        slug="unity-cup",
                        published=True,
                        is_active=True,
                    )
            self.stdout.write("NAUC production database and admin verified.")
        return super().handle(**options)
