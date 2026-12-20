export type MatchSide = "home" | "away";
export type LiveScorer = { side: MatchSide; name: string; goals: number };
export type LiveAssist = { side: MatchSide; name: string; assists: number };
export type LiveContributions = { live_scorers?: LiveScorer[]; live_assists?: LiveAssist[] };

export const contributionSides = ["home", "away"] as const;
export type ContributionText = Record<MatchSide, string>;
type Entry = { side: MatchSide; name: string; count: number };
export function parseContributions(input: ContributionText, score: [number, number], label: "Goals" | "Assists"): { entries: Entry[]; error: string | null } {
  const entries: Entry[] = [];
  for (const [i, side] of contributionSides.entries()) {
    const names = new Set<string>();
    let total = 0;
    for (const line of input[side].split("\n")) {
      if (!line.trim()) continue;
      const parts = line.split("×");
      const name = parts[0].trim().replace(/\s+/g, " ");
      const count = parts.length === 1 ? 1 : /^\s*[0-9]+\s*$/.test(parts[1]) ? Number(parts[1]) : NaN;
      if (parts.length > 2 || !name || [...name].length > 100 || !Number.isSafeInteger(count) || count < 1) {
        return { entries: [], error: `${label} (${side}): use one player per line, and add ×2 for multiple contributions.` };
      }
      const key = name.toLowerCase();
      if (names.has(key)) return { entries: [], error: `${label} (${side}): list each player once. Use ×2 to combine entries.` };
      names.add(key);
      total += count;
      if (total > score[i]) return { entries: [], error: `${label} (${side}) cannot exceed that team’s live score.` };
      entries.push({ side, name, count });
    }
  }
  return { entries, error: null };
}

export function contributionText(rows: Entry[]): ContributionText {
  return Object.fromEntries(contributionSides.map((side) => [side, rows.filter((row) => row.side === side)
    .map((row) => row.count === 1 ? row.name : `${row.name} ×${row.count}`).join("\n")])) as ContributionText;
}
