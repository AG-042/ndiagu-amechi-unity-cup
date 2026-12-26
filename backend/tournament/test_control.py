from unittest.mock import patch
from django.apps import apps
from django.contrib.auth import get_user_model
from django.contrib.auth.models import Group
from django.core.cache import cache
from django.core.exceptions import PermissionDenied, ValidationError
from django.core.management import call_command
from django.test import TestCase
from importlib import import_module
from rest_framework.test import APIClient
from .models import Edition, Match, Player, ResultRevision, Team
from .services.results import create_revision, submit_revision, decide_revision


class ControlTests(TestCase):
    fixtures = ["demo"]

    @classmethod
    def setUpTestData(cls):
        import_module("tournament.migrations.0003_import_legacy_results").import_results(apps, None)
        call_command("setup_control_roles", verbosity=0)
        User = get_user_model()
        cls.editor = User.objects.create_user("score-editor", password="test-editor-password", is_staff=True)
        cls.publisher = User.objects.create_user("publisher", password="test-publisher-password", is_staff=True)
        cls.editor.groups.add(Group.objects.get(name="Score Editor"))
        cls.publisher.groups.add(Group.objects.get(name="Publisher"))

    def candidate(self, **values):
        match = Match.objects.get(pk=1)
        return create_revision(self.editor, match.pk, match.version, home_score=values.pop("home_score", 3), away_score=values.pop("away_score", 0), reason="Corrected score", **values)

    def public(self):
        return self.client.get("/api/tournament/?edition=demo").json()

    def test_draft_correction_stays_private_then_scores_and_statistics_change_together(self):
        revision = self.candidate(statistics=[dict(player=1, goals=3, assists=0, clean_sheet=False)])
        self.assertEqual(self.public()["matches"][0]["score"], [2, 0])
        self.assertEqual(self.public()["leaders"]["goals"][0]["total"], 2)
        submit_revision(self.editor, revision.pk)
        self.assertEqual(self.public()["matches"][0]["score"], [2, 0])
        decide_revision(self.publisher, revision.pk, True)
        self.assertEqual(self.public()["matches"][0]["score"], [3, 0])
        self.assertEqual(self.public()["leaders"]["goals"][0]["total"], 3)
        self.assertNotIn("score-editor", str(self.public()))
        self.assertNotIn("Corrected score", str(self.public()))

    def test_zero_draw_is_published(self):
        revision = self.candidate(home_score=0, away_score=0)
        submit_revision(self.editor, revision.pk)
        decide_revision(self.publisher, revision.pk, True)
        self.assertEqual(self.public()["matches"][0]["score"], [0, 0])

    def test_permissions_self_approval_and_replay(self):
        revision = self.candidate()
        submit_revision(self.editor, revision.pk)
        with self.assertRaises(PermissionDenied): decide_revision(self.editor, revision.pk, True)
        self.editor.user_permissions.add(__import__("django.contrib.auth.models", fromlist=["Permission"]).Permission.objects.get(codename="approve_result"))
        editor = get_user_model().objects.get(pk=self.editor.pk)
        with self.assertRaises(PermissionDenied): decide_revision(editor, revision.pk, True)
        decide_revision(self.publisher, revision.pk, True)
        with self.assertRaises(ValidationError): decide_revision(self.publisher, revision.pk, True)

    def test_stale_revision_is_rejected(self):
        first, stale = self.candidate(), self.candidate(home_score=4)
        submit_revision(self.editor, first.pk)
        submit_revision(self.editor, stale.pk)
        decide_revision(self.publisher, first.pk, True)
        with self.assertRaises(ValidationError): decide_revision(self.publisher, stale.pk, True)
        self.assertEqual(self.public()["matches"][0]["score"], [3, 0])

    def test_approval_rolls_back_if_audit_fails(self):
        revision = self.candidate(statistics=[dict(player=1, goals=3, assists=0, clean_sheet=False)])
        submit_revision(self.editor, revision.pk)
        with patch("tournament.services.results.audit", side_effect=RuntimeError("audit failed")):
            with self.assertRaises(RuntimeError): decide_revision(self.publisher, revision.pk, True)
        self.assertEqual(self.public()["matches"][0]["score"], [2, 0])
        revision.refresh_from_db()
        self.assertEqual(revision.state, "submitted")

    def test_snapshot_immutable_and_invalid_stats_rejected(self):
        revision = self.candidate()
        revision.home_score = 9
        with self.assertRaises(ValidationError): revision.save()
        with self.assertRaises(ValidationError): self.candidate(statistics=[dict(player=1, goals=0, assists=0, clean_sheet=True)])
        with self.assertRaises(ValidationError): self.candidate(statistics=[dict(player=4, goals=1, assists=0, clean_sheet=False)])
        with self.assertRaises(ValidationError): self.candidate(shootout_home=4, shootout_away=3)

    def test_postponed_match_hidden_from_result_and_shootout_excluded(self):
        Match.objects.filter(pk=3).update(status="postponed")
        self.assertEqual(self.public()["matches"][2]["status"], "postponed")
        with self.assertRaises(ValidationError): create_revision(self.editor, 3, 1, home_score=1, away_score=0)
        match = Match.objects.get(pk=7)
        match.home, match.away = Team.objects.get(pk=1), Team.objects.get(pk=4)
        match.save()
        revision = create_revision(self.editor, 7, 1, home_score=1, away_score=1, shootout_home=4, shootout_away=3, statistics=[dict(player=1, goals=1, assists=0, clean_sheet=False)])
        submit_revision(self.editor, revision.pk)
        decide_revision(self.publisher, revision.pk, True)
        public = self.public()
        self.assertEqual(public["matches"][6]["score"], [1, 1])
        self.assertEqual(public["matches"][6]["shootout_score"], [4, 3])
        self.assertEqual(public["leaders"]["goals"][0]["total"], 3)
        self.assertEqual(public["standings"]["A"][0]["points"], 4)

    def test_public_details_and_drafts(self):
        edition = Edition.objects.create(name="Private", slug="private")
        hidden = Match.objects.create(edition=Edition.objects.get(pk=1), stage="final", home_label="Hidden")
        self.assertEqual(self.client.get(f"/api/v1/editions/demo/matches/{hidden.pk}/").status_code, 404)
        self.assertEqual(self.client.get(f"/api/v1/editions/private/").status_code, 404)
        team = self.client.get("/api/v1/editions/demo/teams/1/").json()
        self.assertEqual(len(team["roster"]), 2)
        self.assertTrue(team["matches"])
        self.assertEqual(self.client.post("/api/v1/editions/demo/matches/1/").status_code, 405)

    def test_simple_login_requires_csrf_and_session_and_denies_ordinary_users(self):
        cache.clear()
        client = APIClient(enforce_csrf_checks=True)
        url = "/api/v1/staff/login/"
        credentials = dict(username="score-editor", password="test-editor-password")
        self.assertEqual(client.get("/api/v1/staff/session/").status_code, 403)
        self.assertEqual(client.post(url, credentials, format="json").status_code, 403)
        token = client.get("/api/v1/staff/csrf/").json()["csrfToken"]
        response = client.post(url, credentials, format="json", HTTP_X_CSRFTOKEN=token, HTTP_ORIGIN="http://127.0.0.1:3000")
        self.assertEqual(response.status_code, 200, response.data)
        self.assertTrue(response.cookies["sessionid"]["httponly"])
        self.assertEqual(client.get("/api/v1/staff/session/").status_code, 200)
        self.assertEqual(client.post("/api/v1/staff/teams/", dict(name="No",edition=1,group="A"),format="json").status_code,403)
        token = client.get("/api/v1/staff/csrf/").json()["csrfToken"]
        self.assertEqual(client.post("/api/v1/staff/teams/", dict(name="No",edition=1,group="A"),format="json", HTTP_X_CSRFTOKEN=token).status_code,403)
        self.assertEqual(client.post("/api/v1/staff/logout/",{},format="json",HTTP_X_CSRFTOKEN=token).status_code,200)
        self.assertEqual(client.get("/api/v1/staff/session/").status_code,403)

    def test_staff_write_validates_cross_edition_and_stale_fixture(self):
        client = APIClient()
        client.force_login(self.publisher)
        other = Edition.objects.create(name="Other",slug="other")
        team = Team.objects.create(edition=other,name="Other",group="A")
        response = client.patch("/api/v1/staff/matches/3/",dict(home=team.pk,version=1),format="json")
        self.assertEqual(response.status_code,400)
        self.assertEqual(client.patch("/api/v1/staff/matches/3/",dict(kickoff="2027-01-04T15:00:00+01:00",version=1),format="json").status_code,200)
        self.assertEqual(client.patch("/api/v1/staff/matches/3/",dict(kickoff="2027-01-04T16:00:00+01:00",version=1),format="json").status_code,400)
        response = client.post("/api/v1/staff/revisions/",dict(match=3,match_version=2,home_score="invalid",away_score=0),format="json")
        self.assertEqual(response.status_code,400)

    def test_clean_sheet_and_team_sponsor_and_placeholder_schedule(self):
        keeper = Player.objects.create(team_id=1, name="Keeper", is_keeper=True, published=True)
        revision = self.candidate(statistics=[dict(player=keeper.pk,goals=0,assists=0,clean_sheet=True)])
        submit_revision(self.editor,revision.pk)
        decide_revision(self.publisher,revision.pk,True)
        self.assertEqual(self.public()["leaders"]["clean_sheets"][0]["total"],1)
        self.assertNotIn("saves",self.public()["leaders"])
        client=APIClient();client.force_login(self.publisher)
        team=client.post("/api/v1/staff/teams/",dict(edition=1,name="New Team",sponsor="Sponsor",group=""),format="json")
        self.assertEqual(team.status_code,201,team.data)
        self.assertEqual(team.data["sponsor"],"Sponsor")
        fixture=client.post("/api/v1/staff/matches/",dict(edition=1,stage="group",kickoff="2027-01-10T15:00:00+01:00",published=True),format="json")
        self.assertEqual(fixture.status_code,201,fixture.data)
        self.assertIsNone(fixture.data["home"])
        self.assertIsNone(fixture.data["away"])

    def finish_groups(self, tied=False):
        for match in Match.objects.filter(stage="group").order_by("pk"):
            revision=create_revision(self.editor,match.pk,match.version,home_score=0 if tied else (2 if match.pk in (1,3,4,6) else 1),away_score=0,reason="Verified result")
            submit_revision(self.editor,revision.pk)
            decide_revision(self.publisher,revision.pk,True)

    def test_automatic_progression_preserves_dates_and_fills_final(self):
        from django.utils import timezone
        planned=timezone.now()
        Match.objects.filter(pk=7).update(kickoff=planned)
        self.finish_groups()
        edition=Edition.objects.get(pk=1)
        self.assertEqual(edition.progression_status,"waiting_semifinals")
        semis=list(Match.objects.filter(stage="semi").order_by("bracket_slot"))
        self.assertTrue(all(m.home_id and m.away_id for m in semis))
        self.assertEqual(semis[0].kickoff,planned)
        winners=[]
        for match in semis:
            revision=create_revision(self.editor,match.pk,match.version,home_score=1,away_score=0)
            submit_revision(self.editor,revision.pk)
            decide_revision(self.publisher,revision.pk,True)
            winners.append(match.home_id)
        final=Match.objects.get(stage="final")
        self.assertEqual([final.home_id,final.away_id],winners)
        self.assertEqual(Edition.objects.get(pk=1).progression_status,"final_ready")
        revision=create_revision(self.editor,final.pk,final.version,home_score=2,away_score=0)
        submit_revision(self.editor,revision.pk)
        decide_revision(self.publisher,revision.pk,True)
        self.assertEqual(Edition.objects.get(pk=1).progression_status,"completed")

    def test_third_place_fixture_assigns_semifinal_losers_and_preserves_standings(self):
        client = APIClient()
        client.force_login(self.publisher)
        payload = dict(edition=1, stage="third", kickoff="2027-01-01T14:00:00+01:00",
                       home_label="Loser Semifinal 1", away_label="Loser Semifinal 2", published=True)
        response = client.post("/api/v1/staff/matches/", payload, format="json")
        self.assertEqual(response.status_code, 201, response.data)
        third = Match.objects.get(pk=response.data["id"])
        date = third.kickoff
        self.assertEqual(third.bracket_slot, "third")
        self.assertIsNone(third.home_id)
        self.assertEqual(client.post("/api/v1/staff/matches/", payload, format="json").status_code, 400)
        self.finish_groups()
        tables = self.public()["standings"]
        semis = list(Match.objects.filter(stage="semi").order_by("bracket_slot"))
        winners, losers = [], []
        for index, match in enumerate(semis):
            # First semi goes to penalties, second ends in regulation.
            revision = create_revision(self.editor, match.pk, match.version,
                home_score=1, away_score=1 if index == 0 else 0,
                extra_home=0 if index == 0 else None, extra_away=0 if index == 0 else None,
                shootout_home=3 if index == 0 else None, shootout_away=4 if index == 0 else None)
            submit_revision(self.editor, revision.pk)
            decide_revision(self.publisher, revision.pk, True)
            winners.append(match.away_id if index == 0 else match.home_id)
            losers.append(match.home_id if index == 0 else match.away_id)
            third.refresh_from_db()
            if index == 0:
                self.assertIsNone(third.home_id)
        final = Match.objects.get(stage="final")
        self.assertEqual([final.home_id, final.away_id], winners)
        self.assertEqual([third.home_id, third.away_id], losers)
        self.assertEqual(third.kickoff, date)
        revision = create_revision(self.editor, third.pk, third.version, home_score=2, away_score=0)
        submit_revision(self.editor, revision.pk)
        decide_revision(self.publisher, revision.pk, True)
        self.assertEqual(self.public()["standings"], tables)
        self.assertEqual(Edition.objects.get(pk=1).progression_status, "final_ready")
        self.assertEqual(next(m for m in self.public()["matches"] if m["id"] == third.pk)["stage"], "Third place")

    def test_complete_ties_pause_until_audited_decisions(self):
        from .services.progression import resolve_tie
        self.finish_groups(tied=True)
        self.assertEqual(Edition.objects.get(pk=1).progression_status,"unresolved_tie")
        self.assertFalse(Match.objects.filter(stage="semi",home__isnull=False).exists())
        resolve_tie(self.publisher,1,"A",[1,2,3],"Organizer draw decision")
        self.assertFalse(Match.objects.filter(stage="semi",home__isnull=False).exists())
        resolve_tie(self.publisher,1,"B",[4,5,6],"Organizer draw decision")
        first=Match.objects.get(bracket_slot="semi1")
        self.assertEqual((first.home_id,first.away_id),(1,5))
        self.assertEqual(Edition.objects.get(pk=1).qualification_decisions.count(),2)


    def test_single_publisher_can_publish_atomically_but_score_editor_cannot(self):
        client = APIClient();client.force_login(self.publisher)
        match=Match.objects.get(pk=1)
        payload=dict(match=1,match_version=match.version,home_score=3,away_score=0,reason="Verified correction",statistics=[],publish=True)
        response=client.post("/api/v1/staff/revisions/",payload,format="json")
        self.assertEqual(response.status_code,201,response.data)
        self.assertEqual(response.data["state"],"approved")
        revision=ResultRevision.objects.get(pk=response.data["id"])
        self.assertEqual(revision.author_id,revision.reviewer_id)
        self.assertTrue(revision.self_approval_authorized)
        self.assertEqual(self.public()["matches"][0]["score"],[3,0])
        client.force_login(self.editor)
        self.assertEqual(client.post("/api/v1/staff/revisions/",payload,format="json").status_code,403)

    def test_cross_origin_login_and_raw_score_writes_are_denied(self):
        cache.clear()
        client=APIClient(enforce_csrf_checks=True)
        token=client.get("/api/v1/staff/csrf/").json()["csrfToken"]
        response=client.post("/api/v1/staff/login/",dict(username="publisher",password="test-publisher-password"),format="json",HTTP_X_CSRFTOKEN=token,HTTP_ORIGIN="https://untrusted.example")
        self.assertEqual(response.status_code,403)
        client=APIClient();client.force_login(self.publisher)
        self.assertEqual(client.patch("/api/v1/staff/matches/1/",dict(home_score=99,version=1),format="json").status_code,400)

    def test_correction_rechecks_unplayed_automatic_bracket(self):
        self.finish_groups()
        old=Match.objects.get(bracket_slot="semi1")
        group=Match.objects.get(pk=1)
        correction=create_revision(self.editor,group.pk,group.version,home_score=0,away_score=4,reason="Verified correction")
        submit_revision(self.editor,correction.pk)
        decide_revision(self.publisher,correction.pk,True)
        current=Match.objects.get(pk=old.pk)
        self.assertTrue(current.auto_assigned)
        self.assertNotEqual((current.home_id,current.away_id),(old.home_id,old.away_id))

    def test_active_edition_switch_is_atomic_and_validation_failure_rolls_back(self):
        client=APIClient();client.force_login(self.publisher)
        response=client.post("/api/v1/staff/editions/",dict(name="Official",slug="official",published=True,is_active=True),format="json")
        self.assertEqual(response.status_code,201,response.data)
        self.assertEqual(Edition.objects.filter(is_active=True).count(),1)
        bad=client.post("/api/v1/staff/editions/",dict(name="Invalid",slug="invalid",published=False,is_active=True),format="json")
        self.assertEqual(bad.status_code,400)
        self.assertEqual(Edition.objects.get(is_active=True).slug,"official")


    def test_organizer_setup_and_simple_heading_body_news(self):
        from io import StringIO
        from django.core.management.base import CommandError
        with patch("tournament.management.commands.create_organizer.getpass", side_effect=["Organizer-test!4829", "Organizer-test!4829"]):
            call_command("create_organizer", username="new-organizer", stdout=StringIO())
        user=get_user_model().objects.get(username="new-organizer")
        self.assertTrue(user.is_staff)
        self.assertTrue(user.check_password("Organizer-test!4829"))
        self.assertTrue(user.has_perm("tournament.publish_own_result"))
        with self.assertRaises(CommandError):
            call_command("create_organizer", username="new-organizer", stdout=StringIO())
        client=APIClient();client.force_login(user)
        response=client.post("/api/v1/staff/news/",dict(edition=1,title="Tournament update",body="A simple announcement."),format="json")
        self.assertEqual(response.status_code,201,response.data)
        self.assertIsNotNone(response.data["published_at"])
        self.assertEqual(self.public()["news"][0]["title"],"Tournament update")
