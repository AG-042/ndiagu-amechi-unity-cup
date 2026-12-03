"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Icon, type IconName } from "./icon";

export function SiteNav({ base }: { base: string }) {
  const pathname = usePathname();
  const links: [string, string, IconName][] = [["", "Overview", "home"], ["/matches", "Matches", "calendar"], ["/standings", "Standings", "table"], ["/players", "Players", "users"], ["/news", "News", "news"]];
  const current = (path: string) => path ? pathname.startsWith(`${base}${path}`) : pathname === "/" || pathname === base;
  return <nav className="primary-nav container" aria-label="Tournament pages">
    {links.map(([path, label, icon]) => <Link className={path === "/players" || path === "/news" ? "desktop-nav-link" : ""} key={path} href={`${base}${path}`} aria-current={current(path) ? "page" : undefined}><Icon name={icon}/><span className={path === "/standings" ? "nav-label-long" : ""}>{label}</span>{path === "/standings" && <span className="nav-label-short">Table</span>}</Link>)}
    <details className="more-menu" key={pathname}><summary><Icon name="more"/><span>More</span><Icon name="down"/></summary><div>{[["teams", "Teams", "shield"], ["players", "Players", "users"], ["news", "News", "news"], ["rules", "Competition rules", "info"]].map(([path,label,icon]) => <Link key={path} href={`${base}/${path}`} aria-current={current(`/${path}`) ? "page" : undefined}><Icon name={icon as IconName}/>{label}</Link>)}</div></details>
  </nav>;
}
