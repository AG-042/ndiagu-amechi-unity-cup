import type { Match, TeamRosterLinks } from "../lib/tournament";
import { MatchRow } from "./match-ui";
import { Icon } from "./icon";
import Link from "next/link";

export type MatchFilters = { view?: string; team?: string; stage?: string };
export function MatchBrowser({ matches, filters, teams, teamLinks, basePath }: { matches: Match[]; filters: MatchFilters; teams: string[]; teamLinks: TeamRosterLinks; basePath: string }) {
  const view = ["fixtures", "results"].includes(filters.view ?? "") ? filters.view! : "all";
  const visible = matches.filter((m) => (view === "all" || (view === "results" ? m.score !== null : m.score === null)) && (!filters.team || m.home === filters.team || m.away === filters.team) && (!filters.stage || m.stage === filters.stage));
  const href = (value: string) => {
    const query = new URLSearchParams();
    if (value !== "all") query.set("view", value);
    if (filters.team) query.set("team", filters.team);
    if (filters.stage) query.set("stage", filters.stage);
    return `${basePath}${query.size ? `?${query.toString()}` : ""}`;
  };
  return <div className="surface match-browser">
    <nav className="match-tabs" aria-label="Match view">{[["all", "All matches"], ["fixtures", "Live & upcoming"], ["results", "Results"]].map(([value, label]) => <Link key={value} href={href(value)} aria-current={view === value ? "page" : undefined}>{label}</Link>)}</nav>
    <form className="match-filters" action={basePath}>
      {view !== "all" && <input type="hidden" name="view" value={view}/>}
      <label><span className="sr-only">Team</span><select name="team" key={filters.team ?? ""} defaultValue={filters.team ?? ""}><option value="">All teams</option>{teams.map((team) => <option key={team}>{team}</option>)}</select><Icon name="down"/></label>
      <label><span className="sr-only">Stage</span><select name="stage" key={filters.stage ?? ""} defaultValue={filters.stage ?? ""}><option value="">All stages</option>{Array.from(new Set(matches.map((m) => m.stage))).map((stage) => <option key={stage}>{stage}</option>)}</select><Icon name="down"/></label>
      <button className="button button-small" type="submit">Apply</button>
    </form>
    <div className="match-count">{visible.length} {visible.length === 1 ? "match" : "matches"}<span>All times WAT</span></div>
    {visible.map((match) => <MatchRow key={match.id} match={match} teamLinks={teamLinks}/>)}
    {!visible.length && <div className="empty"><Icon name="calendar"/><p>No matches in this view.</p><Link href={basePath}>Clear filters</Link></div>}
  </div>;
}
