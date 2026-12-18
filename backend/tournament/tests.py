from django.core.exceptions import ValidationError
from django.test import TestCase
from .models import Edition, Match, Player, PlayerStat, Team


class TournamentTests(TestCase):
    fixtures = ["demo"]

    @classmethod
    def setUpTestData(cls):
        from django.apps import apps
        from importlib import import_module
        import_module("tournament.migrations.0003_import_legacy_results").import_results(apps, None)

    def test_demo_data_and_standings(self):
        response = self.client.get("/api/tournament/?edition=demo")
        self.assertEqual(response.status_code, 200)
        data = response.json()
        self.assertEqual(len(data["matches"]), 9)
        self.assertEqual([len(data["standings"][g]) for g in ("A", "B")], [3, 3])
        self.assertEqual(data["standings"]["A"][0]["points"], 4)
        self.assertEqual(data["standings"]["A"][0]["played"], 2)
        self.assertEqual(data["leaders"]["goals"][0]["total"], 2)
        self.assertEqual(data["leaders"]["clean_sheets"], [])
        self.assertEqual(len(data["news"]), 1)

    def test_drafts_remain_private_and_api_is_read_only(self):
        edition = Edition.objects.get(slug="demo")
        Match.objects.create(edition=edition, stage=Match.Stage.FINAL, home_label="Hidden")
        player = Player.objects.create(team=Team.objects.get(pk=1), name="Hidden")
        PlayerStat.objects.create(match=Match.objects.get(pk=1), player=player, goals=20)
        Edition.objects.create(name="Draft", slug="draft")
        data = self.client.get("/api/tournament/").json()
        self.assertNotIn("Hidden", str(data))
        self.assertEqual(self.client.get("/api/tournament/?edition=draft").status_code, 404)
        self.assertEqual(self.client.post("/api/tournament/").status_code, 405)
        self.assertEqual(self.client.get("/api/health/").json(), {"status": "ok"})
        revision = self.client.get("/api/tournament/revision/?edition=demo")
        self.assertEqual(revision.json(), {"data_revision": data["data_revision"]})
        self.assertIn("no-store", revision["Cache-Control"])
        self.assertEqual(self.client.get("/api/tournament/revision/?edition=draft").status_code, 404)
        self.assertEqual(self.client.post("/api/tournament/revision/").status_code, 405)

    def test_knockout_results_dont_change_group_standings(self):
        match = Match.objects.get(pk=7)
        match.home = Team.objects.get(pk=1)
        match.away = Team.objects.get(pk=4)
        match.full_clean()
        match.save()
        from django.contrib.auth import get_user_model
        from .services.results import create_revision, submit_revision, decide_revision
        editor = get_user_model().objects.create_superuser("editor", password="test-only-password")
        publisher = get_user_model().objects.create_superuser("publisher", password="test-only-password")
        endpoint = "/api/tournament/revision/?edition=demo"
        before = self.client.get(endpoint).json()["data_revision"]
        revision = create_revision(editor, match.pk, match.version, home_score=6, away_score=0)
        submit_revision(editor, revision.pk)
        self.assertEqual(self.client.get(endpoint).json()["data_revision"], before)
        decide_revision(publisher, revision.pk, True)
        self.assertGreater(self.client.get(endpoint).json()["data_revision"], before)
        data = self.client.get("/api/tournament/?edition=demo").json()
        self.assertEqual(data["standings"]["A"][0]["points"], 4)
        self.assertEqual(data["matches"][6]["score"], [6, 0])

    def test_invalid_match_and_stat_rejected_by_forms(self):
        match = Match.objects.get(pk=1)
        match.home_score = None
        with self.assertRaises(ValidationError):
            match.full_clean()
        stat = PlayerStat(match=match, player=Player.objects.get(pk=1), saves=1)
        with self.assertRaises(ValidationError):
            stat.clean()
