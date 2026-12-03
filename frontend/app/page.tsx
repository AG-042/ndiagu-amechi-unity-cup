import { getTournament } from "../lib/api";
import type { Cup } from "../lib/tournament";
import { DataUnavailable, Overview } from "../components/overview";
import { PageShell } from "../components/page-shell";

export const dynamic = "force-dynamic";
export default async function Home() {
  let data: Cup | null = null;
  try { data = await getTournament(); } catch { /* Keep the public error state retryable. */ }
  return <PageShell data={data}>{data ? <Overview data={data} now={Date.now()}/> : <><div className="page-heading"><h1>Ndiagu Amechi Unity Cup</h1></div><DataUnavailable/></>}</PageShell>;
}
