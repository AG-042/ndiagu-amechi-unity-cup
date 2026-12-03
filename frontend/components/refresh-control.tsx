"use client";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Icon } from "./icon";

export function RefreshControl({ edition, retry = false }: { edition?: string; retry?: boolean }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [fetching, setFetching] = useState(false);
  const [failed, setFailed] = useState(false);
  async function refresh() {
    setFetching(true); setFailed(false);
    try {
      const query = edition ? `?edition=${encodeURIComponent(edition)}` : "";
      const response = await fetch(`/api/tournament/${query}`, { cache: "no-store", signal: AbortSignal.timeout(8000) });
      if (!response.ok) throw new Error("Unavailable");
      startTransition(() => router.refresh());
    } catch { setFailed(true); }
    finally { setFetching(false); }
  }
  return <div className="refresh-control"><button type="button" className="button" onClick={refresh} disabled={fetching || pending}><Icon name="refresh" className={fetching || pending ? "is-refreshing" : ""}/>{fetching || pending ? "Refreshing…" : retry ? "Try again" : "Refresh data"}</button><span role="status">{failed ? "Refresh failed. Please try again. The displayed data has been kept." : ""}</span></div>;
}
