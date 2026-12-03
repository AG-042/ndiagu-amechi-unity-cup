# Delivery status

3 December 2026. Local implementation of phases 1 and 2 from [the architecture plan](architecture-and-design.md). No deployment.

## Baseline checks

The supplied directory had no `.git`, installed dependencies, or SQLite database. There was no Git diff to inspect. Original file hashes were recorded in `/tmp/nacu-baseline.json`, and the original frontend was copied to `/tmp/nacu-original/frontend` before replacing its screen. These temporary backups are session artifacts, not permanent version control.

Installed the locked frontend dependencies with `npm ci` and Python requirements in `.venv`. Initial checks could not run until installation completed; network access required escalation.

| Check | Original baseline outcome |
| --- | --- |
| Django tournament tests | 4 passed |
| Migration drift | No changes detected |
| TypeScript | Passed against the saved original frontend |
| Production build | Passed with `npm run build -- --webpack` against the saved original frontend |
| Default Turbopack build | Temporary-copy dependency resolution failed because its node_modules symlink points outside its root. In the actual checkout, Turbopack also failed to bind its worker port, including after escalation. |
| Local API | `/api/health/` and `/api/tournament/` returned 200 |

Only after confirming that no database existed, ran migrations and loaded the 25-object demo fixture into a new `backend/db.sqlite3`. No reseeding of an existing database occurred. All original backend source, migration files, demo JSON, dependency inputs, and architecture/MVP documents remain unchanged.

## Redesigned overview

The overview now has the green and paper design, compact persistent NACU header, featured next match with latest-result fallback, fixtures, recent results, compact group tables with full-table disclosures, proposed knockout fixtures, player statistic controls, news, teams, and pending rules. All matches remain accessible through the overview's All matches section.

`frontend/app/page.tsx` fetches the aggregate API on the server. Shared types, date formatting, and featured-match selection live in `frontend/lib/tournament.ts`; the uncached server-only helper lives in `frontend/lib/api.ts`. Reusable presentation is extracted into `frontend/components/overview.tsx`. Only the leaderboard and refresh controls require client components. No standings or qualification calculations moved to Next.js.

Refresh checks the same-origin proxy, then refreshes server-rendered content. Failed proxy requests leave the displayed snapshot in place and show a retry message. Initial API failure renders an explicit alert and retry control. Snapshot time is labelled separately from fixture kickoff; both use Africa/Lagos and WAT. No live status is inferred. Demo content is explicitly labelled fictional.

The existing aggregate API has no edition listing or result-approval status. The header therefore identifies the returned edition; an actual edition selector belongs with the versioned resources. “Full time” currently reflects the legacy API's non-null score contract, not a newly introduced approval workflow.

## Verification of the overview

| Check | Outcome |
| --- | --- |
| TypeScript | Passed |
| Production Webpack build | Passed; `/` is dynamically server rendered |
| Featured match and date regressions | 4 passed: nearest fixture, latest-result/0–0 fallback, overdue/empty schedule, unknown date/WAT |
| Production homepage | HTTP 200; fixture names, tables, demo label and pending rules present in initial HTML before hydration |
| Browser proxy | `/api/tournament/?edition=demo` and `/api/tournament?edition=demo` both returned 200 and matched Django's direct payload |
| API unavailable | With Django temporarily stopped, the homepage rendered an alert and Try again control without substituted sample data |
| Mobile, desktop and keyboard browser QA | Pending: the computer-use browser host is unavailable. Responsive CSS, focus styles, semantic tables, native disclosures, 44px controls and reduced-motion support are implemented but visual layout, hydration interactions and retry clicks have not been verified in a browser. |

Run regression checks from the repository root:

```sh
.venv/bin/python backend/manage.py test tournament
.venv/bin/python backend/manage.py makemigrations --check --dry-run
node --experimental-strip-types --test frontend/tests/overview.test.mjs
cd frontend
npm run typecheck
npm run build -- --webpack
```

For local development in environments with the same Turbopack port restriction, use `npm run dev -- --webpack`. `DJANGO_API_ORIGIN` defaults to `http://127.0.0.1:8000`; set it in the frontend process environment (or `frontend/.env.local`) when overriding the backend. It is never exposed as a `NEXT_PUBLIC_` variable.

## Remaining delivery sequence

Phase 2's browser acceptance remains pending. Phase 3 is next: domain/status validation, immutable result revisions, transactional approval, permissions and intentional legacy-data migration. Phase 4's versioned API and shareable detail pages are not implemented. Phase 5's launch preparation is not implemented.

Competition decisions remain pending: official teams/dates/venues/player details, group tiebreakers, semifinal pairings, knockout tie resolution, statistic definitions and editor/reviewer exceptions. Standings are provisional; alphabetical ordering grants no qualification. Proposed demo bracket labels are preserved and clearly marked pending. No automatic advancement or production services were introduced.

## UX redesign and dedicated pages

The later UX pass replaces repeated card grids with one featured matchup, compact match rows, a restrained white/green shell, team-initial shield placeholders and a consistent local SVG icon set. Icons accompany text labels and are hidden from assistive technology when decorative. Controls retain visible focus, touch sizing and reduced-motion support.

The design direction uses [NN/g visual hierarchy guidance](https://www.nngroup.com/articles/visual-hierarchy-ux-definition/), familiar [UEFA section organization](https://www.uefa.com/uefachampionsleague/fixtures-results/), and [W3C touch-target guidance](https://www.w3.org/WAI/WCAG22/Understanding/target-size-enhanced.html). These inform the direction; they do not substitute for supporter usability testing.

Following the request to replace the single-page structure, `/` and `/editions/[slug]` now provide a shorter overview. Dedicated edition-scoped pages are implemented at:

- `/editions/[slug]/matches`: fixtures/results views and URL-preserved team/stage filters.
- `/editions/[slug]/standings`: group tables, full-table disclosures and proposed knockout bracket.
- `/editions/[slug]/teams`: teams by group, with links to their filtered matches.
- `/editions/[slug]/players`: goals, assists and saves controls.
- `/editions/[slug]/news`: published updates.
- `/editions/[slug]/rules`: competition format and pending organizer decisions.

Shared navigation links to pages and marks the current page. All pages read the existing aggregate API; no data was reseeded and no backend models or fixture data changed. Unknown or unpublished editions and unknown section names return 404. API connection failures retain a retryable error state.

Verification: homepage, edition overview and all six section pages returned 200; unknown edition/section returned 404; team plus results filtering produced the expected two demo matches; an unknown-team filter rendered an empty state with a reset link. TypeScript, the Webpack production build, four overview regressions and four Django tests passed. Browser visual/keyboard inspection was attempted again but remains blocked by the unavailable browser access host and missing computer-use permissions. Dedicated section pages are implemented; versioned resources and individual match/team/article detail pages remain future work alongside the result-approval workflow.

## Backend and custom organizer controls

The user requested a separate simple Next.js control interface rather than relying on Django Admin. `/control` now has a protected dashboard, fixture/team/player/news forms, result drafts and publication, and edition/venue settings. `/control/login` uses only username and password. One-time private account creation is available through `create_organizer`; no default password or account was introduced.

The user confirmed group ranking by points, goal difference and goals scored, crossed semifinals A1–B2/B1–A2, manual decisions for complete ties, automatic progression when criteria are met, and direct publication by one authorized organizer. Those decisions supersede the earlier proposed manual-only progression and mandatory separate-reviewer defaults. Knockout tie procedures and detailed statistic definitions remain pending.

The backend now owns immutable result snapshots, transactional publication, optimistic fixture/result checks, publication permissions, manual tie decisions, automatic bracket assignment and audit records. It preserves existing results during draft corrections. Public tables, leaderboards and match scores use the approved snapshot. New keeper statistics use clean sheets; original saves remain stored without being exposed as a metric. Teams now support sponsors, the venue is edition-wide, and fixture dates can precede participant assignments. News entry uses heading/body and server-side publication time.

All original database column values were compared against the pre-migration backup and preserved. Migrations were applied without reseeding. The original aggregate endpoint remains functional and versioned public list/detail APIs are available. Individual public detail UI routes remain outside this control-interface implementation; existing section pages continue to work. See [Organizer control](control-interface.md) for setup, workflow and access details.

Final control-interface verification: 22 Django tests and four overview regressions passed; migration drift check, TypeScript and Webpack production build passed. Runtime checks confirmed login HTTP 200, protected `/control` redirect to login, anonymous staff API denial (403), public API and player page success (200), and Clean sheets in place of Saves. A temporary account verified the full Next.js-proxy CSRF/login/session/protected-page/staff-data/logout flow and was removed with its session afterward. No tournament data was changed by that smoke test. Browser visual/keyboard inspection remains unverified because computer-use permissions/browser access were unavailable. Development servers remain running; the actual organizer login must be created privately with `create_organizer`.
