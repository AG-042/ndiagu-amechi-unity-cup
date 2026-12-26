"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import Link from "next/link";
import { controlRequest } from "../../lib/control-client";
import { Icon } from "../icon";
import { kickoffLabel } from "./dashboard";
import { useOrganizer } from "./frame";
import type { Data, Item } from "./workspace";
import { LiveScorePanel, staffLiveScore } from "./live-score";

export type Stat = { player: number; goals: number; assists: number; clean_sheet: boolean };
export type Revision = { id: number; match: number; home_score: number; away_score: number; extra_home: number | null; extra_away: number | null; shootout_home: number | null; shootout_away: number | null; statistics: Stat[]; state: string; reason: string; decision_note: string; author: number | null; author_name: string; base_revision: number | null };

const views = [["all","All"],["draft","Drafts"],["submitted","In review"],["approved","Published"]] as const;
const stateNames: Record<string,string> = { draft: "Draft", submitted: "In review", approved: "Published", rejected: "Rejected", superseded: "Replaced", stale: "Out of date" };
const stageNames: Record<string,string> = { group: "Group stage", semi: "Semifinal", third: "Third place", final: "Final" };

export function ResultEditor({ data, reload, initialView }: { data: Data; reload: () => Promise<void>; initialView?: string }) {
  const user = useOrganizer();
  const [showForm, setShowForm] = useState(initialView === "record" && user.can_submit);
  const [matchId, setMatchId] = useState(0);
  const [formEntry, setFormEntry] = useState(0);
  const [filter, setFilter] = useState(views.some(([key]) => key === initialView) ? initialView! : user.can_review && !user.can_publish_self ? "submitted" : "all");
  const [notice, setNotice] = useState("");
  const recordTrigger = useRef<HTMLButtonElement>(null);
  const formTitle = useRef<HTMLHeadingElement>(null);
  const eligible = data.matches.filter((m) => m.home && m.away && !["cancelled","postponed"].includes(String(m.status)));
  const match = eligible.find((m) => m.id === matchId);
  const revisions = data.revisions.filter((r) => filter === "all" ||
    (filter === "approved" ? data.matches.some((m) => m.approved_revision === r.id) : r.state === filter));
  useEffect(() => {
    if (showForm) formTitle.current?.focus();
  }, [showForm]);

  function closeForm() {
    setShowForm(false);
    setMatchId(0);
    requestAnimationFrame(() => recordTrigger.current?.focus());
  }

  function openLiveFinal(id: number) {
    setNotice("");
    setMatchId(id);
    setFormEntry((entry) => entry + 1);
    setShowForm(true);
    requestAnimationFrame(() => formTitle.current?.focus());
  }

  async function saved(published: boolean) {
    closeForm();
    setFilter(published ? "approved" : "draft");
    setNotice(published ? "Result published. Standings and bracket were recalculated where possible." : "Draft saved. It is private until published.");
    await reload();
  }

  return <>
    {user.can_publish_live === true && <LiveScorePanel matches={data.matches} editions={data.editions} reload={reload} onRecordFinal={openLiveFinal}/>}
    <div className="control-results-command surface">
      <div><h2>Match results</h2><p>Drafts stay private. Only published results change the public standings.</p></div>
      {user.can_submit && <button ref={recordTrigger} className="button button-primary" type="button" onClick={() => {
        if (showForm) closeForm();
        else { setNotice(""); setShowForm(true); }
      }} aria-expanded={showForm} aria-controls={showForm ? "control-record-result" : undefined}><Icon name="ball"/>{showForm ? "Close score entry" : "Record a result"}</button>}
    </div>
    {notice && <p role="status" className="control-success"><Icon name="check"/>{notice}</p>}
    {showForm && <section className="surface control-panel control-result-entry" id="control-record-result" aria-labelledby="control-result-title">
      <h2 id="control-result-title" ref={formTitle} tabIndex={-1}>Record a result</h2>
      {eligible.length > 0 ? <>
        <label className="control-field">1. Choose the match
          <select value={matchId} onChange={(e) => setMatchId(Number(e.target.value))}>
            <option value={0}>Select a fixture</option>
            {eligible.map((m) => <option key={m.id} value={m.id}>{String(m.home_name)} vs {String(m.away_name)} · {stageNames[String(m.stage)] ?? String(m.stage)}{m.approved_revision ? " · Published" : ""}</option>)}
          </select>
        </label>
        {!match && <p className="control-help">Pick a published match to record a correction. The existing result stays public until the correction is approved.</p>}
        {match && <p className="control-field-hint">{kickoffLabel(match.kickoff)}</p>}
        {match && <ScoreForm key={String(match.id) + "-" + String(match.version) + "-" + formEntry} match={match} data={data} saved={saved}/>}
      </> : <><p className="control-help">There are no eligible fixtures in this edition. Assign two teams to a scheduled fixture first.</p><Link href="/control/matches" className="button">Open Fixtures <Icon name="chevron"/></Link></>}
    </section>}
    <div className="control-section-heading"><div><h2>Result activity</h2><p>Find a draft, review a submission or check what’s public.</p></div></div>
    <div className="control-segments" role="group" aria-label="Filter results">{views.map(([key, label]) =>
      <button key={key} type="button" className="button" aria-pressed={filter === key} onClick={() => setFilter(key)}>{label}</button>
    )}</div>
    <div className="control-revisions">
      {revisions.map((revision) => <ReviewCard key={revision.id} revision={revision} data={data} reload={reload}/>)}
      {!revisions.length && <p className="surface control-empty">{filter === "draft" ? "No drafts yet. A saved draft will appear here." : filter === "submitted" ? "Nothing is waiting for review." : filter === "approved" ? "Nothing has been published yet." : "No results yet. Record a score to get started."}</p>}
    </div>
    <QualificationForm data={data} reload={reload}/>
  </>;
}

function ScoreForm({ match, data, saved }: { match: Item; data: Data; saved: (published: boolean) => Promise<void> }) {
  const user = useOrganizer();
  const approved = data.revisions.find((r) => r.id === match.approved_revision);
  const live = staffLiveScore(match);
  const [score, setScore] = useState({ home_score: String(approved?.home_score ?? live?.[0] ?? ""), away_score: String(approved?.away_score ?? live?.[1] ?? "") });
  const [reason, setReason] = useState("");
  const [confirming, setConfirming] = useState(false);
  const [extra, setExtra] = useState({
    extra_home: String(approved?.extra_home ?? ""), extra_away: String(approved?.extra_away ?? ""),
    shootout_home: String(approved?.shootout_home ?? ""), shootout_away: String(approved?.shootout_away ?? ""),
  });
  const players = data.players.filter((p) => p.team === match.home || p.team === match.away);
  const [stats, setStats] = useState<Stat[]>(() => players.map((p) => approved?.statistics.find((s) => s.player === p.id) ?? { player: p.id, goals: 0, assists: 0, clean_sheet: false }));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const confirmButton = useRef<HTMLButtonElement>(null);
  const reviewButton = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (confirming) confirmButton.current?.focus();
  }, [confirming]);

  function statChange(id: number, key: "goals" | "assists" | "clean_sheet", value: number | boolean) {
    setStats((current) => current.map((s) => s.player === id ? { ...s, [key]: value } : s));
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const submitter = (event.nativeEvent as SubmitEvent).submitter;
    const decision = submitter instanceof HTMLButtonElement ? submitter.value : "";
    if (decision === "review") { setError(""); setConfirming(true); return; }
    if (decision === "publish" && (!confirming || !user.can_publish_self)) return;
    const publish = decision === "publish";
    setBusy(true);
    setError("");
    try {
      await controlRequest("revisions/", "POST", {
        match: match.id, match_version: match.version, home_score: Number(score.home_score), away_score: Number(score.away_score),
        ...Object.fromEntries(Object.entries(extra).map(([key,value]) => [key, value === "" ? null : Number(value)])),
        statistics: stats, reason, publish,
      });
      await saved(publish);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not save the result. Your entries are still here.");
    } finally { setBusy(false); }
  }

  return <form className="control-score-form" onSubmit={submit} onInvalid={(event) => {
      if (event.target instanceof HTMLElement) event.target.closest("details")?.setAttribute("open", "");
    }} onChange={() => { if (confirming) setConfirming(false); }}>
    <fieldset disabled={busy}>
      <legend>2. Enter the match score</legend>
      <p className="control-field-hint">{live ? "Prefilled from the live scoreboard. Confirm the official score before publishing." : "Enter the score before any penalty shootout."}</p>
      <div className="control-score-inputs">
        {(["home_score","away_score"] as const).map((key) => <label key={key}>{String(key === "home_score" ? match.home_name : match.away_name)}
          <input type="number" inputMode="numeric" min={0} max={32767} step={1} required value={score[key]} placeholder="0" onChange={(e) => setScore({ ...score, [key]: e.target.value })}/>
        </label>)}
      </div>
      {match.stage !== "group" && <details className="control-advanced">
        <summary>Extra time or penalties (if used)</summary>
        <p className="control-help">Keep penalty shootout scores separate from the match score.</p>
        <div className="control-score-inputs">{Object.entries(extra).map(([key, value]) => <label key={key}>{key.startsWith("extra") ? "Extra time" : "Shootout"} · {String(key.endsWith("_home") ? match.home_name : match.away_name)}<input type="number" inputMode="numeric" min={0} max={32767} value={value} onChange={(e) => setExtra({...extra,[key]:e.target.value})}/></label>)}</div>
      </details>}
    </fieldset>
    <fieldset className="control-player-section" disabled={busy}>
      <legend>3. Add player stats</legend>
      <p className="control-field-hint">Only change players who recorded a goal, assist or goalkeeper clean sheet. Leave the rest at zero.</p>
      {[match.home, match.away].map((team) => {
        const roster = players.filter((p) => p.team === team);
        return <details className="control-roster" key={String(team)}>
          <summary>{String(data.teams.find((t) => t.id === team)?.name ?? "Team")} <span>{roster.length} {roster.length === 1 ? "player" : "players"}</span></summary>
          {!roster.length && <p className="control-help">No players yet. Add them under Players before recording stats.</p>}
          <div className="control-player-list">{roster.map((p) => {
            const row = stats.find((stat) => stat.player === p.id)!;
            return <div key={p.id} className="control-player-card">
              <p><strong>{String(p.name)}</strong>{Boolean(p.is_keeper) && <span className="control-status-pill">Goalkeeper</span>}</p>
              <div className="control-stat-inputs">{(["goals","assists"] as const).map((key) => <label key={key}>{key === "goals" ? "Goals" : "Assists"}<input type="number" inputMode="numeric" min={0} max={32767} aria-label={String(p.name) + " " + key} value={row[key]} onChange={(e) => statChange(p.id, key, Number(e.target.value))}/></label>)}</div>
              {Boolean(p.is_keeper) && <label className="control-check"><input aria-label={String(p.name) + " clean sheet"} type="checkbox" checked={row.clean_sheet} onChange={(e) => statChange(p.id, "clean_sheet", e.target.checked)}/> Clean sheet (team conceded no goals)</label>}
            </div>;
          })}</div>
        </details>;
      })}
    </fieldset>
    <label className="control-field">{approved ? "Reason for correction (required)" : "Result note (optional)"}
      <textarea required={Boolean(approved)} disabled={busy} value={reason} onChange={(e) => setReason(e.target.value)} rows={2}/>
    </label>
    {error && <p className="control-alert" role="alert">{error}</p>}
    {confirming && <section className="control-confirmation" aria-labelledby="control-publish-title">
      <h3 id="control-publish-title">Publish this result?</h3>
      <p>{String(match.home_name)} {score.home_score}–{score.away_score} {String(match.away_name)}. This replaces the public score if one was already published and can change the standings or bracket.</p>
      <div className="control-action-row"><button type="button" className="button" disabled={busy} onClick={() => { setConfirming(false); requestAnimationFrame(() => reviewButton.current?.focus()); }}>Keep editing</button><button ref={confirmButton} type="submit" className="button button-primary" value="publish" disabled={busy}>{busy ? "Publishing…" : "Confirm publication"}</button></div>
    </section>}
    {!confirming && <div className="control-review-actions">
      <button className="button" type="submit" value="draft" disabled={busy}>{busy ? "Saving…" : "Save private draft"}</button>
      {user.can_publish_self && <button ref={reviewButton} className="button button-primary" type="submit" value="review" disabled={busy}>Review & publish</button>}
    </div>}
  </form>;
}

function ReviewCard({ revision: r, data, reload }: { revision: Revision; data: Data; reload: () => Promise<void> }) {
  const user = useOrganizer();
  const match = data.matches.find((m) => m.id === r.match);
  const displayState = r.state === "approved" && match?.approved_revision !== r.id ? "superseded" : r.state;
  const [note, setNote] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const confirmButton = useRef<HTMLButtonElement>(null);
  const reviewButton = useRef<HTMLButtonElement>(null);
  useEffect(() => { if (confirming) confirmButton.current?.focus(); }, [confirming]);
  async function action(name: string) {
    setBusy(true);
    setError("");
    try {
      await controlRequest("revisions/" + r.id + "/" + name + "/", "POST", { note });
      setConfirming(false);
      await reload();
    } catch (e) { setError(e instanceof Error ? e.message : "Action failed."); }
    finally { setBusy(false); }
  }
  return <article className="surface control-panel">
    <div className="control-review-heading"><div>
      <span className="control-status-pill" data-state={displayState}>{stateNames[displayState] ?? displayState}</span>
      <h2>{String(match?.home_name || "Home")} {r.home_score}–{r.away_score} {String(match?.away_name || "Away")}</h2>
      <p>{r.author_name ? "Entered by " + r.author_name + " · " : ""}Revision #{r.id}</p>
    </div>{r.base_revision && <span className="control-status-pill">Correction</span>}</div>
    {r.reason && <p className="control-help">{r.reason}</p>}
    <details className="control-advanced"><summary>View player statistics{r.shootout_home !== null ? " and shootout" : ""}</summary>
      {r.extra_home !== null && <p>Extra time: {r.extra_home}–{r.extra_away}</p>}
      {r.shootout_home !== null && <p>Penalty shootout: {r.shootout_home}–{r.shootout_away}</p>}
      <ul>{r.statistics.filter((s) => s.goals || s.assists || s.clean_sheet).map((s) => <li key={s.player}>{String(data.players.find((p) => p.id === s.player)?.name || "Player " + s.player)}: {s.goals} goals, {s.assists} assists{s.clean_sheet ? ", clean sheet" : ""}</li>)}</ul>
      {!r.statistics.some((s) => s.goals || s.assists || s.clean_sheet) && <p className="control-field-hint">No player stats recorded.</p>}
    </details>
    {r.decision_note && <p className="control-help">Review note: {r.decision_note}</p>}
    {r.state === "draft" && r.author === user.id && user.can_submit && <button className="button button-primary" type="button" disabled={busy} onClick={() => action("submit")}>{busy ? "Submitting…" : "Submit for review"}</button>}
    {r.state === "submitted" && user.can_review && (r.author !== user.id || user.can_publish_self) && <div className="control-review-actions">
      <label className="control-field">Review note<input value={note} placeholder="Required if you reject this result" onChange={(e) => setNote(e.target.value)}/></label>
      {confirming ? <div className="control-confirmation">
        <p>This will publish the score and may update the public bracket.</p>
        <div className="control-action-row"><button type="button" className="button" disabled={busy} onClick={() => { setConfirming(false); requestAnimationFrame(() => reviewButton.current?.focus()); }}>Cancel</button><button ref={confirmButton} type="button" className="button button-primary" disabled={busy} onClick={() => action("approve")}>{busy ? "Publishing…" : "Confirm publication"}</button></div>
      </div> : <><button ref={reviewButton} className="button button-primary" type="button" disabled={busy} onClick={() => setConfirming(true)}>Review & publish</button><button className="button" type="button" disabled={busy} onClick={() => note.trim() ? action("reject") : setError("Add a review note before rejecting the result.")}>Reject result</button></>}
    </div>}
    {r.state === "submitted" && r.author === user.id && !user.can_publish_self && <p className="control-help">A different organizer must review this result.</p>}
    {error && <p className="control-alert" role="alert">{error}</p>}
  </article>;
}
function QualificationForm({data,reload}: {data:Data;reload:()=>Promise<void>}) {
  const user=useOrganizer(),[group,setGroup]=useState("A"),[order,setOrder]=useState<number[]>([]),[note,setNote]=useState(""),[error,setError]=useState(""),[busy,setBusy]=useState(false);
  const teams=data.teams.filter((t)=>t.group===group),edition=Number(data.teams[0]?.edition||0);
  async function submit(e:FormEvent){e.preventDefault();setBusy(true);setError("");try{await controlRequest("qualification/","POST",{edition,group,team_order:order,note});setNote("");await reload();}catch(e){setError(e instanceof Error?e.message:"Could not record this decision.");}finally{setBusy(false);}}
  if(!user.can_manage)return null;
  return <details className="surface control-panel control-advanced"><summary>Resolve a complete group tie</summary><p className="control-help">Use this only after every group fixture has an approved result. Teams with different points, goal difference or goals scored keep their earned order.</p><form onSubmit={submit}><label className="control-field">Group<select value={group} onChange={(e)=>{setGroup(e.target.value);setOrder([]);}}><option>A</option><option>B</option></select></label><div className="control-score-inputs">{teams.map((_,i)=><label key={i}>Position {i+1}<select required value={order[i]||""} onChange={(e)=>setOrder(Array.from({length:teams.length},(_,n)=>n===i?Number(e.target.value):order[n]||0))}><option value="">Choose team</option>{teams.map((t)=><option key={t.id} value={t.id}>{String(t.name)}</option>)}</select></label>)}</div><label className="control-field">Reason for the organizer decision<textarea required value={note} onChange={(e)=>setNote(e.target.value)} rows={2}/></label>{error&&<p role="alert" className="control-alert">{error}</p>}<button className="button" disabled={busy}>{busy?"Saving…":"Record decision & update bracket"}</button></form></details>;
}
