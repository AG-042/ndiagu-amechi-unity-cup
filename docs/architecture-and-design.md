# NACU Architecture and Design Plan

Prepared for the Codex chat **Run the Next.js and Django starter locally with demo data.**

Project: `/Users/AG/Documents/ndiagu-amechi-unity-cup`  
Status: Proposed implementation plan, 3 December 2026.

Build a mobile-first home for the Ndiagu Amechi Unity Cup: supporters can find the next match, check confirmed results and standings, and follow teams and players. Organizers maintain fixtures and publish verified scores through Django Admin. Extend the existing Next.js and Django starter in place.

## Existing foundation

The starter already contains Next.js App Router, TypeScript and Tailwind; Django 5.2 and Django REST Framework; SQLite locally with PostgreSQL configuration available; and fictional demo data. The current domain models are Edition, Team, Match, Player, PlayerStat and News.

The public homepage currently fetches one tournament payload in the browser and displays fixtures, results, two group tables, three player leaderboards and news. `/api/tournament/` returns the latest published edition, or an edition selected by slug. `/api/health/` provides a basic health check. Django Admin supports data entry.

Important gaps: completed matches are inferred from the presence of scores; there is no result approval workflow, explicit active edition, knockout progression engine, or dedicated team and match pages. The current alphabetical fallback for tied teams is a display order and must never determine qualification.

## Product scope

Keep six teams in two groups for the first edition. Supporters browse without signing in. Organizers use authenticated staff accounts. Keep user accounts for supporters, payments, registrations, streaming, notifications and automated live commentary outside the first release.

The first release must answer four questions quickly: Who plays next? What was the result? Where does my team stand? Who is leading the player statistics?

## Application architecture

```mermaid
flowchart LR
    Fan[Supporter browser] --> Web[Next.js public site]
    Web --> API[Django read-only tournament API]
    Fan --> Proxy[Same-origin /api proxy for refreshes]
    Proxy --> API
    Staff[Organizer browser] --> Admin[Django Admin]
    Admin --> Services[Validation and publishing services]
    Services --> DB[(SQLite locally / PostgreSQL in production)]
    API --> Queries[Public queries and standings calculations]
    Queries --> DB
```

Django owns tournament rules, publication, permissions, standings and statistics. Next.js owns presentation, navigation and public page rendering. Next.js must not write tournament tables directly or duplicate qualification logic.

Use Server Components for the initial public page data, with small Client Components for filters, leaderboard tabs and refresh controls. This follows the documented Next.js split between server data access and browser interactivity. [Next.js component guidance](https://nextjs.org/docs/app/getting-started/server-and-client-components)

Fetch Django directly from the Next.js server using a server-only `DJANGO_API_ORIGIN`; browser refresh requests use the existing same-origin proxy. Preserve trailing-slash behavior and test both paths. Start with uncached reads and manual refresh, avoiding a separate cache invalidation system at this scale. If automatic refresh is added later, poll only visible match pages, preserve the last successful snapshot, and label its time.

Use one Next.js application, one Django application and one database. No queue, Redis, WebSockets or separate microservices are needed for this scope.

## Public routes and page hierarchy

| Route | Main content |
| --- | --- |
| `/` | Current edition overview and links to its sections |
| `/editions/[slug]` | Shareable edition overview, including archived editions |
| `/editions/[slug]/matches` | Fixtures and results with stage and team filters |
| `/editions/[slug]/matches/[id]` | Teams, kickoff, venue, status, confirmed score and published player statistics |
| `/editions/[slug]/standings` | Groups, qualification explanation and knockout bracket |
| `/editions/[slug]/teams/[id]` | Team identity, published roster, fixtures and results |
| `/editions/[slug]/players` | Goals, assists and saves leaderboards |
| `/editions/[slug]/news` | Published tournament updates |
| `/editions/[slug]/news/[id]` | Shareable article |
| `/admin/` | Organizer editing and publishing |

Use a persistent header with the full tournament name, compact NACU mark, edition selector and navigation. On mobile, offer Overview, Matches, Table and More; put teams, players and news in More. Preserve selected filters in URL parameters.

### Homepage composition

1. Compact edition header and tournament title.
2. Featured match: nearest scheduled match; fall back to the latest confirmed result; show an honest empty state if neither exists.
3. Upcoming fixtures and latest results, each with a link to all matches.
4. Compact Group A and Group B standings with a qualification explanation.
5. Semifinals and final bracket, using qualification labels until participants are confirmed.
6. Player leaders and latest news.
7. Organizer contact information when provided, tournament rules and credits.

Desktop uses a 12-column grid: the featured match occupies eight columns and the next fixtures occupy four; the group tables sit side by side. Mobile stacks sections in the same reading order. Scores and next kickoff should be visible near the top without a large decorative hero pushing them down.

## Visual design proposal

Use a community football identity with deep green framing, warm light reading surfaces, bold scores and lime accents. Carry forward the starter's green identity while making tables and match information easier to scan.

| Token | Value and purpose |
| --- | --- |
| Ink | `#10251D`, body copy and dark surfaces |
| Forest | `#123B2A`, header and featured match |
| Paper | `#F5F4ED`, page background |
| Surface | `#FFFFFF`, tables and cards |
| Lime | `#C6EF63`, emphasis with dark text |
| Muted text | `#53625A` on light surfaces |
| Border | `#D9DFD7`, quiet separators |
| Error | `#A12622`, error text with an icon and label |

Use the existing system sans-serif stack initially. Headings are heavy and compact; scores use tabular numerals. Use 16px body text, 12–14px metadata, 28–48px page headings and 40–64px featured scores. Start with 16px mobile page padding, 24–32px desktop padding, 8px spacing increments, 12px card radii and a 1152px content limit.

Build reusable components: SiteHeader, EditionPicker, FeaturedMatch, MatchCard, MatchStatus, StageFilter, StandingsTable, KnockoutBracket, TeamIdentity, Leaderboard, NewsCard, EmptyState and DataUnavailable.

Match cards place stage and status above two team rows; score or kickoff appears on the right. A confirmed result reads “Full time”; a postponed match reads “Postponed”; unknown dates read “Kickoff to be confirmed”. Never represent an unplayed match as 0–0 or infer a live state from kickoff time.

Use a small typographic NACU mark until an official crest is supplied. Team initials are acceptable placeholders. Keep all demo content visibly labelled. Use organizer-approved images when available; the first version should remain useful without photography.

Maintain readable contrast, visible keyboard focus, 44px minimum interactive targets and reduced-motion support. Use semantic tables with captions and row headings. On narrow screens, show Team, P, GD and Pts first, with access to the full table. Convey qualification and match status with text as well as color. Test at 360px and with keyboard navigation.

## Domain changes and tournament rules

| Entity | Proposed additions |
| --- | --- |
| Edition | Explicit active flag, competition dates, published rules text, rules confirmation status and deterministic current-edition selection |
| Team | Stable public identity and optional short name and crest |
| Match | Explicit scheduled, postponed, cancelled and finished status; explicit result workflow; regulation score, optional extra-time score and separate shootout score |
| Result revision | Immutable candidate scores and player statistics, author, submitted time, approval state, reviewer, decision time and correction reason |
| Qualification decision | Confirmed stage participants, source positions, rules version and staff decision record |

Retain edition-scoped teams for the first release; a club history model can wait until multiple seasons require it. Keep the existing group field while the competition has exactly two groups.

Store scores as separate fields with clear meanings. Shootout goals never contribute to group goal difference or player goals. A score of zero is valid. A null score means no result. Group matches must have two distinct teams in the same group and edition. Player statistics must belong to a participating team; saves require a goalkeeper. Validate result statistics together with the result revision.

Only published fixtures appear publicly. Only the currently approved result revision contributes scores, standings and leaderboards. A draft correction must leave the previous approved revision visible until replacement approval succeeds. Approval updates the public revision atomically and increments an edition data revision; this avoids a score changing before its associated statistics.

Put validation and approval in explicit services called by Admin forms and actions. Call model validation deliberately on supported write paths and add database constraints where practical: Django does not automatically run `full_clean()` when `save()` is called. [Django model validation](https://docs.djangoproject.com/en/5.2/ref/models/instances/)

### Rules requiring organizer decisions

- Confirm the official team names, dates, venues and publishable player details.
- Confirm group tiebreakers and the resolution of complete ties. The current demo uses points, goal difference and goals scored, then an alphabetical display fallback.
- Confirm semifinal pairing, such as A1 versus B2 and B1 versus A2. Treat this as a proposal until approved.
- Confirm whether knockout ties use extra time, penalties, or another rule.
- Confirm goals, own goals, assists and goalkeeper-save definitions.

The UI may display standings before these rules are confirmed, with a clear provisional label. Do not award qualification based on the alphabetical display fallback. Block automated advancement while a qualifying tie is unresolved. For the first release, staff confirm qualifiers manually with an audit record after the group stage; a verified progression engine can follow once the rules are fixed.

## API evolution

Keep `/api/tournament/` working during the redesign. Extract its calculations into `services/standings.py` and public selection logic into `selectors.py`. Add serializers and tests around the public contract before changing the frontend.

Add read-only edition, match, team and news resources under `/api/v1/` as the detail pages arrive. Each public object needs a stable ID; matches should include team IDs alongside display names, machine-readable stage and status, timezone-aware kickoff, result revision and publication time. Edition responses should include `updated_at`, `data_revision`, rules status and qualification status. Filter every resource by published edition and object visibility, including detail endpoints.

Continue returning a compact aggregate payload for the overview. Paginate news and larger collections when needed. Return consistent 404 responses for unpublished content and useful empty arrays for published sections without entries. Public consumers must not receive draft candidates, staff notes or reviewer identities.

Store timestamps in UTC and display fixture times in Africa/Lagos with a visible WAT label. Keep Django as the single source for standings and leader totals; the browser may filter and format those values.

## Organizer workflow

1. An organizer selects the edition, enters teams, schedules fixtures and publishes the schedule.
2. A score editor enters a result revision and its player statistics, then submits it for review.
3. A publisher reviews the candidate and publishes it. One transaction updates the approved revision and public data revision.
4. The organizer opens the public match page to confirm the published result.
5. Corrections create another revision with a reason; they follow the same review path.

Create Score Editor and Publisher permission groups. Enforce permissions on services and Admin actions; hiding a button alone is insufficient. The default proposal separates editor and reviewer; confirm whether a small organizing team needs a documented exception. Keep Django Admin for this workflow until staff usage justifies a custom dashboard.

## Delivery sequence and acceptance

| Phase | Work | Acceptance |
| --- | --- | --- |
| 1 | Establish local baseline and inspect existing changes | Demo site and API run; current Django tests, migration check, TypeScript check and production build have recorded outcomes |
| 2 | Design shell and overview using the existing API | Green and paper design, featured match, fixtures, results and tables work at mobile and desktop sizes; demo badge and error states are visible |
| 3 | Domain validation and result approval | Draft results stay private; editor and publisher permissions work; correction approval changes scores and stats together; demo data migrates intentionally |
| 4 | Versioned detail resources and public routes | Shareable match, team, standings, player and news pages work; unpublished IDs return 404; current aggregate endpoint remains compatible |
| 5 | Tournament rules and launch preparation | Confirmed rules, audited qualifier selection, PostgreSQL rehearsal, HTTPS and secrets configuration, backups and restore rehearsal, and organizer walkthrough |

Use meaningful regression cases: 0–0 draw; tied standings requiring a decision; draft correction preserving an official score; group versus knockout totals; penalty shootout exclusion; postponed match; unpublished detail access; invalid cross-edition participants; unauthorized approval; and API failure with a retry. When the approval workflow is introduced, add transaction and stale-edit tests. Do not claim live scores before an explicit live update workflow exists.

## Instructions for the receiving Codex chat

Read this plan alongside `README.md` and `docs/mvp.md`, then inspect the actual local state before editing. Preserve existing work and keep the current starter runnable. Treat the architecture and visual direction as a proposed baseline; competition rules remain subject to the organizer decisions above.

Start with Phase 1, then build the Phase 2 overview against the existing read-only API for visual review. Extract components from `frontend/app/page.tsx`; add shared API types and a server-only data helper. Preserve fixture data and avoid reseeding an existing database without checking whether staff have edited it. Do not introduce production services or deploy as part of this handoff. After the initial screen is reviewable, continue into result approval and detail pages with migration and permission checks.

## Organizer-confirmed implementation updates — 3 December 2026

The organizer requested a separate protected Next.js `/control` interface, with username/password login, one shared venue, team names and sponsors, manual group assignment and fixture dates independent of participants, results, goals/assists/goalkeeper clean sheets (not saves), and heading/body news.

The organizer confirmed points → goal difference → goals scored, A1 vs B2 and B1 vs A2, and manual resolution of complete ties. Automatic progression after approved group/semifinal results is now authorized. Pre-entered dates must remain intact, and played or conflicting manually assigned knockout fixtures must be flagged for review rather than overwritten.

The organizer also confirmed single-organizer direct publication. This supersedes the proposed requirement for a different reviewer by granting Publishers a specific audited own-result publication permission; immutable revisions, validation and atomic publication still apply. Knockout tie procedures, detailed statistic definitions, official content and production preparation remain pending. See [Organizer control](control-interface.md) and [delivery status](delivery-status.md).
