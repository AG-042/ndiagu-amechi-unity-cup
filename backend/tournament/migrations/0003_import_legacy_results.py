from django.db import migrations
from django.utils import timezone


def import_results(apps, schema_editor):
    Match = apps.get_model("tournament", "Match")
    Revision = apps.get_model("tournament", "ResultRevision")
    Stat = apps.get_model("tournament", "PlayerStat")
    Edition = apps.get_model("tournament", "Edition")
    for match in Match.objects.filter(approved_revision__isnull=True, home_score__isnull=False, away_score__isnull=False):
        stats = list(Stat.objects.filter(match=match).values("player_id", "goals", "assists", "saves"))
        revision = Revision.objects.create(match=match, home_score=match.home_score, away_score=match.away_score,
            statistics=[dict(player=row["player_id"], goals=row["goals"], assists=row["assists"], clean_sheet=False) for row in stats], state="approved",
            submitted_at=timezone.now(), decided_at=timezone.now(), match_version=match.version,
            reason="Imported existing score and recorded statistics; no reseeding or score changes.")
        Match.objects.filter(pk=match.pk).update(approved_revision=revision, status="finished")
    current = Edition.objects.filter(published=True).order_by("-pk").first()
    if current and not Edition.objects.filter(is_active=True).exists():
        Edition.objects.filter(pk=current.pk).update(is_active=True)


class Migration(migrations.Migration):
    dependencies = [("tournament", "0002_controlaudit_resultrevision_edition_data_revision_and_more")]
    operations = [migrations.RunPython(import_results, migrations.RunPython.noop)]
