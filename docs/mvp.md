# MVP decisions

The first edition has six teams in two groups of three. Group matches award three points for a win, one for a draw and zero for a loss. Knockout matches never change group standings.

Confirmed by the organizer on 3 December 2026:

- Rank group teams by points, goal difference and goals scored.
- Semifinals pair A1 with B2 and B1 with A2.
- Complete ties wait for a recorded organizer decision. Alphabetical display order never determines qualification.
- One shared tournament venue; manual match dates can be entered before participants are known.
- Teams have a name and sponsor; staff assign the groups and fixtures.
- Record goals, assists and goalkeeper clean sheets. Saves are no longer a public or organizer metric; original legacy saves are preserved in the database.
- An authorized Publisher can publish a result directly without a second reviewer. Score Editors can still save drafts and submit them for review. Publication always uses an immutable revision and a transaction.
- After the six published group fixtures have approved results, populate semifinal slots automatically. Approved semifinal winners populate the final. Keep pre-entered dates. Do not overwrite played matches or conflicting manual assignments.
- News entry has only heading and body, with a Publish action.

Still pending before an official edition:

- Official names, dates, venue and approved publication of player details.
- Knockout tie procedures: extra time, penalties or another rule. The system stores reviewed extra-time and shootout scores separately and does not infer a winner from an unresolved draw.
- Detailed goals, own-goals, assist and goalkeeper clean-sheet eligibility definitions.
- Organizer walkthrough and visual/keyboard checks of the control screens.
- PostgreSQL concurrency and migration rehearsal, HTTPS, secrets, backups and a restore rehearsal before production hosting.
