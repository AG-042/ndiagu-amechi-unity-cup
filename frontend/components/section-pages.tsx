import Link from "next/link";
import type { Cup } from "../lib/tournament";
import { getTeamRosterLinks, overviewMatches, teamRosterHref } from "../lib/tournament";
import { DemoNotice, EmptyState, KnockoutBracket, SectionHeading, StandingsTable } from "./overview";
import { MatchBrowser, type MatchFilters } from "./match-browser";
import { Leaderboard } from "./leaderboard";
import { TeamIdentity } from "./match-ui";
import { Icon } from "./icon";

export const sections = {
  matches: { title: "Match centre", description: "Fixtures, results and every kickoff. All times in West Africa Time." },
  standings: { title: "Standings & bracket", description: "Follow the group tables and the road to the final." },
  teams: { title: "The teams", description: "Choose a team to see its registered squad and fixtures." },
  players: { title: "Player leaders", description: "The recorded goals, assists and goalkeeper clean sheets." },
  news: { title: "Around the cup", description: "Tournament announcements and community updates." },
  rules: { title: "Competition rules", description: "The format, provisional standings and decisions still to be confirmed." },
};
export type Section = keyof typeof sections;

export function SectionPage({ section, data, filters }: { section: Section; data: Cup; filters: MatchFilters }) {
  const base = `/editions/${encodeURIComponent(data.slug)}`;
  const { fixtures, results } = overviewMatches(data.matches, Date.now());
  const teams = (data.teams?.map((team) => team.name) ?? [...data.standings.A, ...data.standings.B].map((row) => row.team)).sort();
  const info = sections[section];
  const teamLinks = getTeamRosterLinks(data);
  return <>
    <div className="page-heading"><div><p className="eyebrow">{data.name}</p><h1>{info.title}<span>.</span></h1><p className="page-description">{info.description}</p></div><Link className="text-link" href={base}>Back to overview</Link></div>
    <DemoNotice data={data}/>
    {section === "matches" && <div className="dedicated-matches"><MatchBrowser matches={[...fixtures,...results]} filters={filters} teams={teams} teamLinks={teamLinks} basePath={`${base}/matches`}/><aside className="page-aside surface"><Icon name="calendar"/><h2>Plan your next match</h2><p>Filter by team or stage to find a fixture. Unconfirmed kickoff times are labelled clearly.</p><Link className="button" href={`${base}/teams`}>Browse teams</Link><p className="section-note">Scheduled matches have no score. Full-time results use the currently published tournament data.</p></aside></div>}
    {section === "standings" && <><div className="standings-page-grid">{(["A","B"] as const).map((group) => <section className="surface" key={group}><StandingsTable group={group} rows={data.standings[group]} teamLinks={teamLinks}/><details className="full-table"><summary>View full Group {group} table<Icon name="down"/></summary><StandingsTable group={group} rows={data.standings[group]} teamLinks={teamLinks} full/></details></section>)}</div><div className="provisional-notice"><Icon name="info"/><p><strong>Group standings.</strong> Points, goal difference and goals scored determine the order. Complete ties require an organizer decision; alphabetical ordering is for display only.</p><Link href={`${base}/rules`}>Read rules</Link></div><KnockoutBracket data={data} teamLinks={teamLinks}/></>}
    {section === "players" && <div className="dedicated-matches"><section className="surface"><Leaderboard leaders={data.leaders} teamLinks={teamLinks}/></section><aside className="page-aside surface"><Icon name="users"/><h2>About these statistics</h2><p>Totals reflect explicitly recorded player statistics. Goals, assists and clean-sheet definitions remain pending organizer confirmation.</p><Link className="text-link" href={`${base}/teams`}>Browse team squads</Link><Link className="text-link" href={`${base}/rules`}>Competition rules</Link></aside></div>}
    {section === "teams" && <div className="standings-page-grid teams-page-grid">{(["A", "B"] as const).map((group) => {
      const roster = data.teams?.filter((team) => team.group === group) ??
        data.standings[group].map((row) => ({ id: null, name: row.team, sponsor: "" }));
      return <section className="team-group surface" key={group} aria-labelledby={`team-group-${group}`}>
        <header className="team-group-header">
          <h2 id={`team-group-${group}`}>Group {group}</h2>
          <span>{roster.length} {roster.length === 1 ? "team" : "teams"}</span>
        </header>
        {roster.length ? <ul className="team-page-list" role="list">{roster.map((team) => <li key={team.name}>
          <Link className="team-page-link" prefetch={false} href={teamRosterHref(teamLinks, team.name, team.id) ?? `${base}/matches?team=${encodeURIComponent(team.name)}`}
            aria-label={`View ${team.id ? "squad" : "matches"} for ${team.name}`}>
            <div className="team-page-detail">
              <TeamIdentity name={team.name}/>
              {team.sponsor && <p className="section-meta">Sponsor: {team.sponsor}</p>}
            </div>
            <span className="team-page-action" aria-hidden="true"><span>{team.id ? "View squad" : "Matches"}</span><Icon name="chevron"/></span>
          </Link>
        </li>)}</ul> : <EmptyState>No teams published yet.</EmptyState>}
      </section>;
    })}</div>}
    {section === "news" && <div className="news-page-grid">{data.news.length ? data.news.map((item) => <article className="news-card surface" key={item.id}><span className="news-category"><Icon name="news"/>Tournament update</span><h2>{item.title}</h2><p>{item.body}</p><time dateTime={item.published_at}><Icon name="calendar"/>{new Intl.DateTimeFormat("en-NG", { timeZone:"Africa/Lagos", dateStyle:"medium" }).format(new Date(item.published_at))}</time></article>) : <EmptyState>No tournament updates published yet.</EmptyState>}</div>}
    {section === "rules" && data.rules_status === "confirmed" && <article className="surface news-card rules-page"><span className="badge badge-muted">Organizer-confirmed rules</span><h2>Competition rules</h2><p>{data.rules_text}</p></article>}
    {section === "rules" && data.rules_status !== "confirmed" && <div className="rules-page"><section className="surface rules-content"><span className="badge badge-muted">Pending organizer confirmation</span><h2>Six teams. Two groups. One cup.</h2><p>The demo uses two groups of three teams and awards three points for a win, one for a draw and zero for a loss. Only completed group matches affect group standings.</p><h3>Provisional table order</h3><p>Teams are displayed by points, goal difference and goals scored. An alphabetical fallback keeps the display stable; it never determines qualification.</p><h3>Decisions still pending</h3><ul><li>Official team names, dates, venues and publishable player details.</li><li>Extra time, penalties or other knockout tie resolution.</li><li>Definitions for goals, own goals, assists and goalkeeper clean sheets.</li></ul><p>Qualification follows points, goal difference and goals scored. Semifinals use A1 vs B2 and B1 vs A2. Once every group result is approved, participants advance automatically unless a complete tie needs an organizer decision. Dates scheduled in advance are preserved.</p><Link className="button" href={`${base}/standings`}><Icon name="table"/>View provisional standings</Link></section></div>}
  </>;
}
