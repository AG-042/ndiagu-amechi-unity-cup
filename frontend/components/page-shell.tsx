import { createHash } from "node:crypto";
import { AutoUpdates } from "./auto-updates";
import type { ReactNode } from "react";
import type { Cup, RosterPlayer } from "../lib/tournament";
import { SiteHeader } from "./overview";
import { Icon } from "./icon";
import Link from "next/link";
import { DeveloperFooterCredit } from "./developer-credit";
import "../app/public-programme.css";

export function PageShell({ data, slug, children, roster }: { data: Cup | null; slug?: string; children: ReactNode; roster?: { teamId: number; players: RosterPlayer[] | null } }) {
  // Ignore organizer-only changes to revision counters and timestamps.
  const publicKey = data && createHash("sha256").update(JSON.stringify({ data, roster }, (key, value) =>
    (key === "data_revision" || key === "updated_at") ? undefined : value
  )).digest("hex");
  return <div className="public-site"><SiteHeader data={data} slug={slug}/><main id="main" className="container">{data && publicKey && <AutoUpdates key={roster ? `${data.slug}:team:${roster.teamId}` : data.slug} edition={data.slug} revision={data.data_revision ?? 0} publicKey={publicKey}/>}{children}</main><footer className="site-footer"><div className="container footer-inner"><Link className="footer-brand" href="/"><Icon name="trophy"/><strong>NAUC Unity Cup</strong></Link><p>Community. Football. Unity.</p><span>{data?.slug === "demo" ? "Demo edition · Fictional data" : "Ndiagu Amechi Unity Cup"}</span><DeveloperFooterCredit slug={data?.slug}/></div></footer></div>;
}
