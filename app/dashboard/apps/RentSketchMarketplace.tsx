"use client";
import { useEffect, useState } from "react";
import Link from "next/link";

type State = "not_enabled" | "not_configured" | "missing" | "provisioned" | "active" | "canceled" | "unavailable";
type Status = { state: State; canCreate: boolean; supportView?: boolean };
const messages: Record<State, [string, string]> = {
  not_enabled: ["Setup not enabled", "The platform must enable workspace setup for your business. You can still preview the public demo."],
  not_configured: ["Connection not configured", "The platform connection is not ready. Contact support; no workspace was activated."],
  missing: ["No workspace found", "A business owner can request a locked workspace when the connection, business contact and issued website address are ready."],
  provisioned: ["Workspace provisioned", "RentSketch reports a locked workspace. No paid add-on or public website integration has been activated by this setup."],
  active: ["Active at RentSketch", "The provider reports an active workspace. CRM billing and website publishing are not verified by this screen."],
  canceled: ["Workspace canceled", "Contact support before restarting setup. This screen will not reactivate an existing workspace."],
  unavailable: ["Connection unverified", "RentSketch did not return a verifiable status. Refresh before making another request."],
};

export default function RentSketchMarketplace() {
  const [status, setStatus] = useState<Status | null>(null);
  const [confirmed, setConfirmed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function refresh() {
    setBusy(true); setError(""); setConfirmed(false);
    try {
      const r = await fetch("/api/apps/rentsketch", { cache: "no-store" });
      const b = await r.json();
      if (!r.ok || !(b.state in messages)) throw Error("Unable to verify workspace status.");
      setStatus(b);
    } catch { setStatus(null); setError("Unable to verify workspace status. Try again."); }
    finally { setBusy(false); }
  }
  useEffect(() => { void refresh(); }, []);

  async function requestSetup() {
    if (!confirmed || !status?.canCreate || busy) return;
    setBusy(true); setError(""); setConfirmed(false);
    try {
      const r = await fetch("/api/apps/rentsketch", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ confirm: "CREATE_LOCKED_WORKSPACE" }) });
      const b = await r.json();
      if (b.state && b.state in messages) setStatus({ ...b, canCreate: false });
      else setStatus(null);
      if (!r.ok) setError(b.error || "Setup could not be verified. Refresh status before retrying.");
    } catch { setStatus(null); setError("Setup could not be verified. Refresh status before retrying."); }
    finally { setBusy(false); }
  }

  return <div className="friendly-admin-page is-wide space-y-5">
    <header><p className="text-xs font-bold uppercase tracking-widest text-green-700">Business integrations</p><h1 className="mt-1 text-2xl font-bold text-slate-900">Apps &amp; Add-ons</h1><p className="mt-2 text-sm text-slate-600">Review optional tools for your rental business. Only verified capabilities are shown as available.</p></header>
    <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
      <div className="bg-gradient-to-br from-[#173e2c] to-[#2b6a42] p-5 text-white sm:p-7">
        <p className="text-xs font-bold uppercase tracking-widest text-green-100">Event planning</p><h2 className="mt-2 text-2xl font-bold">RentSketch</h2><p className="mt-2 max-w-xl text-sm leading-6 text-green-50">Explore a visual event planner for tents, tables, chairs and rental layouts.</p>
        <a className="mt-4 inline-flex rounded-lg bg-white px-4 py-2.5 text-sm font-bold text-green-900" href="https://rentsketch.com/demo/" target="_blank" rel="noopener noreferrer">Preview public demo</a>
      </div>
      <div className="space-y-4 p-5 sm:p-7">
        <div className="flex flex-wrap items-center justify-between gap-3"><h3 className="font-bold text-slate-900">Your workspace</h3><button type="button" onClick={() => void refresh()} disabled={busy} className="rounded border border-slate-300 px-3 py-2 text-sm font-semibold disabled:opacity-50">{busy ? "Checking…" : "Refresh status"}</button></div>
        {status ? <div role="status" className="rounded-lg border border-slate-200 bg-slate-50 p-4"><p className="font-bold">{messages[status.state][0]}</p><p className="mt-1 text-sm leading-6 text-slate-600">{messages[status.state][1]}</p></div> : <p role="status" className="text-sm text-slate-500">{busy ? "Checking workspace status…" : "Workspace status is not verified."}</p>}
        {error && <p role="alert" className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800">{error}</p>}
        {status?.supportView && <p className="text-sm text-slate-600">Platform support view is read-only.</p>}
        {status?.canCreate && <div className="space-y-3 rounded-lg border border-green-200 p-4"><label className="flex items-start gap-2 text-sm"><input className="mt-1" type="checkbox" checked={confirmed} onChange={e => setConfirmed(e.target.checked)} /><span>I authorize RentSketch to receive my business name, contact email and issued website address to create a locked workspace. No subscription or charge is started.</span></label><button type="button" onClick={() => void requestSetup()} disabled={!confirmed || busy} className="rounded-lg bg-[#1f6b35] px-4 py-2.5 text-sm font-bold text-white disabled:opacity-50">Create locked workspace</button></div>}
        <div className="border-t pt-3 text-sm text-slate-600">Paid activation, customer-facing embedding and recurring add-on billing are not enabled by this release. <Link href="/dashboard/help" className="font-semibold text-green-800 underline">Contact support</Link> for assistance.</div>
      </div>
    </section>
  </div>;
}
