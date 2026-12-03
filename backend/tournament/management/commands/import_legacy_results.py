from importlib import import_module
from django.apps import apps
from django.core.management.base import BaseCommand
from django.db import transaction


class Command(BaseCommand):
    help = "Import explicitly loaded legacy fixtures as approved snapshots. Never reseeds or replaces approved results."

    @transaction.atomic
    def handle(self, *args, **options):
        migration = import_module("tournament.migrations.0003_import_legacy_results")
        migration.import_results(apps, None)
        self.stdout.write("Imported any legacy scores lacking approved snapshots; existing approved results preserved.")
