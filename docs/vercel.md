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

## 2. Next.js

Set `DJANGO_API_ORIGIN` on the frontend project to the HTTPS production origin of the backend (no `/api` suffix). Enable deployment protection for previews as appropriate, but the API origin the public website connects to must be reachable by the frontend. The website proxies the browser's API requests through its own origin, so CSRF and session cookies do not need cross-origin browser settings.

## 3. Check before sharing

On the backend URL check `/api/health/`, then `/api/tournament/` with a published edition to verify the database. On the frontend URL, check the homepage, schedule and results, then sign in under `/control` with an organizer account and verify dashboard calls succeed. An HTTP success on health alone does not prove the tournament is ready.

References: [Vercel Django support](https://vercel.com/changelog/zero-configuration-django-support), [monorepos](https://vercel.com/docs/monorepos), and [managed PostgreSQL](https://vercel.com/docs/postgres).
