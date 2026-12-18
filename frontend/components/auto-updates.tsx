"use client";
import { useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";

const intervalMs = 8_000;
const maximumDelayMs = 60_000;
type RevisionPayload = { data_revision?: unknown };

export function AutoUpdates({ edition, revision, publicKey }: { edition: string; revision: number; publicKey: string }) {
  const router = useRouter();
  const [busy, startTransition] = useTransition();
  const [connection, setConnection] = useState<"ready" | "offline" | "failed">("ready");
  const [updated, setUpdated] = useState(false);
  const seenContent = useRef(publicKey);
  const currentRevision = useRef(revision);
  const refreshing = useRef(false);

  useEffect(() => { currentRevision.current = revision; }, [revision]);
  useEffect(() => { refreshing.current = busy; }, [busy]);
  useEffect(() => {
    if (seenContent.current === publicKey) return;
    seenContent.current = publicKey;
    setUpdated(true);
    const timeout = window.setTimeout(() => setUpdated(false), 7000);
    return () => window.clearTimeout(timeout);
  }, [publicKey]);

  useEffect(() => {
    const lifetime = new AbortController();
    let timer: number | undefined;
    let checking = false;
    let retryDelay = intervalMs;
    let revisionRouteAvailable = true;
    const encoded = encodeURIComponent(edition);
    function visible() { return document.visibilityState === "visible"; }
    function schedule(delay = intervalMs) {
      window.clearTimeout(timer);
      if (!lifetime.signal.aborted && visible() && navigator.onLine) timer = window.setTimeout(check, delay);
    }
    async function check() {
      if (lifetime.signal.aborted || !visible() || !navigator.onLine || checking) return;
      if (refreshing.current) { schedule(); return; }
      checking = true;
      window.clearTimeout(timer);
      try {
        const options = { cache: "no-store" as const, signal: AbortSignal.any([lifetime.signal, AbortSignal.timeout(6500)]) };
        let response = await fetch(`/api/tournament/${revisionRouteAvailable ? "revision/" : ""}?edition=${encoded}`, options);
        // Frontend may deploy first. Keep the existing read-only route working during rollout.
        if (revisionRouteAvailable && response.status === 404) {
          revisionRouteAvailable = false;
          response = await fetch(`/api/tournament/?edition=${encoded}`, options);
        }
        if (!response.ok) throw new Error("Snapshot unavailable");
        const { data_revision }: RevisionPayload = await response.json();
        if (typeof data_revision !== "number" || !Number.isSafeInteger(data_revision)) throw new Error("Invalid revision");
        if (lifetime.signal.aborted || !navigator.onLine) return;
        setConnection("ready");
        retryDelay = intervalMs;
        if (data_revision !== currentRevision.current) {
          startTransition(() => router.refresh());
        }
      } catch {
        if (!lifetime.signal.aborted && navigator.onLine) setConnection("failed");
        retryDelay = Math.min(maximumDelayMs, retryDelay * 2);
      } finally {
        checking = false;
        schedule(retryDelay);
      }
    }
    function resume() { if (visible()) { retryDelay = intervalMs; void check(); } else window.clearTimeout(timer); }
    function wentOffline() { window.clearTimeout(timer); setConnection("offline"); }
    if (!navigator.onLine) wentOffline();
    else schedule();
    document.addEventListener("visibilitychange", resume);
    window.addEventListener("online", resume);
    window.addEventListener("offline", wentOffline);
    return () => {
      lifetime.abort();
      window.clearTimeout(timer);
      document.removeEventListener("visibilitychange", resume);
      window.removeEventListener("online", resume);
      window.removeEventListener("offline", wentOffline);
    };
  }, [edition, router, startTransition]);

  const message = connection === "offline" ? "Offline · showing last update" :
    connection === "failed" ? "Update check interrupted · retrying" :
    updated ? "Tournament updated just now" : "Auto-updates on";
  return <div className="matchday-update-strip">
    <span className="matchday-update-badge" data-state={connection !== "ready" ? "paused" : updated ? "updated" : "ready"} role="status">
      <span aria-hidden="true" className="matchday-update-dot"/>{message}
    </span>
  </div>;
}
