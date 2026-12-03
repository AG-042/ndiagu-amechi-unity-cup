"use client";
import { createContext, useContext, useState, type ReactNode } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { controlRequest, type Organizer } from "../../lib/control-client";
import { Icon, type IconName } from "../icon";
const OrganizerContext = createContext<Organizer | null>(null);
export function useOrganizer() { const user = useContext(OrganizerContext); if (!user) throw new Error("Organizer session missing"); return user; }
const links: [string,string,IconName][] = [["","Dashboard","home"],["matches","Fixtures","calendar"],["results","Results","ball"],["teams","Teams","shield"],["players","Players","users"],["news","News","news"],["settings","Edition & rules","trophy"]];
export function ControlFrame({ user, children }: { user: Organizer; children: ReactNode }) {
  const path = usePathname();
  const [error,setError] = useState("");
  async function signout() {
    try { await controlRequest("logout/","POST",{}); window.location.replace("/control/login"); }
    catch { setError("Couldn’t sign out. Please try again."); }
  }
  return <OrganizerContext.Provider value={user}><div className="control-app"><aside className="control-sidebar"><Link className="control-logo" href="/control"><span className="brand-symbol"><Icon name="trophy"/></span><span><strong>NACU</strong><small>Organizer control</small></span></Link><nav aria-label="Organizer pages">{links.map(([part,label,icon]) => <Link key={part} href={`/control${part ? `/${part}` : ""}`} aria-current={path === `/control${part ? `/${part}` : ""}` ? "page" : undefined}><Icon name={icon}/>{label}</Link>)}</nav><Link className="control-public-link" href="/">View public website<Icon name="chevron"/></Link></aside><div className="control-body"><header className="control-topbar"><span>Organizer workspace</span><div><span><Icon name="users"/>{user.username}</span><button className="button" onClick={signout}>Sign out</button></div></header>{error && <p className="control-alert" role="alert">{error}</p>}<main id="main" className="control-main">{children}</main></div></div></OrganizerContext.Provider>;
}
