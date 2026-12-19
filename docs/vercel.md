# Deploy NAUC to Vercel

Import the same GitHub repository into two standalone Vercel projects, both using `main` as the production branch. Use the `backend` root and Django preset for the API, and the `frontend` root and Next.js preset for the website.

## 1. Database and Django

Use a managed PostgreSQL database (for example Neon) with a pooled TLS connection string for the app. Use a separate database or branch for previews and never point them at the production database. In the Django project's Vercel settings:

| Variable | Value |
| --- | --- |
| `DATABASE_URL` | Pooled PostgreSQL connection string with TLS enabled |
| `DJANGO_SECRET_KEY` | A long, random secret unique to this environment |
| `DJANGO_ALLOWED_HOSTS` | API domain and any custom domains as comma-separated hostnames. Vercel system URLs are accepted when exposed. |
| `DJANGO_CSRF_TRUSTED_ORIGINS` | Exact HTTPS frontend origin(s), comma separated, without a trailing slash |

Vercel runs Django with debug disabled. Do not put these secrets in GitHub or copy database secrets into the frontend project. Keep automatic migrations out of the build. From a trusted terminal with `DJANGO_SECRET_KEY` configured, set `DATABASE_URL` to the database's direct TLS connection (not the pooled endpoint) before running:

```sh
python backend/manage.py migrate --noinput
python backend/manage.py setup_control_roles
python backend/manage.py create_organizer
```

Create and publish the official edition in Django admin with a separate admin account if no official edition exists yet. Only load the demo fixtures into an isolated demo database and label it as fictional. Never run `loaddata demo` against the production database.

### Live scoring rollout

Migration `tournament.0011_match_live_scores` adds nullable in-progress scores, a separate version, and a consistency check. The database retains the live-version default so the previous API can still insert fixtures between migration and deployment. It does not rewrite or backfill official results. Rehearse from a pre-migration snapshot in an isolated PostgreSQL database first. Keep that environment separate from production.

Before merging/deploying API code that reads the new fields, take a current backup and use an authorized terminal with the direct TLS connection to the intended production database. Check the migration plan and run the migration in a quiet window, without showing or committing credentials:

```sh
python backend/manage.py migrate tournament 0011_match_live_scores --plan
python backend/manage.py migrate tournament 0011_match_live_scores --noinput
python backend/manage.py showmigrations tournament
```

Then deploy the API and confirm the public tournament endpoint serves the existing fixtures/results with the new live fields; verify the signed-in Publisher sees `can_publish_live`. Do not start a real match or create a fake result just to verify production. The frontend must only show live controls when that capability is present.

Code predating live scoring can still read the expanded schema. Do not reverse the migration as part of a routine code rollback. If live scoring is already active for a fixture, retain the current backend until the official result has cleared the live score, or have an authorized operator clear the in-progress score and increment its version and the edition revision before reverting the API. Otherwise, the check constraint can reject an older backend's attempt to finalize a match without clearing its live state.

## 2. Next.js

Set `DJANGO_API_ORIGIN` on the frontend project to the HTTPS production origin of the backend (no `/api` suffix). Enable deployment protection for previews as appropriate, but the API origin the public website connects to must be reachable by the frontend. The website proxies the browser's API requests through its own origin, so CSRF and session cookies do not need cross-origin browser settings.

## 3. Check before sharing

On the backend URL check `/api/health/`, then `/api/tournament/` with a published edition to verify the database. On the frontend URL, check the homepage, schedule and results, then sign in under `/control` with an organizer account and verify dashboard calls succeed. An HTTP success on health alone does not prove the tournament is ready.

References: [Vercel Django support](https://vercel.com/changelog/zero-configuration-django-support), [monorepos](https://vercel.com/docs/monorepos), and [managed PostgreSQL](https://vercel.com/docs/postgres).
