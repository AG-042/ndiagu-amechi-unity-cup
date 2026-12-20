"""Generate guarded live-score SQL and verify it only against local synthetic PostgreSQL CI."""
import io
import os
from pathlib import Path
import re
import subprocess
import sys

import django
import psycopg
from psycopg.conninfo import conninfo_to_dict, make_conninfo
from django.core.management import call_command
from django.db import connections

PRIOR = "0011_match_live_scores"
TARGET = "0012_match_live_details"
dsn = os.environ["DATABASE_URL"]
params = conninfo_to_dict(dsn)
assert (params.get("host"), params.get("port"), params.get("dbname"), params.get("user")) == (
    "127.0.0.1", "5432", "nauc_test", "nauc_test"
), "This rehearsal is restricted to the disposable CI service."

django.setup()
out = io.StringIO()
call_command("sqlmigrate", "tournament", TARGET, stdout=out, no_color=True)
generated = out.getvalue().strip().splitlines()
assert generated[0] == "BEGIN;" and generated[-1] == "COMMIT;"
assert 'ALTER TABLE "tournament_match"' in "\n".join(generated)
head = subprocess.check_output(("git", "rev-parse", "HEAD"), text=True).strip()
assert re.fullmatch(r"[0-9a-f]{40}", head)

sql = f"""-- Unity Cup live player-credit migration from checkout {head}.
DO $nauc_live_scores$
BEGIN
    PERFORM set_config('lock_timeout', '3s', true);
    LOCK TABLE django_migrations IN SHARE ROW EXCLUSIVE MODE;
    IF NOT EXISTS (SELECT 1 FROM django_migrations WHERE app = 'tournament' AND name = '{PRIOR}') THEN
        RAISE EXCEPTION 'NAUC prior migration missing; no changes applied';
    END IF;
    IF EXISTS (SELECT 1 FROM django_migrations WHERE app = 'tournament' AND name = '{TARGET}') THEN
        RAISE EXCEPTION 'NAUC target migration already recorded; no changes applied';
    END IF;
{chr(10).join(generated[1:-1])}
    INSERT INTO django_migrations (app, name, applied)
    VALUES ('tournament', '{TARGET}', CURRENT_TIMESTAMP);
END;
$nauc_live_scores$;
"""
connections.close_all()

with psycopg.connect(make_conninfo(dsn, dbname="postgres"), autocommit=True) as admin:
    admin.execute("CREATE DATABASE nauc_live_details_rehearsal TEMPLATE nauc_test")
target_dsn = make_conninfo(dsn, dbname="nauc_live_details_rehearsal")

with psycopg.connect(target_dsn, autocommit=True) as test:
    test.execute("""
        INSERT INTO tournament_match (edition_id, stage, home_id, away_id, home_label, away_label, venue,
            published, status, auto_assigned, bracket_slot, version, live_home_score, live_away_score, live_version)
        VALUES (1, 'group', 1, 2, 'Live credits rehearsal', '', '', TRUE, 'scheduled', FALSE, '', 1, 2, 1, 3)
    """)
    live_query = """SELECT id, live_home_score, live_away_score, version, live_version, approved_revision_id
                    FROM tournament_match WHERE home_label = 'Live credits rehearsal'"""
    revision_query = "SELECT data_revision, updated_at FROM tournament_edition WHERE id = 1"
    official_query = "SELECT home_score, away_score, approved_revision_id FROM tournament_match WHERE id = 1"
    before_live = test.execute(live_query).fetchone()
    before_edition = test.execute(revision_query).fetchone()
    before_final = test.execute(official_query).fetchone()
    assert before_live[1:] == (2, 1, 1, 3, None)
    assert before_final[:2] == (2, 0) and before_final[2] is not None

    try:
        test.execute("BEGIN")
        test.execute("DELETE FROM django_migrations WHERE app = %s AND name = %s", ("tournament", PRIOR))
        test.execute(sql)
    except psycopg.errors.RaiseException as error:
        assert "prior migration missing" in str(error)
    else:
        raise AssertionError("SQL unexpectedly ran without the prior migration marker")
    finally:
        test.execute("ROLLBACK")

    test.execute(sql)
    assert test.execute(live_query).fetchone() == before_live
    assert test.execute(revision_query).fetchone() == before_edition
    assert test.execute(official_query).fetchone() == before_final
    assert test.execute("SELECT live_details FROM tournament_match WHERE id = %s",
                        (before_live[0],)).fetchone()[0] == {}
    try:
        test.execute(sql)
    except psycopg.errors.RaiseException as error:
        test.execute("ROLLBACK")
        assert "already recorded" in str(error)
    else:
        raise AssertionError("Reapplying guarded SQL should fail")

prior = Path(sys.argv[1]) / "backend" / "manage.py"
env = dict(os.environ, DATABASE_URL=target_dsn)
env.pop("DJANGO_SETTINGS_MODULE", None)
env.pop("PYTHONPATH", None)
subprocess.run([sys.executable, str(prior), "shell", "-c",
    'from tournament.models import Match; from tournament.services.live_scores import update_live_score; '
    'from django.contrib.auth import get_user_model; '
    'm = Match.objects.get(home_label="Live credits rehearsal"); assert m.live_score == [2, 1]; '
    'user = get_user_model().objects.create_superuser("synthetic-publisher"); '
    'm = update_live_score(user, m.pk, "score", m.version, m.live_version, 3, 1); assert m.live_score == [3, 1]; '
    'Match.objects.create(edition=m.edition, home_label="Old API insertion", published=True)'],
    env=env, check=True)
with psycopg.connect(target_dsn) as test:
    assert test.execute("SELECT live_details FROM tournament_match WHERE home_label = %s",
                        ("Old API insertion",)).fetchone()[0] == {}
    assert test.execute("SELECT count(*) FROM django_migrations WHERE app = %s AND name = %s",
                        ("tournament", TARGET)).fetchone()[0] == 1
subprocess.run([sys.executable, "backend/manage.py", "migrate", "tournament", TARGET, "--check"], env=env, check=True)
Path(sys.argv[2]).write_text(sql)
print("Verified guarded scorer SQL, preserved official and active scores/revisions, and previous API write compatibility.")
