"use client";
import { useState, type FormEvent } from "react";

type Step = { key: string; group: string; title: string; state: "ok" | "problem" | "warning" | "info"; detail: string; fix?: string };
type Result = { orderNumber: string; steps: Step[]; payments: { amount: number; type: string; method: string; createdAt: string }[]; messages: { channel: string; automationType: string | null; status: string; providerError: string | null; createdAt: string; to: string }[]; customer: { email: string; phone: string } };
const BADGE: Record<Step["state"], [string, string]> = {
  problem: ["Problem", "border-red-300 bg-red-50 text-red-800"],
  warning: ["Check this", "border-amber-300 bg-amber-50 text-amber-900"],
  info: ["Note", "border-slate-200 bg-slate-50 text-slate-700"],
  ok: ["OK", "border-emerald-200 bg-emerald-50 text-emerald-800"],
};
const money = (n: number) => "$" + n.toFixed(2);
const when = (iso: string) => new Date(iso).toLocaleString();

// Explains one order: totals, payments, agreement and automatic messages.
export default function OrderLookupCheck({ organizationId }: { organizationId: string }) {
  const [order, setOrder] = useState(""), [result, setResult] = useState<Result | null>(null), [busy, setBusy] = useState(false), [error, setError] = useState("");
  async function check(e: FormEvent) {
    e.preventDefault(); setBusy(true); setError(""); setResult(null);
    try {
      const r = await fetch("/api/admin/organizations/" + encodeURIComponent(organizationId) + "/diagnostics/order?order=" + encodeURIComponent(order.trim()), { cache: "no-store" }), b = await r.json();
      if (!r.ok) throw Error(b.error || "Unable to look up the order.");
      setResult(b);
    } catch (err) { setError(err instanceof Error ? err.message : "Unable to look up the order."); } finally { setBusy(false); }
  }
  const groups = result ? [...new Set(result.steps.map((s) => s.group))] : [];
  return <section className="platform-panel" aria-labelledby="order-check-title">
    <div className="platform-panel-title"><div><p>REPAIR TOOL</p><h2 id="order-check-title">What happened with this order?</h2></div></div>
    <p className="text-sm text-slate-600">For &quot;my customer never got the confirmation&quot;, &quot;the total is wrong&quot; or &quot;the balance is off&quot;. Shows the totals, payments, agreement and every automatic message with the reason it did or did not go out. Read-only; contact details are masked.</p>
    <form onSubmit={check} className="mt-3 flex flex-col gap-3 sm:flex-row sm:items-end">
      <label className="flex-1 text-sm font-semibold text-slate-700">Order number<input value={order} onChange={(e) => setOrder(e.target.value)} maxLength={60} required placeholder="ORD-…" autoComplete="off" className="mt-1 w-full rounded-lg border px-3 py-2 font-mono font-normal" /></label>
      <button type="submit" disabled={busy || order.trim().length < 3} className="rounded-lg bg-blue-700 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">{busy ? "Looking up…" : "Look up order"}</button>
    </form>
    {error && <p role="alert" className="mt-3 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800">{error}</p>}
    {result && <div className="mt-4 space-y-4" aria-live="polite">
      <p className="text-sm text-slate-600">Order <b className="font-mono">{result.orderNumber}</b>{result.customer.email ? " · email " + result.customer.email : ""}{result.customer.phone ? " · phone " + result.customer.phone : ""}</p>
      {groups.map((g) => <div key={g}><h3 className="mb-2 text-xs font-bold uppercase tracking-wide text-slate-500">{g}</h3><ol className="space-y-2">{result.steps.filter((s) => s.group === g).map((s) => { const [label, cls] = BADGE[s.state]; return <li key={s.key} className="rounded-xl border bg-white p-3"><div className="flex flex-wrap items-center justify-between gap-2"><b className="text-slate-900">{s.title}</b><span className={"rounded-full border px-2.5 py-0.5 text-xs font-semibold " + cls}>{label}</span></div><p className="mt-1 text-sm text-slate-700">{s.detail}</p>{s.fix && <p className="mt-1 text-sm text-slate-600"><span className="font-semibold">Fix:</span> {s.fix}</p>}</li>; })}</ol></div>)}
      {result.payments.length > 0 && <div className="overflow-x-auto rounded-xl border bg-white"><table className="w-full text-left text-sm"><caption className="p-3 text-left text-xs font-bold uppercase tracking-wide text-slate-500">Payments</caption><thead className="bg-slate-50 text-xs text-slate-500"><tr><th className="px-3 py-2">Date</th><th className="px-3 py-2">Amount</th><th className="px-3 py-2">Type</th><th className="px-3 py-2">Method</th></tr></thead><tbody>{result.payments.map((p, i) => <tr key={i} className="border-t"><td className="px-3 py-2">{when(p.createdAt)}</td><td className="px-3 py-2">{money(p.amount)}</td><td className="px-3 py-2">{p.type}</td><td className="px-3 py-2">{p.method}</td></tr>)}</tbody></table></div>}
      {result.messages.length > 0 && <div className="overflow-x-auto rounded-xl border bg-white"><table className="w-full text-left text-sm"><caption className="p-3 text-left text-xs font-bold uppercase tracking-wide text-slate-500">Messages to this customer since the order</caption><thead className="bg-slate-50 text-xs text-slate-500"><tr><th className="px-3 py-2">When</th><th className="px-3 py-2">Type</th><th className="px-3 py-2">To</th><th className="px-3 py-2">Status</th></tr></thead><tbody>{result.messages.map((m, i) => <tr key={i} className="border-t"><td className="px-3 py-2">{when(m.createdAt)}</td><td className="px-3 py-2">{m.channel}{m.automationType ? " · " + m.automationType.replaceAll("_", " ") : ""}</td><td className="px-3 py-2">{m.to}</td><td className="px-3 py-2">{m.status}{m.providerError ? " — " + m.providerError : ""}</td></tr>)}</tbody></table></div>}
    </div>}
  </section>;
}
