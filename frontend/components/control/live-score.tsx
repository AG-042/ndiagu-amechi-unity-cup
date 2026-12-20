"use client";
import { useRef, useState, type FormEvent } from "react";
import { ControlRequestError, controlRequest } from "../../lib/control-client";
import type { Item } from "./workspace";
import { contributionSides, contributionText, parseContributions, type LiveAssist, type LiveContributions, type LiveScorer } from "../../lib/live-contributions";

function validScore(value: unknown): value is [number, number] {
  return Array.isArray(value) && value.length === 2 && value.every((n) => Number.isSafeInteger(n) && n >= 0 && n <= 32767);
}
export function staffLiveScore(match: Item) {
  return match.is_live === true && !match.approved_revision && validScore(match.live_score) ? match.live_score : null;
}
function matchLabel(match: Item) { return `${String(match.home_name)} vs ${String(match.away_name)}`; }

export function LiveScorePanel({ matches, editions, reload, onRecordFinal }: {
  matches: Item[]; editions: Item[]; reload: () => Promise<void>; onRecordFinal: (matchId: number) => void;
}) {
  const [selected, setSelected] = useState(0);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const pending = useRef(false);
  const eligible = matches.filter((m) => m.published === true && !!m.home && !!m.away &&
    m.status === "scheduled" && !m.approved_revision &&
    editions.some((e) => e.id === m.edition && e.published === true) &&
    Number.isSafeInteger(m.version) && Number.isSafeInteger(m.live_version));
  const active = eligible.find((m) => staffLiveScore(m) !== null);
  const match = active ?? eligible.find((m) => m.id === selected);
  const live = match ? staffLiveScore(match) : null;

  async function send(action: "start" | "score", score?: [number, number], names?: LiveContributions) {
    if (!match || pending.current || (action === "score" && (!live || !validScore(score))) || (action === "start" && active)) return;
    pending.current = true;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await controlRequest<Item>(`matches/${match.id}/live/`, "POST", {
        action, match_version: match.version, live_version: match.live_version,
        ...(score ? { home_score: score[0], away_score: score[1], ...names } : {}),
      });
      setNotice(action === "start" ? "The match is live on the public site." : "Live score updated.");
      await reload();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not update the live scoreboard.");
      if (e instanceof ControlRequestError && e.status === 409) await reload();
    } finally {
      pending.current = false;
      setBusy(false);
    }
  }

  return <section className="surface control-panel control-live-panel" aria-labelledby="control-live-title">
    <div className="control-review-heading"><div>
      <h2 id="control-live-title">Live scoreboard</h2>
      <p>Updates go to the public scoreboard, not the standings. Publish the final result separately.</p>
    </div>{live && <span className="control-status-pill control-live-pill">Live</span>}</div>
    {match && live ?
      <LiveScoreForm key={`${match.id}-${match.live_version}`} match={match} score={live} busy={busy}
        onSave={(score, names) => send("score", score, names)} onRecordFinal={() => onRecordFinal(match.id)}/>
      : eligible.length ? <div className="control-live-start">
        <label className="control-field">Fixture to start
          <select value={match ? match.id : ""} onChange={(e) => { setSelected(Number(e.target.value)); setError(""); setNotice(""); }} disabled={busy}>
            <option value="">Select a published fixture</option>
            {eligible.map((m) => <option key={m.id} value={m.id}>{matchLabel(m)}</option>)}
          </select>
        </label>
        <button type="button" className="button button-primary" disabled={!match || busy} onClick={() => void send("start")}>{busy ? "Starting…" : "Start match publicly"}</button>
      </div> : <p className="control-help">No published fixtures with both teams assigned are available to start.</p>}
    {notice && <p className="control-success" role="status">{notice}</p>}
    {error && <p className="control-alert" role="alert">{error}</p>}
  </section>;
}

function LiveScoreForm({ match, score, busy, onSave, onRecordFinal }: {
  match: Item; score: [number, number]; busy: boolean; onSave: (score: [number, number], names?: LiveContributions) => Promise<void>; onRecordFinal: () => void;
}) {
  const [home, setHome] = useState(String(score[0]));
  const [away, setAway] = useState(String(score[1]));
  const values: [number, number] = [Number(home), Number(away)];
  const supported = Array.isArray(match.live_scorers) && Array.isArray(match.live_assists);
  const savedScorers = contributionText(((match.live_scorers ?? []) as LiveScorer[]).map(({ side, name, goals }) => ({ side, name, count: goals })));
  const savedAssists = contributionText(((match.live_assists ?? []) as LiveAssist[]).map(({ side, name, assists }) => ({ side, name, count: assists })));
  const [scorers, setScorers] = useState(savedScorers);
  const [assists, setAssists] = useState(savedAssists);
  const scorerEdited = contributionSides.some((side) => scorers[side] !== savedScorers[side]);
  const assistEdited = contributionSides.some((side) => assists[side] !== savedAssists[side]);
  const baseValid = home !== "" && away !== "" && validScore(values);
  const goals = parseContributions(scorers, values, "Goals");
  const creators = parseContributions(assists, values, "Assists");
  const hasEntries = [...goals.entries, ...creators.entries].length > 0;
  const dirty = values[0] !== score[0] || values[1] !== score[1] || (supported && (scorerEdited || assistEdited));
  const contributionError = supported && baseValid ? goals.error ?? creators.error : null;
  const valid = baseValid && !contributionError;
  function submit(e: FormEvent) {
    e.preventDefault();
    if (valid && dirty && !busy) void onSave(values, supported ? {
      ...(scorerEdited ? { live_scorers: goals.entries.map(({ side, name, count }) => ({ side, name, goals: count })) } : {}),
      ...(assistEdited ? { live_assists: creators.entries.map(({ side, name, count }) => ({ side, name, assists: count })) } : {}),
    } : undefined);
  }
  return <form onSubmit={submit} className="control-live-form">
    <p className="control-field-hint">Public live score: {score[0]}–{score[1]}</p>
    <fieldset disabled={busy}>
      <legend>{matchLabel(match)}</legend>
      <div className="control-score-inputs">
        <label>{String(match.home_name)} live score<input type="number" inputMode="numeric" min={0} max={32767} step={1} required value={home} onChange={(e) => setHome(e.target.value)}/></label>
        <label>{String(match.away_name)} live score<input type="number" inputMode="numeric" min={0} max={32767} step={1} required value={away} onChange={(e) => setAway(e.target.value)}/></label>
      </div>
    </fieldset>
    {supported && <details className="control-advanced control-live-contributions" open={hasEntries || !!contributionError || undefined}>
      <summary>Scorers &amp; assists (optional)</summary>
      <p className="control-field-hint" id="control-contribution-format">Enter one name per line. Add ×2 after a name for two goals or assists. These names are public during play.</p>
      <div className="control-live-contributions-grid">
        {contributionSides.map((side) => {
          const team = String(side === "home" ? match.home_name : match.away_name);
          return <fieldset key={side} disabled={busy}><legend>{team}</legend>
            <label className="control-field">Scorers for {team}<textarea rows={2} aria-describedby="control-contribution-format" value={scorers[side]} onChange={(e) => setScorers({ ...scorers, [side]: e.target.value })}/></label>
            <label className="control-field">Assists for {team}<textarea rows={2} aria-describedby="control-contribution-format" value={assists[side]} onChange={(e) => setAssists({ ...assists, [side]: e.target.value })}/></label>
          </fieldset>;
        })}
      </div>
    </details>}
    {contributionError && <p className="control-alert" role="alert">{contributionError}</p>}
    <div className="control-action-row">
      <button type="submit" className="button button-primary" disabled={!valid || !dirty || busy}>{busy ? "Updating…" : "Update live score"}</button>
      <button type="button" className="button" disabled={busy || dirty || !valid} onClick={onRecordFinal}>Record final result</button>
    </div>
    {(!valid || dirty) && <p className="control-field-hint">Save your live score changes before opening the final result form.</p>}
  </form>;
}
