import type { Metadata } from "next";
import { getPublicEdition } from "../../../lib/api";
import { DataUnavailable, Overview } from "../../../components/overview";
import { PageShell } from "../../../components/page-shell";
export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Tournament overview | NAUC Unity Cup" };
export default async function EditionPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const data = await getPublicEdition(slug);
  return <PageShell data={data} slug={slug}>{data ? <Overview data={data} now={Date.now()}/> : <><div className="page-heading"><h1>Tournament overview</h1></div><DataUnavailable edition={slug === "current" ? undefined : slug}/></>}</PageShell>;
}
