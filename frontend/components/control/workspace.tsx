"use client";
import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import Link from "next/link";
import { controlRequest } from "../../lib/control-client";
import { useControlEdition, useOrganizer } from "./frame";
import { ControlDashboard, OrganizerTools, kickoffLabel } from "./dashboard";
import { Icon } from "../icon";
import { ResultEditor, type Revision } from "./results";

export type Item = { id: number; [key: string]: unknown };
export type Data = { editions: Item[]; teams: Item[]; players: Item[]; matches: Item[]; news: Item[]; revisions: Revision[] };
type Field = { key: string; label: string; type: "text" | "date" | "datetime-local" | "checkbox" | "textarea" | "select"; options?: [string,string][]; required?: boolean };
const titles: Record<string,[string,string]> = {
  dashboard: ["Organizer home", "See what needs attention and get straight to the matchday tasks."],
  matches: ["Fixtures", "Set kickoff times, assign teams and choose what appears on the public schedule."],
  results: ["Results", "Record a score, check drafts or publish a result."],
  teams: ["Teams & groups", "Add teams, sponsors and group assignments."],
  players: ["Players", "Build each team’s roster and identify its goalkeepers."],
  news: ["News", "Write and publish updates for people following the cup."],
  settings: ["Edition & rules", "Set the shared venue, choose the current edition and confirm the rules."],
  tools: ["Organizer toolkit", "Everything else you need to run the cup."],
};
const nouns: Record<string,string> = { editions:"edition", matches:"fixture", teams:"team", players:"player", news:"update" };
const emptyText: Record<string,string> = {
  editions:"Add an edition to start organizing the cup.",
  matches:"Add a fixture once you have a kickoff time. You can choose the teams later.",
  teams:"Add a team and assign its group when you’re ready.",
  players:"Add a player to build a team roster.",
  news:"Publish an update to share it on the tournament site.",
};
const fieldHelp: Record<string,string> = {
  slug:"This becomes part of the website address. Use lowercase letters, numbers and hyphens.",
  venue:"The default venue shown across this edition.",
  is_active:"The public homepage uses this edition when it’s published.",
  rules_confirmed:"Only select this after the organizers agree on the rules.",
  kickoff:"Enter Nigeria time (WAT). Leave blank if kickoff isn’t confirmed.",
  home_label:"For example, Winner Group A. Shown only when no home team is assigned.",
  away_label:"For example, Runner-up Group B. Shown only when no away team is assigned.",
  is_keeper:"Lets scorekeepers record clean sheets for this player.",
};
const empty: Data = { editions:[],teams:[],players:[],matches:[],news:[],revisions:[] };
export function ControlWorkspace({section,initialView}: {section:string;initialView?:string}) {
  const user = useOrganizer();
  const [data,setData] = useState<Data>(empty);
  const {edition,setEdition} = useControlEdition();
  const [loading,setLoading] = useState(true);
  const [error,setError] = useState("");
  const [notice,setNotice] = useState("");
  const [editing,setEditing] = useState<Item | "new" | null>(null);
  const [search,setSearch] = useState("");
  const load = useCallback(async () => {
    setError("");
    try {
      const [editions,teams,players,matches,news,revisions] = await Promise.all([
        controlRequest<Item[]>("editions/"),controlRequest<Item[]>("teams/"),controlRequest<Item[]>("players/"),controlRequest<Item[]>("matches/"),controlRequest<Item[]>("news/"),controlRequest<Revision[]>("revisions/"),
      ]);
      setData({editions,teams,players,matches,news,revisions});

    } catch(e) { setError(e instanceof Error ? e.message : "Unable to load the tournament."); }
    finally { setLoading(false); }
  },[]);
  useEffect(() => { if (section !== "tools") void load(); }, [load, section]);
  useEffect(() => {
    if (data.editions.length && !data.editions.some((e) => e.id === edition)) {
      setEdition(data.editions.find((e) => e.is_active)?.id ?? data.editions[0].id);
    }
  }, [data.editions, edition, setEdition]);
  const selected = data.editions.find((e) => e.id === edition);
  const teams = data.teams.filter((t) => t.edition === edition);
  const players = data.players.filter((p) => teams.some((t) => t.id === p.team));
  const matches = data.matches.filter((m) => m.edition === edition);
  const revisions = data.revisions.filter((r) => matches.some((m) => m.id === r.match));
  const resource = section === "settings" ? "editions" : section;
  const rows = resource === "editions" ? data.editions : resource === "players" ? players : resource === "teams" ? teams : resource === "matches" ? matches : resource === "news" ? data.news.filter((n) => n.edition === edition) : [];
  const query = search.trim().toLowerCase();
  const filteredRows = rows.filter((row) => String(row.name ?? row.title ?? `${row.home_name || row.home_label || "Teams TBC"} ${row.away_name || row.away_label || ""}`).toLowerCase().includes(query));
  const noun = nouns[resource] || "entry";
  const trigger = useRef<HTMLButtonElement | null>(null);
  function openEditor(value: Item | "new", button: HTMLButtonElement) {
    trigger.current = button;
    setEditing(value);
    setNotice("");
  }
  function closeEditor() {
    setEditing(null);
    requestAnimationFrame(() => trigger.current?.focus());
  }
  async function saved() {
    closeEditor();
    setNotice(resource === "news" ? "Update published to this edition." : noun[0].toUpperCase() + noun.slice(1) + " saved.");
    await load();
  }

  if (section === "tools") return <>
    <div className="control-heading"><div><p className="eyebrow">NAUC organizer</p><h1>{titles.tools[0]}</h1><p>{titles.tools[1]}</p></div></div>
    <OrganizerTools includeCore/>
    <div className="control-tools-footer"><Link className="button" href="/">View public website <Icon name="chevron"/></Link></div>
  </>;

  return <>
    <div className="control-heading">
      <div><p className="eyebrow">NAUC organizer</p><h1>{titles[section]?.[0]}</h1><p>{titles[section]?.[1]}</p></div>
      {data.editions.length > 0 && <label className="control-edition">Working edition<select value={edition || ""} onChange={(e) => {setEdition(Number(e.target.value));setEditing(null);setNotice("");setSearch("");}}>{data.editions.map((e) => <option key={e.id} value={e.id}>{String(e.name)}{e.slug === "demo" ? " · Demo" : ""}</option>)}</select></label>}
    </div>
    {selected?.slug === "demo" && <p className="control-demo"><Icon name="info"/>Demo edition. All names and scores are fictional.</p>}
    {error && <div className="control-alert" role="alert">{error}<button className="button" onClick={load}>Try again</button></div>}
    {notice && <p className="control-success" role="status"><Icon name="check"/>{notice}</p>}
    {loading || (!error && data.editions.length > 0 && !selected) ? <p role="status" className="control-loading">Loading your tournament…</p> : <>
      {!error && !selected && section !== "settings" && <div className="surface control-panel">
        <h2>Set up an edition first</h2><p className="control-help">An edition holds the teams, fixtures and results for one running of the cup.</p>
        <Link href="/control/settings" className="button button-primary">Open edition settings</Link>
      </div>}
      {selected && section === "dashboard" && <ControlDashboard edition={selected} teams={teams} matches={matches} revisions={revisions}/>}
      {selected && section === "results" && <ResultEditor key={edition} data={{...data,teams,players,matches,revisions}} reload={load} initialView={initialView}/>}
      {!["dashboard","results"].includes(section) && (selected || (section === "settings" && !error)) && <>
        <div className="control-toolbar">
          <label><span>Find {section === "settings" ? "an edition" : "a " + noun}</span><input type="search" placeholder="Search by name…" value={search} onChange={(e) => setSearch(e.target.value)}/></label>
          {user.can_manage && <button className="button button-primary" type="button" onClick={(e) => openEditor("new", e.currentTarget)}>{section === "news" ? "Write an update" : "Add " + noun}</button>}
        </div>
        <div className={editing ? "control-editor-grid" : ""}>
          {editing && <EntityForm key={resource + "-" + (editing === "new" ? "new" : editing.id)} resource={resource} item={editing === "new" ? null : editing} edition={edition} data={data} onSaved={saved} onCancel={closeEditor}/>}
          <div className="surface control-records">
            {filteredRows.map((row) => {
              const name = String(row.name ?? row.title ?? ((row.home_name || row.home_label || "Team not set") + " vs " + (row.away_name || row.away_label || "Team not set")));
              const stage = row.stage === "group" ? "Group stage" : row.stage === "semi" ? "Semifinal" : row.stage === "third" ? "Third place" : "Final";
              const details = resource === "teams" ? (row.group ? "Group " + row.group : "Group not assigned") + (row.sponsor ? " · " + row.sponsor : "")
                : resource === "matches" ? stage + " · " + kickoffLabel(row.kickoff)
                : resource === "players" ? (teams.find((t) => t.id === row.team)?.name || "Team") + " · " + (row.is_keeper ? "Goalkeeper" : "Outfield player")
                : resource === "news" && row.published_at ? kickoffLabel(row.published_at) : "";
              const visibility = resource === "news" ? row.published_at ? "Published" : "Draft" : resource === "players" ? row.published ? "Public" : "Private" : row.published ? "Published" : "Draft";
              return <div className="control-record" key={row.id}>
                <div><strong>{name}</strong>{details && <small>{details}</small>}
                  {resource !== "teams" && <div className="control-record-badges"><span className="control-status-pill">{visibility}</span>{resource === "matches" && <span className="control-status-pill">{row.is_live === true && !row.approved_revision ? "Live" : String(row.status)}</span>}</div>}
                </div>
                {user.can_manage && <button className="button" type="button" aria-label={"Edit " + name} onClick={(e) => openEditor(row, e.currentTarget)}>Edit</button>}
              </div>;
            })}
            {!filteredRows.length && <p className="control-empty">{rows.length ? "No matches. Try a different search." : user.can_manage ? emptyText[resource] : "No entries to show yet."}</p>}
          </div>
        </div>
        {!user.can_manage && <p className="control-help">You can view these entries. A publisher can make changes.</p>}
      </>}
    </>}
  </>;
}

function EntityForm({resource,item,edition,data,onSaved,onCancel}: {resource:string;item:Item|null;edition:number;data:Data;onSaved:()=>Promise<void>;onCancel:()=>void}) {
  const teamOptions: [string,string][] = [["","Teams to be confirmed"],...data.teams.filter((t) => t.edition === edition).map((t):[string,string] => [String(t.id),String(t.name)])];
  const definitions: Record<string,Field[]> = {
    editions:[{key:"name",label:"Edition name",type:"text",required:true},{key:"slug",label:"Edition URL name",type:"text",required:true},{key:"venue",label:"Shared tournament venue",type:"text"},{key:"published",label:"Publish this edition",type:"checkbox"},{key:"is_active",label:"Use as the current edition",type:"checkbox"},{key:"rules_text",label:"Competition rules",type:"textarea"},{key:"rules_confirmed",label:"Organizer has confirmed these rules",type:"checkbox"}],
    teams:[{key:"name",label:"Team name",type:"text",required:true},{key:"sponsor",label:"Sponsor",type:"text"},{key:"group",label:"Group",type:"select",options:[["","Assign later"],["A","Group A"],["B","Group B"]]}],
    players:[{key:"name",label:"Player name",type:"text",required:true},{key:"team",label:"Team",type:"select",required:true,options:[["","Choose a team"],...teamOptions.filter(([id]) => id !== "")]},{key:"is_keeper",label:"Goalkeeper",type:"checkbox"},{key:"published",label:"Show this player publicly",type:"checkbox"}],
    matches:[{key:"stage",label:"Stage",type:"select",options:[["group","Group stage"],["semi","Semifinal"],["third","Third place"],["final","Final"]]},{key:"kickoff",label:"Match date and time (WAT)",type:"datetime-local"},{key:"home",label:"Home team",type:"select",options:teamOptions},{key:"away",label:"Away team",type:"select",options:teamOptions},{key:"home_label",label:"Home placeholder (optional)",type:"text"},{key:"away_label",label:"Away placeholder (optional)",type:"text"},{key:"status",label:"Status",type:"select",options:item?.approved_revision ? [["finished","Finished"]] : [["scheduled","Scheduled"],["postponed","Postponed"],["cancelled","Cancelled"]]},{key:"published",label:"Publish this fixture",type:"checkbox"}],
    news:[{key:"title",label:"Heading",type:"text",required:true},{key:"body",label:"Body",type:"textarea",required:true}],
  };
  const fields = definitions[resource] || [];
  const [values,setValues] = useState<Record<string,string|boolean>>(() => Object.fromEntries(fields.map((f) => {
    let value = item?.[f.key] ?? (f.type === "checkbox" ? false : f.key === "stage" ? "group" : f.key === "status" ? "scheduled" : f.key === "team" ? "" : "");
    if (f.type === "datetime-local" && value) value = new Intl.DateTimeFormat("sv-SE",{timeZone:"Africa/Lagos",year:"numeric",month:"2-digit",day:"2-digit",hour:"2-digit",minute:"2-digit",hour12:false}).format(new Date(String(value))).replace(" ","T");
    return [f.key,typeof value === "boolean" ? value : String(value)];
  })));
  const [error,setError] = useState("");
  const [busy,setBusy] = useState(false);
  async function submit(e:FormEvent) {
    e.preventDefault();setError("");setBusy(true);
    const payload:Record<string,unknown> = {...values};
    if (resource !== "editions" && resource !== "players") payload.edition = edition;
    for (const key of ["team","home","away"]) if (key in payload) payload[key] = payload[key] ? Number(payload[key]) : null;
    if ("kickoff" in payload) payload.kickoff = payload.kickoff ? `${payload.kickoff}:00+01:00` : null;
    if (resource === "matches" && item) payload.version = item.version;
    try { await controlRequest(`${resource}/${item ? `${item.id}/` : ""}`,item ? "PATCH" : "POST",payload);await onSaved(); }
    catch(e) {setError(e instanceof Error ? e.message : "Unable to save.");}
    finally {setBusy(false);}
  }
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => { heading.current?.focus(); }, []);
  const title = item ? "Edit " + nouns[resource] : resource === "news" ? "Write an update" : "New " + nouns[resource];
  return <form className="surface control-form" onSubmit={submit}>
    <div className="control-form-heading"><h2 ref={heading} tabIndex={-1}>{title}</h2><button type="button" className="button" disabled={busy} onClick={onCancel}>Close</button></div>
    {resource === "news" && <p className="control-field-hint">Publishing makes this update visible if the edition is public.</p>}
    {fields.map((f) => {
      const hint = f.key === "published" ? "Turn this on only when it’s ready to appear on the public website." : fieldHelp[f.key];
      const id = "control-help-" + f.key;
      const describedBy = hint ? id : undefined;
      const update = (value: string | boolean) => setValues((current) => ({...current,[f.key]:value}));
      return <div key={f.key} className="control-form-field">
        <label className={f.type === "checkbox" ? "control-check" : ""}>{f.type === "checkbox"
          ? <><input type="checkbox" aria-describedby={describedBy} checked={Boolean(values[f.key])} onChange={(e) => update(e.target.checked)}/><span>{f.label}</span></>
          : <><span>{f.label}{f.required && <span className="control-required"> (required)</span>}</span>
          {f.type === "textarea" ? <textarea aria-describedby={describedBy} value={String(values[f.key])} required={f.required} rows={5} onChange={(e) => update(e.target.value)}/>
          : f.type === "select" ? <select aria-describedby={describedBy} value={String(values[f.key])} required={f.required} onChange={(e) => update(e.target.value)}>{f.options?.map(([v, label]) => <option key={v} value={v}>{label}</option>)}</select>
          : <input type={f.type} aria-describedby={describedBy} value={String(values[f.key])} required={f.required} onChange={(e) => update(e.target.value)}/>}</>}
        </label>
        {hint && <p id={id} className="control-field-hint">{hint}</p>}
      </div>;
    })}
    {error && <p className="control-alert" role="alert">{error}</p>}
    <button className="button button-primary" disabled={busy}>{busy ? "Saving…" : resource === "news" ? "Publish update" : "Save " + nouns[resource]}</button>
  </form>;
}
