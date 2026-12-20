import { contributionSides, type MatchSide } from "../lib/live-contributions";
import { publicLiveScore, type Match } from "../lib/tournament";

function contributorSummary(match: Match, side: MatchSide) {
  if (match.score !== null) {
    const teamId = side === "home" ? match.home_id : match.away_id;
    const stats = teamId == null ? [] : (match.statistics ?? []).filter((row) => row.team_id === teamId);
    return {
      scorers: stats.filter((row) => row.goals > 0).map((row) => ({ name: row.name, count: row.goals })),
      assists: stats.filter((row) => row.assists > 0).map((row) => ({ name: row.name, count: row.assists })),
    };
  }
  if (!publicLiveScore(match)) return { scorers: [], assists: [] };
  return {
    scorers: (match.live_scorers ?? []).filter((row) => row.side === side).map((row) => ({ name: row.name, count: row.goals })),
    assists: (match.live_assists ?? []).filter((row) => row.side === side).map((row) => ({ name: row.name, count: row.assists })),
  };
}
function names(rows: { name: string; count: number }[]) {
  return rows.map(({ name, count }) => count === 1 ? name : `${name} ×${count}`).join(", ");
}
export function MatchContributors({ match }: { match: Match }) {
  const sides = contributionSides.map((side) => ({ side, ...contributorSummary(match, side) }));
  if (!sides.some(({ scorers, assists }) => scorers.length || assists.length)) return null;
  return <div className="match-contributors" aria-label={match.score === null ? "Live player contributions" : "Official player contributions"} role="group">
    {sides.map(({ side, scorers, assists }) => <div key={side} className="match-contributors-team" aria-label={side === "home" ? match.home : match.away} role="group">
      {!!scorers.length && <p><strong>Goals:</strong> {names(scorers)}</p>}
      {!!assists.length && <p><strong>Assists:</strong> {names(assists)}</p>}
    </div>)}
  </div>;
}
