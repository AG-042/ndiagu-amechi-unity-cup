"use client";

import Link from "next/link";
import { Icon, type IconName } from "../icon";
import { useOrganizer } from "./frame";
import type { Item } from "./workspace";
import type { Revision } from "./results";

const tools: { href: string; icon: IconName; title: string; description: string }[] = [
  { href: "/control/matches", icon: "calendar", title: "Fixtures", description: "Set kickoff times, pick the teams and publish the schedule." },
  { href: "/control/results", icon: "ball", title: "Results", description: "Enter scores, add player stats and review results." },
  { href: "/control/teams", icon: "shield", title: "Teams & groups", description: "Add teams, sponsors and group assignments." },
  { href: "/control/players", icon: "users", title: "Players", description: "Manage rosters and mark the goalkeepers." },
  { href: "/control/news", icon: "news", title: "News", description: "Share announcements on the public tournament site." },
  { href: "/control/settings", icon: "trophy", title: "Edition & rules", description: "Set the venue, current edition and competition rules." },
];

export const kickoffLabel = (kickoff: unknown) => kickoff
  ? new Intl.DateTimeFormat("en-NG", { timeZone: "Africa/Lagos", dateStyle: "medium", timeStyle: "short" }).format(new Date(String(kickoff))) + " WAT"
  : "Kickoff not set";

export function OrganizerTools({ includeCore = false }: { includeCore?: boolean }) {
  return <div className="control-tool-grid">
    {(includeCore ? tools : tools.slice(2)).map(({ href, icon, title, description }) => <Link className="control-tool surface" href={href} key={href}>
      <span className="control-tool-icon"><Icon name={icon}/></span>
      <span><strong>{title}</strong><small>{description}</small></span>
      <Icon name="chevron" className="control-tool-arrow"/>
    </Link>)}
  </div>;
}

export function ControlDashboard({ edition, teams, matches, revisions }: { edition?: Item; teams: Item[]; matches: Item[]; revisions: Revision[] }) {
  const user = useOrganizer();
  const awaiting = revisions.filter((r) => r.state === "submitted" && (r.author !== user.id || user.can_publish_self));
  const working = revisions.filter((r) => r.state === "draft" && r.author === user.id);
  const scheduled = matches.filter((m) => m.status === "scheduled").sort((a,b) => String(a.kickoff || "9999").localeCompare(String(b.kickoff || "9999")));
  const next = scheduled[0];
  const published = matches.filter((m) => m.approved_revision).length;
  const sync = String(edition?.progression_status || "waiting_groups").replaceAll("_", " ");
  const canReviewNow = user.can_review && awaiting.length > 0;

  return <div className="control-dashboard">
    <section className="control-matchday" aria-labelledby="matchday-title">
      <div>
        <p className="eyebrow">Matchday desk</p>
        <h2 id="matchday-title">{canReviewNow ? "Results need your review" : user.can_submit ? "Ready to record a score?" : "Keep track of matchday"}</h2>
        <p>{canReviewNow ? awaiting.length + (awaiting.length === 1 ? " result is waiting for a decision." : " results are waiting for a decision.") : user.can_submit ? "Choose a fixture, enter the score and keep it as a draft or send it for publication." : "Check the schedule and see which results have been published."}</p>
        <div className="control-action-row">
          <Link className="button button-primary" href={canReviewNow ? "/control/results?view=submitted" : user.can_submit ? "/control/results?view=record" : "/control/results"}>
            <Icon name="ball"/>{canReviewNow ? "Review results" : user.can_submit ? "Record a result" : "View results"}
          </Link>
          {user.can_submit && working.length > 0 && <Link className="button control-hero-secondary" href="/control/results?view=draft">Open drafts</Link>}
        </div>
      </div>
      <div className="control-next-match">
        <p className="eyebrow">Next scheduled fixture</p>
        <strong>{next ? String(next.home_name || next.home_label || "Team not set") + " vs " + String(next.away_name || next.away_label || "Team not set") : "No fixture scheduled"}</strong>
        <p>{next ? kickoffLabel(next.kickoff) : "Add a fixture when the schedule is ready."}</p>
        <Link href="/control/matches">{next ? "See fixtures" : user.can_manage ? "Manage fixtures" : "See fixtures"} <Icon name="chevron"/></Link>
      </div>
    </section>

    <div className="control-metrics" aria-label="Edition at a glance">
      <Link href="/control/teams"><strong>{teams.length}</strong><span>Teams</span></Link>
      <Link href="/control/matches"><strong>{scheduled.length}</strong><span>Scheduled</span></Link>
      <Link href="/control/results?view=submitted"><strong>{revisions.filter((r) => r.state === "submitted").length}</strong><span>In review</span></Link>
      <Link href="/control/results?view=approved"><strong>{published}</strong><span>Published results</span></Link>
    </div>

    <section aria-labelledby="toolkit-title"><div className="control-section-heading"><div><h2 id="toolkit-title">Organizer toolkit</h2><p>Pick what you want to do. Each tool has its own workspace.</p></div></div><OrganizerTools includeCore/></section>

    <details className="surface control-panel control-edition-summary">
      <summary>Edition and bracket details</summary>
      <dl className="control-facts">
        <dt>Venue</dt><dd>{String(edition?.venue || "No venue set")}</dd>
        <dt>Public website</dt><dd>{edition?.published ? "Published" : "Private draft"}</dd>
        <dt>Bracket status</dt><dd>{sync}</dd>
        <dt>Competition rules</dt><dd>{edition?.rules_confirmed ? "Confirmed" : "Some rules still need confirmation"}</dd>
      </dl>
      <p className="control-help">The bracket uses approved results. If a complete tie or conflict blocks progression, check Results for the next step.</p>
      <Link className="button" href="/control/settings">Open edition settings</Link>
    </details>
  </div>;
}
