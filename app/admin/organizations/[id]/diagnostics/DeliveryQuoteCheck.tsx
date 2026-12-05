"use client";
import { useState, type FormEvent } from "react";

type Step = { key: string; title: string; state: "ok" | "problem" | "warning" | "info"; detail: string; fix?: string };
type Result = { quote: { allowed: boolean; fee: number; area: string | null; reason: string | null }; steps: Step[]; summary: string };
const BADGE: Record<Step["state"], [string, string]> = {
  problem: ["Blocks delivery", "border-red-300 bg-red-50 text-red-800"],
  warning: ["Check this", "border-amber-300 bg-amber-50 text-amber-900"],
  info: ["Note", "border-slate-200 bg-slate-50 text-slate-700"],
  ok: ["OK", "border-emerald-200 bg-emerald-50 text-emerald-800"],
};

// Prices one address with the same function checkout uses.
export default function DeliveryQuoteCheck({ organizationId }: { organizationId: string }) {
  const [address, setAddress] = useState(""), [result, setResult] = useState<Result | null>(null), [busy, setBusy] = useState(false), [error, setError] = useState("");
  async function check(e: FormEvent) {
    e.preventDefault(); setBusy(true); setError(""); setResult(null);
    try {
      const r = await fetch("/api/admin/organizations/" + encodeURIComponent(organizationId) + "/diagnostics/delivery", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ address }) }), b = await r.json();
      if (!r.ok) throw Error(b.error || "Unable to check delivery.");
      setResult(b);
    } catch (err) { setError(err instanceof Error ? err.message : "Unable to check delivery."); } finally { setBusy(false); }
  }
  return <section className="platform-panel" aria-labelledby="delivery-check-title">
    <div className="platform-panel-title"><div><p>REPAIR TOOL</p><h2 id="delivery-check-title">Why is the delivery price wrong?</h2></div></div>
    <p className="text-sm text-slate-600">Enter the address the customer typed at checkout. This prices it with the tenant&apos;s saved delivery settings, exactly as checkout does. Read-only; the address is not stored.</p>
    <form onSubmit={check} className="mt-3 flex flex-col gap-3 sm:flex-row sm:items-end">
      <label className="flex-1 text-sm font-semibold text-slate-700">Delivery address<input value={address} onChange={(e) => setAddress(e.target.value)} maxLength={500} required placeholder="12 Main St, Syracuse, NY 13212" autoComplete="off" className="mt-1 w-full rounded-lg border px-3 py-2 font-normal" /></label>
      <button type="submit" disabled={busy || !address.trim()} className="rounded-lg bg-blue-700 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">{busy ? "Checking…" : "Check price"}</button>
    </form>
    {error && <p role="alert" className="mt-3 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800">{error}</p>}
    {result && <div className="mt-4 space-y-2" aria-live="polite">
      <p className={"rounded-xl border p-3 text-sm font-semibold " + (result.quote.allowed ? "border-emerald-300 bg-emerald-50 text-emerald-900" : "border-red-300 bg-red-50 text-red-900")}>{result.summary}</p>
      <ol className="space-y-2">{result.steps.map((s) => { const [label, cls] = BADGE[s.state]; return <li key={s.key} className="rounded-xl border bg-white p-3"><div className="flex flex-wrap items-center justify-between gap-2"><b className="text-slate-900">{s.title}</b><span className={"rounded-full border px-2.5 py-0.5 text-xs font-semibold " + cls}>{label}</span></div><p className="mt-1 text-sm text-slate-700">{s.detail}</p>{s.fix && <p className="mt-1 text-sm text-slate-600"><span className="font-semibold">Fix:</span> {s.fix}</p>}</li>; })}</ol>
    </div>}
  </section>;
}
