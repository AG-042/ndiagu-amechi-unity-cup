"""Temporary, production-only initialization for the first Vercel deploy."""
import os


def initialize(password):
    from django.conf import settings
    from django.contrib.auth import get_user_model
    from django.contrib.auth.models import Group
    from django.contrib.auth.password_validation import validate_password
    from django.core.management import call_command
    from django.db import connection, transaction
    from psycopg import connect
    from tournament.models import Edition

    if not settings.ON_VERCEL or not password:
        return
    validate_password(password)
    direct_url = os.environ.get("DATABASE_URL_UNPOOLED") or os.environ["POSTGRES_URL_NON_POOLING"]
    # Use a separate direct session for the lock; migrations may commit on
    # Django's own connection without unlocking another instance.
    with connect(direct_url, connect_timeout=10, autocommit=True) as guard:
        guard.execute("SELECT pg_advisory_lock(641725134)")
        User = get_user_model()
        if User._meta.db_table in connection.introspection.table_names():
            existing = User.objects.filter(username="nauc-admin").first()
            if existing and existing.is_superuser and Edition.objects.exists():
                return
        call_command("migrate", interactive=False, verbosity=0)
        call_command("setup_control_roles", verbosity=0)
        with transaction.atomic():
            user = User.objects.filter(username="nauc-admin").first()
            if user is None:
                user = User.objects.create_superuser("nauc-admin", password=password)
            elif not (user.is_superuser and user.is_active and user.check_password(password)):
                raise RuntimeError("Existing NAUC admin unchanged.")
            user.groups.add(Group.objects.get(name="Publisher"))
            if not Edition.objects.exists():
                Edition.objects.create(
                    name="Ndiagu Amechi Unity Cup",
                    slug="unity-cup",
                    published=True,
                    is_active=True,
                )
