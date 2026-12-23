"use client";

import { Analytics, type BeforeSendEvent } from "@vercel/analytics/next";

function publicPageOnly(event: BeforeSendEvent): BeforeSendEvent | null {
  const url = new URL(event.url);
  if (event.type !== "pageview" || (url.pathname !== "/" && !url.pathname.startsWith("/editions/"))) {
    return null;
  }
  // Keep visitor reporting focused on public pages, without query strings.
  url.search = "";
  url.hash = "";
  return { ...event, url: url.toString() };
}

export function PublicAnalytics() {
  return <Analytics beforeSend={publicPageOnly} />;
}
