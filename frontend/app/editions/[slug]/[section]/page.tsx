import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getPublicEdition } from "../../../../lib/api";
import { DataFooter, DataUnavailable } from "../../../../components/overview";
import { PageShell } from "../../../../components/page-shell";
import { SectionPage, sections, type Section } from "../../../../components/section-pages";
export const dynamic = "force-dynamic";
type Params = Promise<{ slug: string; section: string }>;
type Search = Promise<Record<string, string | string[] | undefined>>;
function isSection(value: string): value is Section { return Object.hasOwn(sections, value); }
export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const { section } = await params;
  return { title: `${isSection(section) ? sections[section].title : "Page not found"} | NAUC Unity Cup` };
}
export default async function TournamentSection({ params, searchParams }: { params: Params; searchParams: Search }) {
  const { slug, section } = await params;
  if (!isSection(section)) notFound();
  const query = await searchParams;
  const value = (key: string) => Array.isArray(query[key]) ? query[key][0] : query[key];
  const data = await getPublicEdition(slug);
  return <PageShell data={data} slug={slug}>{data ? <><SectionPage section={section} data={data} filters={{ view: value("view"), team: value("team"), stage: value("stage") }}/><DataFooter data={data} now={Date.now()}/></> : <><div className="page-heading"><h1>{sections[section].title}</h1></div><DataUnavailable edition={slug === "current" ? undefined : slug}/></>}</PageShell>;
}
