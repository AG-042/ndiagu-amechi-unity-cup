# Organizer control

The organizer interface is part of the main Next.js application at `/control`. It is separate from Django Admin. `/control/login` asks only for a username and password. The protected layout verifies the Django staff session before rendering the workspace, and every staff API independently checks authentication and permissions.

## First login

With the local virtual environment installed and database migrated, create a private login in your terminal:

```sh
.venv/bin/python backend/manage.py create_organizer
```

The command prompts for a username, password and password confirmation. Password entry is hidden. It refuses to overwrite an existing account. Its default Publisher role supports the requested single-organizer workflow. No default account or shared password was created.

Optional limited accounts use `--role "Score Editor"`. They can draft and submit scores, while a Publisher publishes them. Django superusers can also sign in to the custom interface. The account-creation command does not require using Django Admin.

## Organizer workflow

On phones, use the bottom navigation: **Home**, **Fixtures**, **Results** and **Tools**. Home highlights the next scheduled fixture and, for publishers, submissions they can review. Tools has short descriptions and links to teams, players, news, settings and the public site. Your working edition stays selected as you move between organizer pages.


1. In Edition & venue, create/select an edition, set its one shared venue, and publish it when ready. Choose the current edition for the public homepage.
2. In Teams, enter each team name and sponsor. Assign Group A or B, or leave a team unassigned until ready.
3. Add players to a team and check Goalkeeper where appropriate. Player publication remains explicit.
4. In Fixtures, manually create group, semifinal or final fixtures. Enter a date/time in WAT with both teams left unassigned if needed. For a group match with participants, both teams must belong to the same group. Publish the fixture when ready.
5. In Results, select a fixture with both teams assigned. Enter scores, goals, assists and goalkeeper clean sheets. Save private draft keeps the candidate private. A score editor can submit their draft for review. With publishing permission, Review & publish shows a confirmation before the score and statistics are made public in one transaction. A published result also publishes its fixture, while an unpublished edition remains private.
6. Corrections create immutable revisions with a required reason. The previously approved revision remains public until the correction is published. There is no direct editing of public score fields through fixture forms.
7. In News, enter a heading and body, then Publish news. Publication time comes from the backend clock; the form has no scheduling fields.

Saves are not entered or displayed. Existing legacy saves remain in the original database records; they are not converted into clean sheets. Clean sheets are manually recorded for goalkeepers and rejected when the team conceded a goal. Player goals cannot exceed their team’s match score. Shootout scores are separate and never contribute player goals or group goal difference.

## Automatic progression

The organizer confirmed points → goal difference → goals scored, A1 vs B2 and B1 vs A2, and manual resolution of complete ties. The organizer also confirmed that an authorized Publisher may publish their own result. This exception is enforced with a specific permission and recorded on the immutable revision.

For the six-team first edition, automatic qualification requires two groups of three and the complete six-fixture single-round group schedule. Each pair in each group must have one published, non-cancelled fixture, and every such fixture must have an approved finished result. Duplicate or incomplete pairings cannot qualify teams. Draft corrections never change qualification.

If a complete tie remains, advancement pauses. In Results, expand Resolve a complete group tie, enter the three team positions and record the decision reason. Only teams tied on all three confirmed metrics may change order. Decisions are bound to the approved group result revisions and become stale after a correction.

Automatic assignments preserve pre-entered match dates. Unplayed automatic assignments can be updated after corrections. Manually assigned conflicting participants, or downstream matches with result revisions, require organizer review rather than silent overwriting. Approved semifinal winners fill the final. An unresolved knockout draw does not produce a winner. Knockout tie procedures remain pending; extra-time and shootout results can be explicitly recorded and published when actually used.

Public pages check for changed edition data every 30 seconds while visible. Connection failures retain the displayed snapshot and show a connection message. The backend updates tables and bracket within the publication transaction; browser refresh does not calculate tournament rules.

## API and access

Staff endpoints live under `/api/v1/staff/`: `csrf/`, `login/`, `logout/`, `session/`, `editions/`, `teams/`, `players/`, `matches/`, `news/`, `revisions/`, revision `submit/approve/reject` actions, and `qualification/`.

Login is session-based with an HTTP-only session cookie, a CSRF check including on login, and a basic local login throttle. Same-origin frontend requests carry the session automatically. Staff responses are private and uncached. State-changing requests require a CSRF token. Production mode uses secure cookies and requires the actual frontend origin in `DJANGO_CSRF_TRUSTED_ORIGINS`.

The public aggregate endpoint remains `/api/tournament/`. Read-only versioned resources are available at `/api/v1/editions/`, `/api/v1/editions/[slug]/`, and edition-scoped `matches/`, `teams/`, `news/`, with integer detail IDs. Unpublished edition, match, player and news data remain excluded. Public responses contain no draft candidates, correction reasons or reviewer identities.

## Migration and verification

The existing SQLite database was backed up to `/tmp/nacu-before-control/db.sqlite3` before migrations. All original edition, team, match, player, legacy statistics and news column values were compared with the backup and preserved. Existing scores were imported into three approved snapshots; the shared demo venue and existing bracket slots were carried forward. No existing database was reseeded.

Fresh installs that explicitly load the original demo fixture should run `import_legacy_results` afterward. Existing databases need `migrate` and `setup_control_roles`, without reloading the fixture.

Backend regression cases cover login/CSRF, permissions, direct publication, draft privacy, correction replacement, stale candidates, transaction rollback, scoreless draws, cross-edition validation, hidden detail access, clean sheets, sponsors, dates before teams, automatic semifinals/final, preserved dates, ties, corrections and active-edition switching. The implementation has been checked locally on SQLite. PostgreSQL concurrency rehearsal, production configuration, and browser visual/keyboard walkthrough remain pending.
