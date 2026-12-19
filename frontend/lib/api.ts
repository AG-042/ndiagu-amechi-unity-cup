import "server-only";
import { cache } from "react";
import { notFound } from "next/navigation";
import type { Cup, RosterPlayer } from "./tournament";

class TournamentError extends Error {
  constructor(public status: number) { super("Tournament data unavailable"); }
}
export const getTournament = cache(async (edition?: string): Promise<Cup> => {
  const url = new URL("/api/tournament/", process.env.DJANGO_API_ORIGIN ?? "http://127.0.0.1:8000");
  if (edition) url.searchParams.set("edition", edition);
  const response = await fetch(url, { cache: "no-store", signal: AbortSignal.timeout(8000) });
  if (!response.ok) throw new TournamentError(response.status);
  return response.json() as Promise<Cup>;
});
export async function getPublicEdition(slug: string): Promise<Cup | null> {
  try { return await getTournament(slug === "current" ? undefined : slug); }
  catch (error) {
    if (error instanceof TournamentError && error.status === 404) notFound();
    return null;
  }
}

export const getPublicRoster = cache(async (slug: string, teamId: number): Promise<RosterPlayer[] | null> => {
  try {
    const url = new URL(`/api/v1/editions/${encodeURIComponent(slug)}/teams/${teamId}/`, process.env.DJANGO_API_ORIGIN ?? "http://127.0.0.1:8000");
    const response = await fetch(url, { cache: "no-store", signal: AbortSignal.timeout(8000) });
    if (!response.ok) return null;
    const team = await response.json() as { id?: number; roster?: RosterPlayer[] };
    return team.id === teamId && Array.isArray(team.roster) ? team.roster : null;
  } catch { return null; }
});
