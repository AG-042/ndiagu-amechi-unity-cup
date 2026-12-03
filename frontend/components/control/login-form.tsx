"use client";
import { useState, type FormEvent } from "react";
import Link from "next/link";
import { controlRequest } from "../../lib/control-client";
import { Icon } from "../icon";
export function LoginForm() {
  const [error,setError] = useState("");
  const [busy,setBusy] = useState(false);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setBusy(true); setError("");
    const form = new FormData(event.currentTarget);
    try { await controlRequest("login/","POST",{username:form.get("username"),password:form.get("password")}); window.location.replace("/control"); }
    catch (e) { setError(e instanceof Error ? e.message : "Unable to sign in."); setBusy(false); }
  }
  return <main className="control-login"><div className="control-login-card surface"><Link className="control-login-brand" href="/"><span className="brand-symbol"><Icon name="trophy"/></span><strong>NACU Unity Cup</strong></Link><p className="eyebrow">Organizer control</p><h1>Welcome back.</h1><p>Sign in to manage the tournament.</p><form onSubmit={submit}><label htmlFor="username">Username</label><input id="username" name="username" autoComplete="username" required autoFocus maxLength={150}/><label htmlFor="password">Password</label><input id="password" name="password" type="password" autoComplete="current-password" required/>{error && <p className="control-alert" role="alert">{error}</p>}<button className="button button-primary" disabled={busy}>{busy ? "Signing in…" : "Sign in"}</button></form><Link className="text-link" href="/">Back to the tournament</Link></div></main>;
}
