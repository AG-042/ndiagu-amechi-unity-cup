import { notFound } from "next/navigation";
import { ControlWorkspace } from "../../../../components/control/workspace";

export default async function ControlPage({ params, searchParams }: { params: Promise<{ section: string }>; searchParams: Promise<{ view?: string | string[] }> }) {
  const { section } = await params;
  if (!["matches", "results", "teams", "players", "news", "settings", "tools"].includes(section)) notFound();
  const { view } = await searchParams;
  const initialView = section === "results" && typeof view === "string" ? view : undefined;
  return <ControlWorkspace key={section + ":" + (initialView ?? "")} section={section} initialView={initialView}/>;
}
