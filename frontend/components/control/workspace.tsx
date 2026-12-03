"use client";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { controlRequest } from "../../lib/control-client";
import { useOrganizer } from "./frame";
import { Icon } from "../icon";
import { ResultEditor, type Revision } from "./results";

export type Item = { id: number; [key: string]: unknown };
export type Data = { editions: Item[]; teams: Item[]; players: Item[]; matches: Item[]; news: Item[]; revisions: Revision[] };
type Field = { key: string; label: string; type: "text" | "date" | "datetime-local" | "checkbox" | "textarea" | "select"; options?: [string,string][]; required?: boolean };
const titles: Record<string,[string,string]> = {
  dashboard:["Tournament dashboard","A simple place to organize the cup."],matches:["Fixtures","Set dates, assign teams and publish the schedule."],results:["Results","Enter scores and player statistics, then publish the result."],teams:["Teams & groups","Create a team, add its sponsor and choose a group."],players:["Players","Add players and identify your goalkeepers."],news:["News","A heading, a body and a tournament update."],settings:["Edition & venue","One venue for the tournament. Competition rules stay pending until confirmed."],
};
const empty: Data = { editions:[],teams:[],players:[],matches:[],news:[],revisions:[] };
export function ControlWorkspace({section}: {section:string}) {
  const user = useOrganizer();
  const [data,setData] = useState<Data>(empty);
  const [edition,setEdition] = useState(0);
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
      setEdition((previous) => previous || Number(editions.find((e) => e.is_active)?.id ?? editions[0]?.id ?? 0));
    } catch(e) { setError(e instanceof Error ? e.message : "Unable to load the tournament."); }
    finally { setLoading(false); }
  },[]);
  useEffect(() => { void load(); },[load]);
  const selected = data.editions.find((e) => e.id === edition);
  const teams = data.teams.filter((t) => t.edition === edition);
  const players = data.players.filter((p) => teams.some((t) => t.id === p.team));
  const matches = data.matches.filter((m) => m.edition === edition);
  const revisions = data.revisions.filter((r) => matches.some((m) => m.id === r.match));
  const resource = section === "settings" ? "editions" : section;
  const rows = resource === "editions" ? data.editions : resource === "players" ? players : resource === "teams" ? teams : resource === "matches" ? matches : resource === "news" ? data.news.filter((n) => n.edition === edition) : [];
  const filteredRows = rows.filter((row) => String(row.name ?? row.title ?? `${row.home_name || row.home_label || "Teams TBC"} ${row.away_name || row.away_label || ""}`).toLowerCase().includes(search.toLowerCase()));
  async function saved() { setEditing(null); setNotice("Changes saved."); await load(); }
  return <>
    <div className="control-heading"><div><p className="eyebrow">NACU organizer</p><h1>{titles[section]?.[0]}</h1><p>{titles[section]?.[1]}</p></div><label className="control-edition">Edition<select value={edition} onChange={(e) => {setEdition(Number(e.target.value));setEditing(null);setNotice("");}}>{data.editions.map((e) => <option key={e.id} value={e.id}>{String(e.name)}{e.slug === "demo" ? " · Demo" : ""}</option>)}</select></label></div>
    {selected?.slug === "demo" && <p className="control-demo"><Icon name="info"/>Demo edition · All names and scores are fictional.</p>}
    {error && <div className="control-alert" role="alert">{error}<button className="button" onClick={load}>Try again</button></div>}
    {notice && <p className="control-success" role="status"><Icon name="check"/>{notice}</p>}
    {loading ? <p role="status">Loading your tournament…</p> : <>
      {section === "dashboard" && <>
        <div className="control-stats">{[["Teams",teams.length,"teams"],["Scheduled",matches.filter((m) => m.status === "scheduled").length,"matches"],["In review",revisions.filter((r) => r.state === "submitted").length,"results"],["Published results",matches.filter((m) => m.approved_revision).length,"results"]].map(([label,count,path]) => <Link href={`/control/${path}`} className="surface" key={label}><span>{label}</span><strong>{count}</strong><small>Open {label.toString().toLowerCase()}<Icon name="chevron"/></small></Link>)}</div>
        <div className="control-dashboard-grid"><section className="surface control-panel"><h2>Manage the tournament</h2><div className="control-quick-links"><Link href="/control/teams"><Icon name="shield"/><span><strong>Teams & groups</strong><small>Names, sponsors and group assignments</small></span><Icon name="chevron"/></Link><Link href="/control/matches"><Icon name="calendar"/><span><strong>Schedule matches</strong><small>Dates first, teams when you’re ready</small></span><Icon name="chevron"/></Link><Link href="/control/results"><Icon name="ball"/><span><strong>Enter a result</strong><small>Scores, scorers, assists and clean sheets</small></span><Icon name="chevron"/></Link><Link href="/control/news"><Icon name="news"/><span><strong>Publish an update</strong><small>A heading and a body</small></span><Icon name="chevron"/></Link></div></section><section className="surface control-panel"><h2>Edition information</h2><dl className="control-facts"><dt>Venue</dt><dd>{String(selected?.venue || "Set the shared venue in Edition & venue.")}</dd><dt>Public website</dt><dd>{selected?.published ? "Published" : "Draft"}</dd><dt>Qualification</dt><dd>Points → goal difference → goals scored</dd><dt>Automatic bracket</dt><dd>{String(selected?.progression_status || "waiting_groups").replaceAll("_", " ")}</dd><dt>Other rules</dt><dd>{selected?.rules_confirmed ? "Confirmed by organizer" : "Some decisions pending"}</dd></dl><Link className="button" href="/control/settings">Manage edition</Link><p className="control-help">Semifinal and final teams are assigned manually in Fixtures.</p></section></div>
      </>}
      {section === "results" && <ResultEditor data={{...data,teams,players,matches,revisions}} reload={load}/>}
      {!["dashboard","results"].includes(section) && <>
        <div className="control-toolbar"><label><span className="sr-only">Search {titles[section]?.[0]}</span><input type="search" placeholder={`Search ${section === "settings" ? "editions" : section}…`} value={search} onChange={(e) => setSearch(e.target.value)}/></label>{user.can_manage && <button className="button button-primary" onClick={() => {setEditing("new");setNotice("");}}>Add {section === "settings" ? "edition" : section === "news" ? "news" : section === "matches" ? "fixture" : section === "players" ? "player" : "team"}</button>}</div>
        <div className={editing ? "control-editor-grid" : ""}><div className="surface control-records">{filteredRows.map((row) => <div className="control-record" key={row.id}><div><strong>{String(row.name ?? row.title ?? `${row.home_name || row.home_label || "Team TBC"} vs ${row.away_name || row.away_label || "Team TBC"}`)}</strong><small>{resource === "teams" ? `${row.group ? `Group ${row.group}` : "Group not assigned"} · ${row.sponsor || "No sponsor"}` : resource === "matches" ? `${row.stage === "group" ? "Group stage" : row.stage === "semi" ? "Semifinal" : "Final"} · ${row.kickoff ? new Intl.DateTimeFormat("en-NG",{timeZone:"Africa/Lagos",dateStyle:"medium",timeStyle:"short"}).format(new Date(String(row.kickoff)))+" WAT" : "Date to be confirmed"} · ${row.status} · ${row.published ? "Published" : "Draft"}` : resource === "players" ? `${teams.find((t) => t.id === row.team)?.name || "Team"} · ${row.is_keeper ? "Goalkeeper" : "Outfield player"}` : resource === "news" ? row.published_at ? "Published" : "Draft" : row.published ? "Published" : "Draft"}</small></div>{user.can_manage && <button className="button" onClick={() => {setEditing(row);setNotice("");}}>Edit</button>}</div>)}{!filteredRows.length && <p className="control-empty">{rows.length ? "Nothing matches your search." : "No entries yet. Start by adding one."}</p>}</div>
        {editing && <EntityForm key={`${resource}-${editing === "new" ? "new" : editing.id}`} resource={resource} item={editing === "new" ? null : editing} edition={edition} data={data} onSaved={saved} onCancel={() => setEditing(null)}/>}</div>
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
    players:[{key:"name",label:"Player name",type:"text",required:true},{key:"team",label:"Team",type:"select",required:true,options:teamOptions.filter(([id]) => id !== "")},{key:"is_keeper",label:"Goalkeeper",type:"checkbox"},{key:"published",label:"Show this player publicly",type:"checkbox"}],
    matches:[{key:"stage",label:"Stage",type:"select",options:[["group","Group stage"],["semi","Semifinal"],["final","Final"]]},{key:"kickoff",label:"Match date and time (WAT)",type:"datetime-local"},{key:"home",label:"Home team",type:"select",options:teamOptions},{key:"away",label:"Away team",type:"select",options:teamOptions},{key:"home_label",label:"Home placeholder (optional)",type:"text"},{key:"away_label",label:"Away placeholder (optional)",type:"text"},{key:"status",label:"Status",type:"select",options:item?.approved_revision ? [["finished","Finished"]] : [["scheduled","Scheduled"],["postponed","Postponed"],["cancelled","Cancelled"]]},{key:"published",label:"Publish this fixture",type:"checkbox"}],
    news:[{key:"title",label:"Heading",type:"text",required:true},{key:"body",label:"Body",type:"textarea",required:true}],
  };
  const fields = definitions[resource] || [];
  const [values,setValues] = useState<Record<string,string|boolean>>(() => Object.fromEntries(fields.map((f) => {
    let value = item?.[f.key] ?? (f.type === "checkbox" ? false : f.key === "stage" ? "group" : f.key === "status" ? "scheduled" : f.key === "team" ? teamOptions[1]?.[0] ?? "" : "");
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
  return <form className="surface control-form" onSubmit={submit}><div className="control-form-heading"><h2>{item ? "Edit entry" : "New entry"}</h2><button type="button" className="button" onClick={onCancel}>Close</button></div>{fields.map((f) => <label className={f.type === "checkbox" ? "control-check" : ""} key={f.key}>{f.type === "checkbox" ? <><input type="checkbox" checked={Boolean(values[f.key])} onChange={(e) => setValues({...values,[f.key]:e.target.checked})}/>{f.label}</> : <><span>{f.label}</span>{f.type === "textarea" ? <textarea value={String(values[f.key])} required={f.required} rows={5} onChange={(e) => setValues({...values,[f.key]:e.target.value})}/> : f.type === "select" ? <select value={String(values[f.key])} required={f.required} onChange={(e) => setValues({...values,[f.key]:e.target.value})}>{f.options?.map(([v,label]) => <option key={v} value={v}>{label}</option>)}</select> : <input type={f.type} value={String(values[f.key])} required={f.required} onChange={(e) => setValues({...values,[f.key]:e.target.value})}/>}</>}</label>)}{error && <p className="control-alert" role="alert">{error}</p>}<button className="button button-primary" disabled={busy}>{busy ? "Saving…" : resource === "news" ? "Publish news" : "Save changes"}</button></form>;
}
