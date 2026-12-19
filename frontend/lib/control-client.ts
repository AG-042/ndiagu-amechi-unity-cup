"use client";
export type Organizer = { id: number; username: string; can_manage: boolean; can_publish_self: boolean; can_submit: boolean; can_review: boolean; can_publish_live?: boolean };
export class ControlRequestError extends Error {
  constructor(message: string, public readonly status: number) { super(message); }
}
function errorText(value: unknown): string {
  if (typeof value === "string") return value;
  if (Array.isArray(value)) return value.map(errorText).join(" ");
  if (value && typeof value === "object") return Object.entries(value).map(([key, val]) => `${key === "detail" || key === "__all__" ? "" : `${key.replaceAll("_", " ")}: `}${errorText(val)}`).join(" ");
  return "The request could not be completed.";
}
export async function controlRequest<T>(path: string, method = "GET", body?: unknown): Promise<T> {
  const headers: Record<string,string> = { Accept: "application/json" };
  if (method !== "GET") {
    const csrf = await fetch("/api/v1/staff/csrf", { cache: "no-store", credentials: "same-origin" });
    if (!csrf.ok) throw new Error("Unable to connect. Please try again.");
    headers["X-CSRFToken"] = (await csrf.json()).csrfToken;
    headers["Content-Type"] = "application/json";
  }
  const response = await fetch(`/api/v1/staff/${path.replace(/\/$/, "")}`, { method, headers, cache: "no-store", credentials: "same-origin", body: body === undefined ? undefined : JSON.stringify(body) });
  const data = await response.json().catch(() => null);
  if (!response.ok) {
    if (response.status === 403 && String(data?.detail ?? "").includes("CSRF")) throw new Error("Reload the page and try again to refresh your session.");
    throw new ControlRequestError(errorText(data), response.status);
  }
  return data as T;
}
