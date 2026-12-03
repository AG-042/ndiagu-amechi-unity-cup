import type { ReactNode } from "react";
import { requireOrganizer } from "../../../lib/control-session";
import { ControlFrame } from "../../../components/control/frame";
export const dynamic = "force-dynamic";
export default async function ProtectedLayout({children}: {children:ReactNode}) {
  const user = await requireOrganizer();
  if (!user) return <main className="control-login"><div className="surface control-login-card"><h1>Connection unavailable</h1><p>The organizer service is unavailable. Please try again.</p><a className="button" href="/control">Try again</a></div></main>;
  return <ControlFrame user={user}>{children}</ControlFrame>;
}
