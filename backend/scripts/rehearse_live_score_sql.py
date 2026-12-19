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

PRIOR = "0010_alter_resultrevision_options_and_more"
TARGET = "0011_match_live_scores"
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

sql = f"""-- Unity Cup live-score migration from checkout {head}.
BEGIN;
SET LOCAL lock_timeout = '3s';
SET LOCAL statement_timeout = '30s';
LOCK TABLE django_migrations IN SHARE ROW EXCLUSIVE MODE;
DO $nauc_guard$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM django_migrations WHERE app = 'tournament' AND name = '{PRIOR}') THEN
        RAISE EXCEPTION 'NAUC prior migration missing; no changes applied';
    END IF;
    IF EXISTS (SELECT 1 FROM django_migrations WHERE app = 'tournament' AND name = '{TARGET}') THEN
        RAISE EXCEPTION 'NAUC target migration already recorded; no changes applied';
    END IF;
END;
$nauc_guard$;
{chr(10).join(generated[1:-1])}
INSERT INTO django_migrations (app, name, applied)
VALUES ('tournament', '{TARGET}', CURRENT_TIMESTAMP);
COMMIT;
"""
connections.close_all()

with psycopg.connect(make_conninfo(dsn, dbname="postgres"), autocommit=True) as admin:
    admin.execute("CREATE DATABASE nauc_sql_rehearsal TEMPLATE nauc_test")
target_dsn = make_conninfo(dsn, dbname="nauc_sql_rehearsal")
guard_connection = make_conninfo(dsn, dbname="nauc_sql_rehearsal")
with psycopg.connect(guard_connection, autocommit=True) as test:
    try:
        test.execute("BEGIN")
        test.execute("DELETE FROM django_migrations WHERE app = %s AND name = %s", ("tournament", PRIOR))
        # Remove the leading BEGIN to nest the guard in this rollback-only transaction.
        test.execute(sql[sql.index("SET LOCAL"):])
    except psycopg.errors.RaiseException as error:
        assert "prior migration missing" in str(error)
    else:
        raise AssertionError("SQL unexpectedly ran without the prior migration marker")
    finally:
        test.execute("ROLLBACK")

with psycopg.connect(target_dsn, autocommit=True) as test:
    test.execute(sql)
    m = test.execute("""
        SELECT home_score, away_score, live_home_score, live_away_score, live_version, approved_revision_id
        FROM tournament_match WHERE id = 1
    """).fetchone()
    assert m[:5] == (2, 0, None, None, 0) and m[5] is not None
    try:
        test.execute(sql)
    except psycopg.errors.RaiseException as error:
        test.execute("ROLLBACK")
        assert "already recorded" in str(error)
    else:
        raise AssertionError("Reapplying guarded SQL should fail")
    assert test.execute("SELECT count(*) FROM django_migrations WHERE app = %s AND name = %s",
                        ("tournament", TARGET)).fetchone()[0] == 1

prior = Path(sys.argv[1]) / "backend" / "manage.py"
env = dict(os.environ, DATABASE_URL=target_dsn)
env.pop("DJANGO_SETTINGS_MODULE", None)
env.pop("PYTHONPATH", None)
subprocess.run([sys.executable, str(prior), "shell", "-c",
    'from tournament.models import Match; old = Match.objects.get(pk=1); '
    'Match.objects.create(edition=old.edition, home_label="Fallback rollback compatibility", published=True)'],
    env=env, check=True)
with psycopg.connect(target_dsn) as test:
    assert test.execute("SELECT live_version, live_home_score, live_away_score FROM tournament_match WHERE home_label = %s",
                        ("Fallback rollback compatibility",)).fetchone() == (0, None, None)
subprocess.run([sys.executable, "backend/manage.py", "migrate", "tournament", TARGET, "--check"], env=env, check=True)
Path(sys.argv[2]).write_text(sql)
print("Verified guarded PostgreSQL SQL, prior result, old API insertion, and Django migration record.")
