import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getPublicEdition, getPublicRoster } from "../../../../../lib/api";
import { Icon } from "../../../../../components/icon";
import { TeamIdentity } from "../../../../../components/match-ui";
import { DataFooter, DataUnavailable, DemoNotice, EmptyState } from "../../../../../components/overview";
import { PageShell } from "../../../../../components/page-shell";

export const dynamic = "force-dynamic";
type Params = Promise<{ slug: string; teamId: string }>;

function parseTeamId(value: string) {
  if (!/^[1-9]\d*$/.test(value)) notFound();
  const id = Number(value);
  if (!Number.isSafeInteger(id)) notFound();
  return id;
}

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const { slug, teamId } = await params;
  const id = parseTeamId(teamId);
  const data = await getPublicEdition(slug);
  const team = data?.teams?.find((entry) => entry.id === id);
  return { title: team ? `${team.name} squad | NAUC Unity Cup` : "Team squad | NAUC Unity Cup" };
}

export default async function TeamRosterPage({ params }: { params: Params }) {
  const { slug, teamId } = await params;
  const id = parseTeamId(teamId);
  const data = await getPublicEdition(slug);
  if (!data) return <PageShell data={null} slug={slug}><div className="page-heading"><h1>Team squad</h1></div><DataUnavailable edition={slug === "current" ? undefined : slug}/></PageShell>;
  const team = data.teams?.find((entry) => entry.id === id);
  if (!team) notFound();
  const roster = await getPublicRoster(data.slug, team.id);
  const players = roster?.slice().sort((a, b) => a.name.localeCompare(b.name) || a.id - b.id);
  const base = `/editions/${encodeURIComponent(data.slug)}`;
  return <PageShell data={data} slug={slug} roster={{ teamId: team.id, players: roster }}>
    <div className="page-heading roster-heading">
      <div><p className="eyebrow">{data.name} · Group {team.group}</p><h1><TeamIdentity name={team.name}/></h1>{team.sponsor && <p className="page-description">Sponsor: {team.sponsor}</p>}</div>
      <div className="roster-actions"><Link className="button" href={`${base}/matches?view=fixtures&team=${encodeURIComponent(team.name)}`}><Icon name="calendar"/>Team fixtures</Link><Link className="text-link" href={`${base}/teams`}>All teams</Link></div>
    </div>
    <DemoNotice data={data}/>
    <section className="team-group surface" aria-labelledby="registered-players">
      <header className="team-group-header"><h2 id="registered-players">Registered players</h2>{players && <span>{players.length} {players.length === 1 ? "player" : "players"}</span>}</header>
      {!players ? <EmptyState>The squad is temporarily unavailable. Try refreshing in a moment.</EmptyState> : players.length ?
        <ul className="team-page-list" role="list">{players.map((player) => <li className="roster-player" key={player.id}><strong>{player.name}</strong>{player.is_keeper && <span className="badge badge-muted">Goalkeeper</span>}</li>)}</ul>
        : <EmptyState>No players have been published for this team yet.</EmptyState>}
    </section>
    <DataFooter data={data} now={Date.now()}/>
  </PageShell>;
}
