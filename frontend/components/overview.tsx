import type { ReactNode } from "react";
import type { Cup, Match, Row, TeamRosterLinks } from "../lib/tournament";
import { cupName, getTeamRosterLinks, groupStageComplete, kickoffLabel, knockoutWinnerIndex, overviewMatches, publicLiveScore, teamRosterHref } from "../lib/tournament";
import { RefreshControl } from "./refresh-control";
import { Icon, type IconName } from "./icon";
import { FeaturedMatch, MatchRow, TeamIdentity } from "./match-ui";
import Link from "next/link";
import { SiteNav } from "./site-nav";
import { MatchdayRollover } from "./matchday-rollover";
import { DeveloperCredit } from "./developer-credit";

export function SiteHeader({ data, slug }: { data: Cup | null; slug?: string }) {
  const base = `/editions/${encodeURIComponent(data?.slug ?? slug ?? "current")}`;
  return <header className="site-header">
    <a className="skip-link" href="#main">Skip to content</a>
    <div className="header-inner">
      <a className="brand" href="/" aria-label={`${cupName} home`}><span className="brand-symbol"><Icon name="trophy"/></span><span><strong>NAUC<span className="brand-divider">/</span>Unity Cup</strong><span className="brand-caption">Ndiagu Amechi</span></span></a>
      <div className="header-meta"><span className="edition-tag">{data?.slug === "demo" ? "Demo edition" : data?.name ?? "Tournament"}</span><span className="header-time"><Icon name="clock"/>West Africa Time</span></div>
    </div>
    <div className="nav-shell"><SiteNav base={base}/></div>
  </header>;
}
export function EmptyState({ children }: { children: ReactNode }) {
  return <div className="empty"><Icon name="info"/><p>{children}</p></div>;
}
export function DataUnavailable({ edition }: { edition?: string }) {
  return <section className="unavailable surface" role="alert"><Icon name="info"/><div><h2>Tournament data is unavailable</h2><p>We couldn’t load the latest matches. Please try again.</p><RefreshControl edition={edition} retry/></div></section>;
}
export function SectionHeading({ title, icon, children }: { title: string; icon: IconName; children?: ReactNode }) {
  return <div className="section-heading"><h2><Icon name={icon}/>{title}</h2>{children}</div>;
}
export function StandingsTable({ group, rows, teamLinks, full = false }: { group: string; rows: Row[]; teamLinks: TeamRosterLinks; full?: boolean }) {
  return <div className="table-wrap"><table>
    <caption>Group {group}{full && " · full table"}<span>{rows.length} teams</span></caption>
    <thead><tr><th scope="col">Club</th><th scope="col"><abbr title="Played">P</abbr></th>{full && <><th scope="col"><abbr title="Won">W</abbr></th><th scope="col"><abbr title="Drawn">D</abbr></th><th scope="col"><abbr title="Lost">L</abbr></th></>}<th scope="col"><abbr title="Goal difference">GD</abbr></th><th scope="col"><abbr title="Points">Pts</abbr></th></tr></thead>
    <tbody>{rows.map((row) => <tr key={row.team}><th scope="row"><TeamIdentity name={row.team} href={teamRosterHref(teamLinks, row.team, row.id)}/></th><td>{row.played}</td>{full && <><td>{row.won}</td><td>{row.drawn}</td><td>{row.lost}</td></>}<td>{row.gd > 0 ? `+${row.gd}` : row.gd}</td><td><strong className="points">{row.points}</strong></td></tr>)}</tbody>
  </table>{!rows.length && <EmptyState>No teams published yet.</EmptyState>}</div>;
}
function BracketMatch({ match, label, teamLinks }: { match?: Match; label: string; teamLinks: TeamRosterLinks }) {
  const score = match ? match.score ?? publicLiveScore(match) : null;
  const winner = match ? knockoutWinnerIndex(match) : null;
  const live = match ? publicLiveScore(match) !== null : false;
  const status = match?.score ? "Full time" : live ? "Live" : match?.status === "cancelled" ? "Cancelled" : match?.status === "postponed" ? "Postponed" : match?.home_id && match?.away_id ? "Scheduled" : "Awaiting teams";
  const teams = match ? [{ name: match.home, id: match.home_id }, { name: match.away, id: match.away_id }] : [
    { name: "To be confirmed", id: null }, { name: "To be confirmed", id: null },
  ];
  return <article className="road-match" data-live={live || undefined} aria-label={label}>
    <div className="road-match-head"><h3>{label}</h3><span className={live ? "status-live" : ""}>{status}</span></div>
    <div className="road-match-teams">{teams.map(({ name, id }, index) => <div key={index} className="road-team" data-winner={index === winner || undefined}>
      {id === null ? <span className="road-placeholder"><Icon name="shield"/><span>{name}</span></span> : <TeamIdentity name={name} href={teamRosterHref(teamLinks, name, id)}/>}
      <span className="road-score">{score?.[index] ?? "–"}{index === winner && <span className="road-winner-mark"><Icon name="check"/><span className="road-sr-only">Winner</span></span>}</span>
    </div>)}</div>
    {match?.shootout_score && <p className="road-penalties">Penalties: {match.shootout_score.join(" – ")}</p>}
    <p className="road-match-date"><Icon name="clock"/>{kickoffLabel(match?.kickoff ?? null)}</p>
  </article>;
}

export function KnockoutBracket({ data, teamLinks, showGroupLink = false }: { data: Cup; teamLinks: TeamRosterLinks; showGroupLink?: boolean }) {
  const semifinals = data.matches.filter((m) => m.stage === "Semifinal").sort((a, b) => (a.kickoff ?? "").localeCompare(b.kickoff ?? "") || a.id - b.id);
  const final = data.matches.find((m) => m.stage === "Final");
  const third = data.matches.find((m) => m.stage === "Third place");
  const winner = final ? knockoutWinnerIndex(final) : null;
  const champion = winner !== null && final ? (winner === 0 ? { name: final.home, id: final.home_id } : { name: final.away, id: final.away_id }) : null;
  const base = `/editions/${encodeURIComponent(data.slug)}`;
  return <section className="section-block programme-road" id="bracket">
    <SectionHeading title="Road to the final" icon="trophy">{showGroupLink ? <Link className="text-link" href={base + "/standings"}>Group stage table <Icon name="chevron"/></Link> : <span className="badge badge-muted">Knockout stage</span>}</SectionHeading>
    {data.qualification_status === "unresolved_tie" && <p className="section-note"><Icon name="info"/>The group stage is complete. An organizer must resolve a complete tie before qualification.</p>}
    {data.qualification_status === "manual_bracket_conflict" && <p className="section-note"><Icon name="info"/>The bracket needs organizer review after a result or fixture change.</p>}
    {data.qualification_status?.endsWith("tie_pending") && <p className="section-note"><Icon name="info"/>A knockout tie needs an organizer decision before progression.</p>}
    <div className="surface road-tree">
      <div className="road-topline"><span><Icon name="ball"/> Semifinals</span><span>Four teams · One cup</span></div>
      <div className="road-semis">
        <BracketMatch match={semifinals[0]} label="Semifinal 1" teamLinks={teamLinks}/>
        <BracketMatch match={semifinals[1]} label="Semifinal 2" teamLinks={teamLinks}/>
      </div>
      <div className="road-join" aria-hidden="true"/>
      <div className="road-final">
        <div className="road-final-label"><Icon name="trophy"/> Grand final</div>
        <BracketMatch match={final} label="Final" teamLinks={teamLinks}/>
      </div>
      {third && <div className="road-third"><BracketMatch match={third} label="Third-place playoff" teamLinks={teamLinks}/></div>}
      {champion && <div className="road-champion"><Icon name="trophy"/><div><span>Unity Cup champion</span><TeamIdentity name={champion.name} href={teamRosterHref(teamLinks, champion.name, champion.id)}/></div></div>}
    </div>
    <p className="section-note"><Icon name="info"/>{data.qualification_rules_confirmed ? "The bracket updates automatically when results are published. Live scores do not decide who advances." : "Pairings and qualification rules await organizer confirmation."}</p>
  </section>;
}
export function DemoNotice({ data }: { data: Cup }) {
  return data.slug === "demo" ? <div className="demo-notice"><Icon name="info"/><p><strong>You’re viewing the demo edition.</strong> All teams, players and scores are fictional.</p></div> : null;
}
export function DataFooter({ data, now }: { data: Cup; now: number }) {
  return <div className="data-footer"><p><Icon name="clock"/>Snapshot loaded <time dateTime={new Date(now).toISOString()}>{kickoffLabel(new Date(now).toISOString())}</time></p><RefreshControl edition={data.slug}/></div>;
}
export function Overview({ data, now }: { data: Cup; now: number }) {
  const { fixtures, results, featured } = overviewMatches(data.matches, now);
  const teamLinks = getTeamRosterLinks(data);
  const upcoming = fixtures.filter((m) => publicLiveScore(m) === null);
  const base = `/editions/${encodeURIComponent(data.slug)}`;
  return <>
    <MatchdayRollover renderedAt={now}/>
    <div className="programme-overview">
      <DemoNotice data={data}/>
      <section className="programme-cover" aria-labelledby="programme-title">
        <div className="programme-intro">
          <p className="programme-kicker"><Icon name="trophy"/> Matchday programme</p>
          <h1 id="programme-title">Ndiagu Amechi <span>Unity Cup</span></h1>
          <p className="programme-description">The next kickoff. The latest result. Your team’s place.</p>
          <Link className="button programme-primary" href={base + "/matches"}><Icon name="calendar"/> Match schedule <Icon name="chevron"/></Link>
        </div>
        {featured ? <FeaturedMatch match={featured} teamLinks={teamLinks}/> : <section className="featured-match programme-empty">
          <span className="featured-label"><Icon name="calendar"/> Match schedule</span>
          <h2>Fixtures are on their way.</h2><p>No upcoming match or result has been published.</p>
        </section>}
      </section>

      <div className="programme-match-columns">
        <section className="section-block programme-latest"><SectionHeading title="Latest results" icon="ball"><Link className="text-link" href={base + "/matches?view=results"}>View all results</Link></SectionHeading>
          <div className="surface">{results.slice(0, 2).map((m) => <MatchRow key={m.id} match={m} teamLinks={teamLinks}/>)}{!results.length && <EmptyState>Results will appear after matches are played.</EmptyState>}</div>
        </section>
        <section className="section-block programme-upcoming"><SectionHeading title="Coming up" icon="calendar"><Link className="text-link" href={base + "/matches?view=fixtures"}>All fixtures</Link></SectionHeading>
          <div className="surface">{upcoming.slice(0, 4).map((m) => <MatchRow key={m.id} match={m} teamLinks={teamLinks}/>)}{!upcoming.length && <EmptyState>No other fixtures published yet.</EmptyState>}</div>
        </section>
      </div>

      <DeveloperCredit slug={data.slug}/>

      {groupStageComplete(data.matches) ? <KnockoutBracket data={data} teamLinks={teamLinks} showGroupLink/> : <section className="section-block programme-standings"><SectionHeading title="Group standings" icon="table"><Link className="text-link" href={base + "/standings"}>Full standings</Link></SectionHeading>
        <div className="standings-stack">{(["A", "B"] as const).map((group) => <div className="surface" key={group}><StandingsTable group={group} rows={data.standings[group]} teamLinks={teamLinks}/></div>)}</div>
        <p className="section-note"><Icon name="info"/>Table updates from approved results. Complete ties never qualify alphabetically.</p>
      </section>}

      <div className="explore-grid programme-explore">{[
        ["teams", "The teams", "Meet the clubs in each group.", "shield"],
        ["players", "Player leaders", "Goals, assists and goalkeeper clean sheets.", "users"],
        ["news", "Around the cup", "The latest tournament updates.", "news"],
      ].map(([path, title, description, icon]) => <Link className="explore-card surface" data-section={path} href={base + "/" + path} key={path}>
        <span className="programme-explore-icon"><Icon name={icon as IconName}/></span><h2>{title}</h2><p>{description}</p><span>Explore <Icon name="chevron"/></span>
      </Link>)}</div>
    </div>
    <p className="section-note"><Icon name="info"/><Link href={`${base}/rules`}>Competition rules and organizer decisions</Link> · {data.rules_status === "confirmed" ? "Rules confirmed" : "Some decisions pending"}</p>
    <DataFooter data={data} now={now}/>
  </>;
}
