import type { LiveContributions } from "./live-contributions";
export type Match = LiveContributions & { id: number; stage: string; kickoff: string | null; home: string; away: string; venue: string; score: [number, number] | null; is_live?: boolean; live_score?: [number, number] | null; status?: string; home_id?: number | null; away_id?: number | null; shootout_score?: [number,number] | null; statistics?: {player:number;name:string;team_id:number;goals:number;assists:number;clean_sheet:boolean}[] };
export type Row = { id?: number; team: string; played: number; won: number; drawn: number; lost: number; gd: number; points: number };
export type Metric = "goals" | "assists" | "clean_sheets";
export type Leader = { id: number; name: string; team: string; total: number };
export type RosterPlayer = { id: number; name: string; is_keeper: boolean };
export type Team = { id: number; name: string; sponsor: string; group: string };
export type Cup = {
  name: string; slug: string; matches: Match[];
  data_revision?: number; venue?: string; rules_text?: string; rules_status?: string; qualification_rules_confirmed?: boolean; qualification_status?: string;
  teams?: Team[];
  standings: Record<"A" | "B", Row[]>; leaders: Record<Metric, Leader[]>;
  news: { id: number; title: string; body: string; published_at: string }[];
};
export const cupName = "Ndiagu Amechi Unity Cup";
const datetime = new Intl.DateTimeFormat("en-NG", { timeZone: "Africa/Lagos", month: "short", day: "numeric", hour: "numeric", minute: "2-digit", hour12: true });
export function kickoffLabel(kickoff: string | null) {
  return kickoff ? `${datetime.format(new Date(kickoff))} WAT` : "Kickoff to be confirmed";
}
const dayMs = 86_400_000;
const watOffsetMs = 3_600_000;
// Africa/Lagos is UTC+01:00 year-round for the tournament's dates.
export function watDayStart(now: number) {
  return Math.floor((now + watOffsetMs) / dayMs) * dayMs - watOffsetMs;
}
export function nextWatMidnight(now: number) {
  return watDayStart(now) + dayMs;
}
function onWatMatchday(match: Match, now: number) {
  if (!match.kickoff) return false;
  const kickoff = Date.parse(match.kickoff);
  return kickoff >= watDayStart(now) && kickoff < nextWatMidnight(now);
}
export function publicLiveScore(match: Match): [number, number] | null {
  if (match.score !== null || match.is_live !== true || match.status === "cancelled" || match.status === "postponed" || match.status === "finished") return null;
  const score = match.live_score;
  return Array.isArray(score) && score.length === 2 && score.every((n) => Number.isSafeInteger(n) && n >= 0) ? score : null;
}
export function overviewMatches(matches: Match[], now: number) {
  const fixtures = matches.filter((m) => m.score === null).sort((a, b) => (a.kickoff ? Date.parse(a.kickoff) : Infinity) - (b.kickoff ? Date.parse(b.kickoff) : Infinity) || a.id - b.id);
  const results = matches.filter((m) => m.score !== null).sort((a, b) => (b.kickoff ? Date.parse(b.kickoff) : -Infinity) - (a.kickoff ? Date.parse(a.kickoff) : -Infinity) || b.id - a.id);
  const scheduled = fixtures.filter((m) => !m.status || m.status === "scheduled");
  const live = fixtures.find((m) => m.stage === "Final" && publicLiveScore(m) !== null) ?? fixtures.find((m) => publicLiveScore(m) !== null);
  const next = scheduled.find((m) => m.kickoff && Date.parse(m.kickoff) >= now);
  // A kickoff alone never means play has started. Only a published score is official.
  const todayOfficial = results.find((m) => m.status !== "cancelled" && m.status !== "postponed" && onWatMatchday(m, now));
  const todayPending = scheduled.find((m) => onWatMatchday(m, now));
  // On a double-header, a completed early fixture shouldn't hide the later match.
  const laterToday = todayOfficial && todayPending && Date.parse(todayPending.kickoff!) > Date.parse(todayOfficial.kickoff!) ? todayPending : null;
  // Once the finalists are known, spotlight the grand final until kickoff. The
  // third-place playoff only interrupts it when actually live. Keep the last
  // semifinal result on its own matchday before rolling over at WAT midnight.
  const semifinals = matches.filter((m) => m.stage === "Semifinal");
  const finalistsKnown = semifinals.length === 2 && semifinals.every((m) => knockoutWinnerIndex(m) !== null);
  const priorityFinal = finalistsKnown && (!todayOfficial || todayOfficial.stage === "Third place")
    ? scheduled.find((m) => m.stage === "Final" && m.kickoff && Date.parse(m.kickoff) >= watDayStart(now))
    : null;
  return { fixtures, results, featured: live ?? priorityFinal ?? laterToday ?? todayOfficial ?? todayPending ?? next ?? results[0] ?? scheduled.find((m) => !m.kickoff) ?? null };
}

export type TeamRosterLinks = { byId: Record<number, string>; byName: Record<string, string> };
export function getTeamRosterLinks(data: Pick<Cup, "slug" | "teams">): TeamRosterLinks {
  const pairs = (data.teams ?? []).map(({ id, name }) =>
    ({ id, name, href: `/editions/${encodeURIComponent(data.slug)}/teams/${id}` }));
  return {
    byId: Object.fromEntries(pairs.map(({ id, href }) => [id, href])),
    byName: Object.fromEntries(pairs.map(({ name, href }) => [name, href])),
  };
}
export function teamRosterHref(links: TeamRosterLinks, name: string, id?: number | null) {
  if (id === null) return undefined;
  if (id !== undefined) return links.byId[id];
  return Object.hasOwn(links.byName, name) ? links.byName[name] : undefined;
}

/** The overview switches only once all six group results are official. */
export function groupStageComplete(matches: Match[]) {
  const groups = matches.filter((match) => match.stage === "Group stage" && match.status !== "cancelled");
  return groups.length === 6 && groups.every((match) => match.score !== null && (!match.status || match.status === "finished"));
}

/** An in-progress lead never determines a knockout winner. */
export function knockoutWinnerIndex(match: Match): 0 | 1 | null {
  if (match.score === null || (match.status && match.status !== "finished")) return null;
  const [home, away] = match.score;
  if (home !== away) return home > away ? 0 : 1;
  const penalties = match.shootout_score;
  return penalties && penalties[0] !== penalties[1] ? (penalties[0] > penalties[1] ? 0 : 1) : null;
}
