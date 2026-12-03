"use client";
import { useState } from "react";
import type { Cup, Metric } from "../lib/tournament";
import { Icon, type IconName } from "./icon";

const metrics: { key: Metric; icon: IconName; label: string }[] = [
  { key: "goals", icon: "ball", label: "Goals" },
  { key: "assists", icon: "target", label: "Assists" },
  { key: "clean_sheets", icon: "shield", label: "Clean sheets" },
];
export function Leaderboard({ leaders }: { leaders: Cup["leaders"] }) {
  const [metric, setMetric] = useState<Metric>("goals");
  return <>
    <div className="metric-controls" role="group" aria-label="Player statistic">{metrics.map(({ key, icon, label }) => <button type="button" key={key} aria-pressed={metric === key} onClick={() => setMetric(key)}><Icon name={icon}/>{label}</button>)}</div>
    {leaders[metric].length ? <ol className="leader-list">{leaders[metric].map((leader, i) => <li key={leader.id}><span className="leader-rank" aria-hidden="true">{i + 1}</span><span className="player-avatar" aria-hidden="true"><Icon name="users"/></span><div><strong>{leader.name}</strong><span className="muted">{leader.team}</span></div><strong className="leader-total">{leader.total}<span className="sr-only"> {metric.replaceAll("_", " ")}</span></strong></li>)}</ol> : <div className="empty"><Icon name="users"/><p>No {metric.replaceAll("_", " ")} published yet.</p></div>}
    <p className="leader-note">Recorded player statistics · definitions pending</p>
  </>;
}
