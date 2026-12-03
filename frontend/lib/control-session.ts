import "server-only";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import type { Organizer } from "./control-client";
export async function requireOrganizer(): Promise<Organizer | null> {
  const session = (await cookies()).get("sessionid");
  if (!session) redirect("/control/login");
  let response: Response;
  try {
    response = await fetch(new URL("/api/v1/staff/session/", process.env.DJANGO_API_ORIGIN ?? "http://127.0.0.1:8000"), {
      headers: { Cookie: `sessionid=${session.value}` }, cache: "no-store", signal: AbortSignal.timeout(8000),
    });
  } catch { return null; }
  if (response.status === 401 || response.status === 403) redirect("/control/login");
  if (!response.ok) return null;
  return response.json();
}
