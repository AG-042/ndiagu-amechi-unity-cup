from getpass import getpass
from django.contrib.auth import get_user_model
from django.contrib.auth.models import Group
from django.contrib.auth.password_validation import validate_password
from django.core.exceptions import ValidationError
from django.core.management import BaseCommand, CommandError, call_command


class Command(BaseCommand):
    help = "Create a staff organizer with a private interactive password. No default passwords."

    def add_arguments(self, parser):
        parser.add_argument("--username")
        parser.add_argument("--role", choices=["Publisher", "Score Editor"], default="Publisher")

    def handle(self, *args, **options):
        call_command("setup_control_roles", verbosity=0)
        username = options["username"] or input("Username: ").strip()
        User = get_user_model()
        user = User(username=username, is_staff=True, is_active=True)
        try: user.full_clean(exclude=["password"])
        except ValidationError as error: raise CommandError(str(error))
        password = getpass("Password: ")
        if password != getpass("Confirm password: "):
            raise CommandError("Passwords do not match.")
        try: validate_password(password, user)
        except ValidationError as error: raise CommandError(str(error))
        user.set_password(password)
        user.save()
        user.groups.add(Group.objects.get(name=options["role"]))
        self.stdout.write(self.style.SUCCESS(f"Organizer {username} created. Sign in at /control/login."))
