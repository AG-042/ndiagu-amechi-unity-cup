"use client";
import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { nextWatMidnight } from "../lib/tournament";

export function MatchdayRollover({ renderedAt }: { renderedAt: number }) {
  const router = useRouter();
  useEffect(() => {
    const boundary = nextWatMidnight(renderedAt);
    let timer: number | undefined;
    function schedule() {
      window.clearTimeout(timer);
      if (document.visibilityState !== "visible" || !navigator.onLine) return;
      const left = boundary - Date.now();
      if (left > 0) {
        timer = window.setTimeout(schedule, left);
      } else {
        // The featured match can change at midnight even if no DB record changed.
        router.refresh();
        timer = window.setTimeout(schedule, 8000);
      }
    }
    schedule();
    document.addEventListener("visibilitychange", schedule);
    window.addEventListener("online", schedule);
    window.addEventListener("pageshow", schedule);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener("visibilitychange", schedule);
      window.removeEventListener("online", schedule);
      window.removeEventListener("pageshow", schedule);
    };
  }, [renderedAt, router]);
  return null;
}
