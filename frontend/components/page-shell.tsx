import type { ReactNode } from "react";
import type { Cup } from "../lib/tournament";
import { SiteHeader } from "./overview";
import { Icon } from "./icon";
import Link from "next/link";

export function PageShell({ data, slug, children }: { data: Cup | null; slug?: string; children: ReactNode }) {
  return <><SiteHeader data={data} slug={slug}/><main id="main" className="container">{children}</main><footer className="site-footer"><div className="container footer-inner"><Link className="footer-brand" href="/"><Icon name="trophy"/><strong>NACU Unity Cup</strong></Link><p>Community. Football. Unity.</p><span>{data?.slug === "demo" ? "Demo edition · Fictional data" : "Ndiagu Amechi Unity Cup"}</span></div></footer></>;
}
