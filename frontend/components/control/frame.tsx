"use client";

import { createContext, useContext, useState, type ReactNode } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { controlRequest, type Organizer } from "../../lib/control-client";
import { Icon, type IconName } from "../icon";

const OrganizerContext = createContext<Organizer | null>(null);
const EditionContext = createContext<{ edition: number; setEdition: (id: number) => void } | null>(null);

export function useOrganizer() {
  const user = useContext(OrganizerContext);
  if (!user) throw new Error("Organizer session missing");
  return user;
}

export function useControlEdition() {
  const selection = useContext(EditionContext);
  if (!selection) throw new Error("Organizer edition missing");
  return selection;
}

type NavItem = [path: string, label: string, icon: IconName];
const primary: NavItem[] = [["","Home","home"],["matches","Fixtures","calendar"],["results","Results","ball"],["tools","Tools","more"]];
const secondary: NavItem[] = [["teams","Teams","shield"],["players","Players","users"],["news","News","news"],["settings","Edition & rules","trophy"]];

function NavLinks({ items }: { items: NavItem[] }) {
  const path = usePathname();
  return items.map(([part, label, icon]) => {
    const href = part ? "/control/" + part : "/control";
    return <Link key={part} href={href} aria-current={path === href ? "page" : undefined}><Icon name={icon}/><span>{label}</span></Link>;
  });
}

export function ControlFrame({ user, children }: { user: Organizer; children: ReactNode }) {
  const [edition, setEdition] = useState(0);
  const [error, setError] = useState("");
  const [signingOut, setSigningOut] = useState(false);

  async function signout() {
    setSigningOut(true);
    setError("");
    try {
      await controlRequest("logout/", "POST", {});
      window.location.replace("/control/login");
    } catch {
      setError("Couldn’t sign out. Please try again.");
      setSigningOut(false);
    }
  }

  return <OrganizerContext.Provider value={user}><EditionContext.Provider value={{ edition, setEdition }}>
    <div className="control-app">
      <aside className="control-sidebar">
        <Link className="control-logo" href="/control"><span className="brand-symbol"><Icon name="trophy"/></span><span><strong>NAUC</strong><small>Organizer workspace</small></span></Link>
        <nav aria-label="Organizer pages"><NavLinks items={[...primary, ...secondary]}/></nav>
        <Link className="control-public-link" href="/">View public website<Icon name="chevron"/></Link>
      </aside>
      <div className="control-body">
        <header className="control-topbar">
          <Link className="control-mobile-brand" href="/control"><Icon name="trophy"/><strong>NAUC</strong></Link>
          <span className="control-topbar-label">Organizer workspace</span>
          <div><span className="control-user"><Icon name="users"/><span title={user.username}>{user.username}</span></span><button className="button" type="button" onClick={signout} disabled={signingOut}>{signingOut ? "Signing out…" : "Sign out"}</button></div>
        </header>
        {error && <p className="control-alert" role="alert">{error}</p>}
        <main id="main" className="control-main">{children}</main>
      </div>
      <nav className="control-mobile-nav" aria-label="Organizer pages"><NavLinks items={primary}/></nav>
    </div>
  </EditionContext.Provider></OrganizerContext.Provider>;
}
