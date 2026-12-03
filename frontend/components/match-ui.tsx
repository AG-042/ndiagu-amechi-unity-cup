import type { Match } from "../lib/tournament";
import { kickoffLabel } from "../lib/tournament";
import { Icon } from "./icon";

export function TeamIdentity({ name, large = false }: { name: string; large?: boolean }) {
  return <span className={`team-identity${large ? " team-large" : ""}`}>
    <span className="team-crest" aria-hidden="true"><span>{name.split(" ").slice(0, 2).map((word) => word[0]).join("")}</span></span>
    <span className="team-name">{name}</span>
  </span>;
}
export function MatchRow({ match }: { match: Match }) {
  return <article className="match-row">
    <div className="match-row-meta"><span>{match.stage}</span><span className={match.score ? "status-finished" : ""}>{match.score ? "Full time" : match.status === "postponed" ? "Postponed" : match.status === "cancelled" ? "Cancelled" : "Scheduled"}</span></div>
    <div className="match-row-teams"><TeamIdentity name={match.home}/><span className="row-score">{match.score ? <>{match.score[0]} <span>–</span> {match.score[1]}</> : <span className="versus">vs</span>}</span><TeamIdentity name={match.away}/></div>
    {match.shootout_score && <p className="section-note">Penalties: {match.shootout_score.join(" – ")}</p>}<div className="match-row-bottom"><span><Icon name="clock"/>{kickoffLabel(match.kickoff)}</span>{match.venue && <span className="row-venue"><Icon name="pin"/>{match.venue}</span>}</div>
  </article>;
}
export function FeaturedMatch({ match }: { match: Match }) {
  return <article className="featured-match">
    <div className="featured-meta"><span className="featured-label"><Icon name={match.score ? "check" : "calendar"}/>{match.score ? "Latest result" : "Next match"}</span><span>{match.stage}</span></div>
    <div className="featured-teams"><TeamIdentity name={match.home} large/><div className="featured-center">{match.score ? <><strong>{match.score.join(" : ")}</strong><span>Full time</span></> : <><span className="versus">VS</span><span>Scheduled</span></>}</div><TeamIdentity name={match.away} large/></div>
    <div className="featured-footer"><span><Icon name="calendar"/>{kickoffLabel(match.kickoff)}</span><span><Icon name="pin"/>{match.venue || "Venue to be confirmed"}</span></div>
  </article>;
}
