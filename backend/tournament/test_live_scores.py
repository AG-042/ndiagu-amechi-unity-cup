from unittest.mock import patch

from django.contrib.auth import get_user_model
from django.contrib.auth.models import Group
from django.core.management import call_command
from django.test import TestCase
from rest_framework.test import APIClient

from .models import ControlAudit, Edition, Match, Player, Team


class LiveScoreTests(TestCase):
    @classmethod
    def setUpTestData(cls):
        call_command("setup_control_roles", verbosity=0)
        for role in ("Publisher", "Score Editor"):
            user = get_user_model().objects.create_user(role, password="local-test-password", is_staff=True)
            user.groups.add(Group.objects.get(name=role))
            if role == "Publisher":
                cls.publisher = user
            else:
                cls.editor = user
        cls.edition = Edition.objects.create(name="Test cup", slug="test-cup", published=True)
        cls.home = Team.objects.create(edition=cls.edition, name="Test Home", group="A")
        cls.away = Team.objects.create(edition=cls.edition, name="Test Away", group="A")
        cls.player = Player.objects.create(team=cls.home, name="Test Player", published=True)
        cls.match = Match.objects.create(edition=cls.edition, home=cls.home, away=cls.away, published=True)

    def setUp(self):
        self.staff = APIClient()
        self.staff.force_login(self.publisher)

    def public(self):
        return self.client.get("/api/tournament/?edition=test-cup").json()

    def live(self, action="start", live_version=0, match_version=1, match=None, client=None, **scores):
        return (client or self.staff).post(
            f"/api/v1/staff/matches/{(match or self.match).pk}/live/",
            dict(action=action, live_version=live_version, match_version=match_version, **scores), format="json",
        )

    def test_live_score_does_not_change_official_result_tables_or_player_leaders(self):
        before = self.public()
        before_match = before["matches"][0]
        self.assertEqual((before_match["is_live"], before_match["live_score"]), (False, None))
        start = self.live()
        self.assertEqual(start.status_code, 200, start.data)
        self.assertEqual((start.data["is_live"], start.data["live_score"], start.data["live_version"]), (True, [0, 0], 1))
        score = self.live("score", live_version=1, home_score=2, away_score=1)
        self.assertEqual(score.status_code, 200, score.data)
        self.assertEqual((score.data["version"], score.data["live_score"], score.data["home_score"]), (1, [2, 1], None))
        data = self.public()
        match = data["matches"][0]
        self.assertEqual((match["status"], match["score"], match["is_live"], match["live_score"]), ("scheduled", None, True, [2, 1]))
        self.assertIsNone(match["result_revision"])
        self.assertEqual(match["statistics"], [])
        self.assertEqual(data["standings"], before["standings"])
        self.assertEqual(data["leaders"], before["leaders"])
        self.assertEqual(data["qualification_status"], before["qualification_status"])
        self.assertEqual(data["data_revision"], before["data_revision"] + 2)
        self.assertEqual(ControlAudit.objects.filter(action__in=("match started", "live score updated")).count(), 2)

    def test_draft_survives_score_edits_then_approved_final_clears_live(self):
        self.live()
        revision = self.staff.post("/api/v1/staff/revisions/", {
            "match": self.match.pk, "match_version": 1, "home_score": 1, "away_score": 0,
            "statistics": [{"player": self.player.pk, "goals": 1, "assists": 0, "clean_sheet": False}],
        }, format="json")
        self.assertEqual(revision.status_code, 201, revision.data)
        self.assertEqual(self.live("score", 1, home_score=3, away_score=0).status_code, 200)
        pk = revision.data["id"]
        self.assertEqual(self.staff.post(f"/api/v1/staff/revisions/{pk}/submit/", {}, format="json").status_code, 200)
        approval = self.staff.post(f"/api/v1/staff/revisions/{pk}/approve/", {}, format="json")
        self.assertEqual(approval.status_code, 200, approval.data)
        self.match.refresh_from_db()
        self.assertEqual((self.match.live_home_score, self.match.live_away_score, self.match.live_version), (None, None, 3))
        data = self.public()
        self.assertEqual((data["matches"][0]["status"], data["matches"][0]["score"], data["matches"][0]["is_live"]), ("finished", [1, 0], False))
        self.assertEqual(data["standings"]["A"][0]["points"], 3)
        self.assertEqual(data["leaders"]["goals"][0]["total"], 1)
        self.assertEqual(self.live("score", 3, 2, home_score=9, away_score=0).status_code, 409)
        self.assertEqual(self.live("start", 3, 2).status_code, 409)

    def test_stale_actions_and_identical_scores_do_not_mutate(self):
        self.assertEqual(self.live("score", home_score=1, away_score=0).status_code, 409)
        self.assertEqual(self.live().status_code, 200)
        revision = self.public()["data_revision"]
        self.assertEqual(self.live().status_code, 409)
        self.assertEqual(self.live(live_version=1).status_code, 409)
        self.assertEqual(self.live("score", 1, 2, home_score=1, away_score=0).status_code, 409)
        self.assertEqual(self.live("score", 1, home_score=0, away_score=0).status_code, 200)
        self.assertEqual(self.public()["data_revision"], revision)
        self.assertEqual(self.live("score", 1, home_score=1).status_code, 400)
        self.assertEqual(self.live("score", 1, home_score=-1, away_score=0).status_code, 400)
        self.assertEqual(self.live("score", 1, home_score=0, away_score=32768).status_code, 400)

    def test_private_unassigned_ineligible_and_postponed_fixtures(self):
        for fields in (
            {"published": False, "home": self.home, "away": self.away},
            {"published": True},
            {"published": True, "home": self.home, "away": self.away, "status": "postponed"},
            {"published": True, "home": self.home, "away": self.away, "status": "cancelled"},
        ):
            fixture = Match.objects.create(edition=self.edition, **fields)
            self.assertEqual(self.live(match=fixture).status_code, 409)
        self.assertEqual(self.live().status_code, 200)
        url = f"/api/v1/staff/matches/{self.match.pk}/"
        blocked = self.staff.patch(url, {"stage": "final", "version": 1}, format="json")
        self.assertEqual(blocked.status_code, 400, blocked.data)
        postponed = self.staff.patch(url, {"status": "postponed", "version": 1}, format="json")
        self.assertEqual(postponed.status_code, 200, postponed.data)
        self.assertEqual((postponed.data["is_live"], postponed.data["live_score"], postponed.data["live_version"]), (False, None, 2))
        self.assertEqual(self.live(live_version=2, match_version=2).status_code, 409)

    def test_unpublishing_an_edition_clears_and_invalidates_live_scores(self):
        self.assertEqual(self.live().status_code, 200)
        url = f"/api/v1/staff/editions/{self.edition.pk}/"
        hidden = self.staff.patch(url, {"published": False}, format="json")
        self.assertEqual(hidden.status_code, 200, hidden.data)
        self.assertEqual(self.client.get("/api/tournament/?edition=test-cup").status_code, 404)
        self.match.refresh_from_db()
        self.assertEqual((self.match.is_live, self.match.live_version), (False, 2))
        self.assertEqual(self.live(live_version=2).status_code, 409)
        shown = self.staff.patch(url, {"published": True}, format="json")
        self.assertEqual(shown.status_code, 200, shown.data)
        self.assertEqual(self.live("score", 1, home_score=1, away_score=0).status_code, 409)
        self.assertFalse(self.public()["matches"][0]["is_live"])

    def test_restricted_to_signed_in_publisher_with_csrf_and_no_fixture_write_bypass(self):
        plain = APIClient()
        self.assertEqual(self.live(client=plain).status_code, 403)
        plain.force_login(self.editor)
        self.assertFalse(plain.get("/api/v1/staff/session/").json()["can_publish_live"])
        self.assertEqual(self.live(client=plain).status_code, 403)
        csrf = APIClient(enforce_csrf_checks=True)
        csrf.force_login(self.publisher)
        self.assertTrue(csrf.get("/api/v1/staff/session/").json()["can_publish_live"])
        self.assertEqual(self.live(client=csrf).status_code, 403)
        denied = self.staff.patch(f"/api/v1/staff/matches/{self.match.pk}/",
                                  {"version": 1, "live_home_score": 5, "live_away_score": 0}, format="json")
        self.assertEqual(denied.status_code, 400, denied.data)
        token = csrf.get("/api/v1/staff/csrf/").json()["csrfToken"]
        authorized = csrf.post(f"/api/v1/staff/matches/{self.match.pk}/live/",
                               {"action": "start", "live_version": 0, "match_version": 1}, format="json",
                               HTTP_X_CSRFTOKEN=token)
        self.assertEqual(authorized.status_code, 200, authorized.data)

    def test_audit_failure_rolls_back_live_score_and_public_revision(self):
        revision = self.public()["data_revision"]
        with patch("tournament.services.live_scores.audit", side_effect=RuntimeError("audit failed")):
            with self.assertRaises(RuntimeError):
                self.live()
        self.assertFalse(self.public()["matches"][0]["is_live"])
        self.assertEqual(self.public()["data_revision"], revision)

    def test_direct_final_approval_works_while_live(self):
        self.assertEqual(self.live().status_code, 200)
        final = self.staff.post("/api/v1/staff/revisions/", {
            "match": self.match.pk, "match_version": 1, "home_score": 0, "away_score": 0, "publish": True,
        }, format="json")
        self.assertEqual(final.status_code, 201, final.data)
        match = self.public()["matches"][0]
        self.assertEqual((match["score"], match["live_score"], match["is_live"]), ([0, 0], None, False))

    def test_live_credits_publish_without_official_statistics(self):
        self.assertEqual(self.live().status_code, 200)
        before = self.public()
        scorers = [{"side": "home", "name": "  Test   Scorer  ", "goals": 2}]
        assists = [{"side": "home", "name": "Test Assistant", "assists": 1}]
        score = self.live("score", 1, home_score=2, away_score=0, live_scorers=scorers, live_assists=assists)
        self.assertEqual(score.status_code, 200, score.data)
        public = self.public()
        row = public["matches"][0]
        self.assertEqual(row["live_scorers"], [{"side": "home", "name": "Test Scorer", "goals": 2}])
        self.assertEqual(row["live_assists"], assists)
        self.assertEqual(row["statistics"], [])
        self.assertEqual(public["leaders"], before["leaders"])
        self.assertEqual(public["standings"], before["standings"])
        self.assertEqual(public["data_revision"], before["data_revision"] + 1)
        match = self.staff.get(f"/api/v1/staff/matches/{self.match.pk}/").json()
        self.assertEqual(match["live_scorers"], row["live_scorers"])
        self.assertEqual(match["live_assists"], assists)

    def test_omission_preserves_explicit_empty_clears_and_valid_details_bump_revision(self):
        self.live()
        s = [{"side": "home", "name": "Test Scorer", "goals": 1}]
        a = [{"side": "home", "name": "Test Assistant", "assists": 1}]
        score = self.live("score", 1, home_score=1, away_score=0, live_scorers=s, live_assists=a)
        self.assertEqual(score.status_code, 200, score.data)
        score = self.live("score", 2, home_score=2, away_score=0)
        self.assertEqual((score.data["live_scorers"], score.data["live_assists"]), (s, a))
        revision = self.public()["data_revision"]
        score = self.live("score", 3, home_score=2, away_score=0, live_assists=[])
        self.assertEqual(score.status_code, 200, score.data)
        self.assertEqual((score.data["live_scorers"], score.data["live_assists"]), (s, []))
        self.assertEqual(self.public()["data_revision"], revision + 1)
        duplicate = self.live("score", 4, home_score=2, away_score=0)
        self.assertEqual(duplicate.data["live_version"], 4)
        self.assertEqual(self.public()["data_revision"], revision + 1)

    def test_live_credit_validation_is_per_side_and_rejects_ambiguous_names(self):
        self.live()
        for bad in (
            {"live_scorers": [{"side": "home", "name": "Test", "goals": 2}]},
            {"live_assists": [{"side": "away", "name": "Test", "assists": 1}]},
            {"live_scorers": [{"side": "home", "name": "É", "goals": 1},
                             {"side": "home", "name": "e\u0301", "goals": 1}]},
            {"live_assists": [{"side": "home", "name": "Player\nBreak", "assists": 1}]},
            {"live_scorers": [{"side": "home", "name": 123, "goals": 1}]},
            {"live_scorers": [{"side": "home", "name": " ", "goals": 1}]},
            {"live_assists": [{"side": "third", "name": "Test", "assists": 1}]},
            {"live_assists": [{"side": "home", "name": "a" * 101, "assists": 1}]},
        ):
            hit = self.live("score", 1, home_score=1, away_score=0, **bad)
            self.assertEqual(hit.status_code, 400, hit.data)
        okay = self.live("score", 1, home_score=1, away_score=1,
            live_scorers=[{"side": "home", "name": "X" * 100, "goals": 1},
                          {"side": "away", "name": "X" * 100, "goals": 1}])
        self.assertEqual(okay.status_code, 200, okay.data)
        stale_metadata_on_score_drop = self.live("score", 2, home_score=0, away_score=1)
        self.assertEqual(stale_metadata_on_score_drop.status_code, 400, stale_metadata_on_score_drop.data)
        replacement = self.live("score", 2, home_score=0, away_score=1, live_scorers=[])
        self.assertEqual(replacement.status_code, 200, replacement.data)

    def test_final_and_new_session_do_not_reuse_live_stat_data(self):
        self.live()
        self.live("score", 1, home_score=1, away_score=0,
                  live_scorers=[{"side": "home", "name": "Test Scorer", "goals": 1}])
        # Emulate an earlier backend changing the score version without metadata.
        Match.objects.filter(pk=self.match.pk).update(live_version=3, live_home_score=2)
        self.assertEqual(self.public()["matches"][0]["live_scorers"], [])
        self.live("score", 3, home_score=2, away_score=0,
                  live_scorers=[{"side": "home", "name": "Test Scorer", "goals": 2}])
        final = self.staff.post("/api/v1/staff/revisions/", {
            "match": self.match.pk, "match_version": 1, "home_score": 2, "away_score": 0, "publish": True,
        }, format="json")
        self.assertEqual(final.status_code, 201, final.data)
        self.match.refresh_from_db()
        self.assertEqual(self.match.live_details, {})
        row = self.public()["matches"][0]
        self.assertEqual((row["score"], row["live_scorers"], row["live_assists"]), ([2, 0], [], []))
        self.assertEqual(row["statistics"], [])
