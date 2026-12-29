import Link from "next/link";
import type { Match, TeamRosterLinks } from "../lib/tournament";
import { kickoffLabel, publicLiveScore, teamRosterHref } from "../lib/tournament";
import { getTeamCrest } from "../lib/team-crests";
import { Icon } from "./icon";
import { MatchContributors } from "./match-contributors";

export function TeamIdentity({ name, large = false, href }: { name: string; large?: boolean; href?: string }) {
  const { initials, ink, accent } = getTeamCrest(name);
  const className = `team-identity${large ? " team-large" : ""}`;
  const content = <>
    <svg className="team-crest" viewBox="0 0 36 40" aria-hidden="true" focusable="false">
      <path d="M3 3H33V22Q33 30 18 37Q3 30 3 22Z" fill={ink}/>
      <path d="M6 6H30V22Q30 28 18 33.6Q6 28 6 22Z" fill="none" stroke={accent} strokeOpacity=".75" strokeWidth="1.15"/>
      <path d="M15 10.5H21" stroke={accent} strokeWidth="1.3" strokeLinecap="round"/>
      <text x="18" y="24" fill="#fff" fontSize="12.5" fontWeight="800" textAnchor="middle">{initials}</text>
    </svg>
    <span className="team-name">{name}</span>
  </>;
  return href ? <Link className={`${className} team-roster-link`} href={href} prefetch={false} aria-label={`View squad for ${name}`}>{content}</Link> : <span className={className}>{content}</span>;
}
export function MatchRow({ match, teamLinks }: { match: Match; teamLinks: TeamRosterLinks }) {
  const liveScore = publicLiveScore(match);
  const displayedScore = match.score ?? liveScore;
  return <article className="match-row">
    <div className="match-row-meta"><span>{match.stage}</span><span className={match.score ? "status-finished" : liveScore ? "status-live" : ""}>{match.score ? "Full time" : liveScore ? "Live · provisional" : match.status === "postponed" ? "Postponed" : match.status === "cancelled" ? "Cancelled" : "Scheduled"}</span></div>
    <div className="match-row-teams"><TeamIdentity name={match.home} href={teamRosterHref(teamLinks, match.home, match.home_id)}/><span className={`row-score${match.score ? " score-confirmed" : ""}`} key={match.score?.join(":") ?? "scheduled"}>{displayedScore ? <>{displayedScore[0]} <span>–</span> {displayedScore[1]}</> : <span className="versus">vs</span>}</span><TeamIdentity name={match.away} href={teamRosterHref(teamLinks, match.away, match.away_id)}/></div>
    <MatchContributors match={match}/>
    {match.shootout_score && <p className="section-note">Penalties: {match.shootout_score.join(" – ")}</p>}<div className="match-row-bottom"><span><Icon name="clock"/>{kickoffLabel(match.kickoff)}</span>{match.venue && <span className="row-venue"><Icon name="pin"/>{match.venue}</span>}</div>
  </article>;
}
export function FeaturedMatch({ match, teamLinks }: { match: Match; teamLinks: TeamRosterLinks }) {
  const liveScore = publicLiveScore(match);
  return <article className="featured-match">
    <div className="featured-meta"><span className={`featured-label${liveScore ? " status-live" : ""}`}><Icon name={match.score ? "check" : liveScore ? "clock" : "calendar"}/>{match.score ? "Latest result" : liveScore ? "Live now" : "Next match"}</span><span>{match.stage}</span></div>
    <div className="featured-teams"><TeamIdentity name={match.home} href={teamRosterHref(teamLinks, match.home, match.home_id)} large/><div className="featured-center">{match.score ? <><strong className="score-confirmed" key={match.score.join(":")}>{match.score.join(" : ")}</strong><span>Full time</span>{match.shootout_score && <span className="featured-penalties">Penalties: {match.shootout_score.join(" – ")}</span>}</> : liveScore ? <><strong>{liveScore.join(" : ")}</strong><span>In progress</span></> : <><span className="versus">VS</span><span>Scheduled</span></>}</div><TeamIdentity name={match.away} href={teamRosterHref(teamLinks, match.away, match.away_id)} large/></div>
    <MatchContributors match={match}/>
    <div className="featured-footer"><span><Icon name="calendar"/>{kickoffLabel(match.kickoff)}</span><span><Icon name="pin"/>{match.venue || "Venue to be confirmed"}</span></div>
  </article>;
}
