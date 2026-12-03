# Ndiagu Amechi Unity Cup

A mobile-first tournament website with a protected Next.js organizer interface. Next.js, TypeScript and Tailwind serve the public site. Django REST Framework serves read-only tournament data; The `/control` organizer area supports username/password sign-in, fixture and roster management, news, and result publication.

## Run locally

Prerequisites: Node.js 22+, npm, and Python 3.11+.

From the repository root, start the API in one terminal:

```sh
python3 -m venv .venv
source .venv/bin/activate
python -m pip install -r backend/requirements.txt
python backend/manage.py migrate
python backend/manage.py loaddata demo
python backend/manage.py import_legacy_results
python backend/manage.py setup_control_roles
python backend/manage.py runserver
```

In a second terminal:

```sh
cd frontend
npm ci
npm run dev
```

Open [the site](http://localhost:3000). Next.js proxies `/api/` to Django at `http://127.0.0.1:8000`.
To manage the tournament, run `python backend/manage.py create_organizer` and open [Organizer control](http://localhost:3000/control). Django Admin remains available for maintenance.
Generate your own secret and configure allowed hosts before deploying. SQLite is for local setup; set `PGDATABASE` and the remaining `PG*` variables to use PostgreSQL.

## Included

- Demo edition with two groups of three, fixtures and results, semifinals and final placeholders, standings, goals/assists/goalkeeper clean sheets, and news.
- Read-only API: `/api/health/` and `/api/tournament/` (latest edition; pass `?edition=demo` for the seeded data).
- Persistent edition, team, match, player, stats and news models. Public queries exclude drafts.

All seeded names and scores are fictional. Nothing is deployed from this repository by default.
See [MVP decisions](docs/mvp.md) for what remains before launch.
See [delivery status](docs/delivery-status.md) for the overview redesign, baseline outcomes and remaining acceptance checks.

## Checks

```sh
python backend/manage.py test tournament
python backend/manage.py makemigrations --check --dry-run
cd frontend && npm run typecheck && npm run build
```

## Organizer control

Start both development servers, then open [Organizer control](http://127.0.0.1:3000/control).
Create your username and password privately in a terminal:

```sh
.venv/bin/python backend/manage.py create_organizer
```

This creates a Publisher account for the simple single-organizer workflow. There is no default password. The command prompts for the password without displaying it. Use `--role "Score Editor"` for an account that can draft and submit results without publishing them.

The organizer can set one shared venue, create teams with sponsors, assign Group A/B, schedule dates before assigning teams, enter results and player goals/assists/clean sheets, assign knockout fixtures, and publish heading/body news. Publishing a result updates its score and player statistics together. The previous approved result remains public while a correction is a draft.

Confirmed qualification uses points, goal difference and goals scored, followed by A1 vs B2 and B1 vs A2. All six published group fixtures must have approved results. Complete ties require an audited organizer decision. Unplayed automatic bracket slots can update; manual assignments or later-stage result revisions are flagged for review instead of being overwritten. Public pages check for new published data every 30 seconds while visible.

For existing databases, run `migrate` and `setup_control_roles`; **do not reload demo fixtures over staff edits**. The data migration imports existing scores into approved snapshots without changing original fixture values. Legacy saves remain stored but are no longer shown or entered; clean sheets are explicitly recorded, never inferred from saves.

Production hosting is not configured here. Set `DJANGO_CSRF_TRUSTED_ORIGINS` to the actual frontend origin when deploying, alongside the existing secret, host, HTTPS and database configuration.
