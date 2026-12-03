from django.db import migrations


def preserve_schedule(apps, schema_editor):
    Edition = apps.get_model("tournament", "Edition")
    Match = apps.get_model("tournament", "Match")
    for edition in Edition.objects.all():
        venue = Match.objects.filter(edition=edition).exclude(venue="").values_list("venue", flat=True).first()
        if venue and not edition.venue:
            Edition.objects.filter(pk=edition.pk).update(venue=venue)
        for stage, slots in (("semi", ["semi1", "semi2"]), ("final", ["final"])):
            for match, slot in zip(Match.objects.filter(edition=edition, stage=stage).order_by("pk"), slots):
                Match.objects.filter(pk=match.pk, bracket_slot="").update(bracket_slot=slot)


class Migration(migrations.Migration):
    dependencies = [("tournament", "0008_match_auto_assigned")]
    operations = [migrations.RunPython(preserve_schedule, migrations.RunPython.noop)]
