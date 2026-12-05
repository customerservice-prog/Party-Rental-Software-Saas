"use client";
import { useEffect, useState, type FormEvent } from "react";

type Item = { id: string; name: string; quantity: number; status: string };
type Step = { key: string; title: string; state: "ok" | "problem" | "warning" | "info"; detail: string; fix?: string };
type Order = { orderNumber: string; status: string; eventDate: string; eventEndDate: string | null; quantity: number; holdEndsAt: string | null };
type Result = { steps: Step[]; available: number; requested: number; bookableOnline: boolean; bookableByStaff: boolean; summary: string; orders: Order[] };

const BADGE: Record<Step["state"], [string, string]> = {
  problem: ["Blocks booking", "border-red-300 bg-red-50 text-red-800"],
  warning: ["Check this", "border-amber-300 bg-amber-50 text-amber-900"],
  info: ["Note", "border-slate-200 bg-slate-50 text-slate-700"],
  ok: ["OK", "border-emerald-200 bg-emerald-50 text-emerald-800"],
};
const day = (iso: string) => new Date(iso).toLocaleDateString(undefined, { timeZone: "UTC" });
const today = () => new Date().toISOString().slice(0, 10);

// Explains one item on one date with the same rules checkout applies.
export default function ItemAvailabilityCheck({ organizationId }: { organizationId: string }) {
  const base = "/api/admin/organizations/" + encodeURIComponent(organizationId) + "/diagnostics/availability";
  const [items, setItems] = useState<Item[] | null>(null);
  const [itemId, setItemId] = useState(""), [start, setStart] = useState(today()), [end, setEnd] = useState(""), [quantity, setQuantity] = useState(1);
  const [result, setResult] = useState<Result | null>(null), [busy, setBusy] = useState(false), [error, setError] = useState("");

  useEffect(() => {
    fetch(base, { cache: "no-store" }).then((r) => r.json()).then((b) => { setItems(b.items || []); if (b.items?.[0]) setItemId(b.items[0].id); }).catch(() => setItems([]));
  }, [base]);

  async function check(e: FormEvent) {
    e.preventDefault(); setBusy(true); setError(""); setResult(null);
    try {
      const q = new URLSearchParams({ itemId, start, quantity: String(quantity) }); if (end) q.set("end", end);
      const r = await fetch(base + "?" + q.toString(), { cache: "no-store" }), b = await r.json();
      if (!r.ok) throw Error(b.error || "Unable to check this item.");
      setResult(b);
    } catch (err) { setError(err instanceof Error ? err.message : "Unable to check this item."); } finally { setBusy(false); }
  }

  return <section className="platform-panel" aria-labelledby="item-check-title">
    <div className="platform-panel-title"><div><p>REPAIR TOOL</p><h2 id="item-check-title">Why is an item unavailable?</h2></div></div>
    <p className="text-sm text-slate-600">Pick an item and the customer&apos;s date. This walks every rule checkout applies and shows exactly what is blocking it. Read-only; nothing is changed.</p>
    {items && !items.length ? <p className="mt-3 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">This tenant has no rental items yet, so there is nothing to check. Add inventory first.</p> :
    <form onSubmit={check} className="mt-3 grid gap-3 sm:grid-cols-[minmax(0,2fr)_repeat(3,minmax(0,1fr))_auto] sm:items-end">
      <label className="text-sm font-semibold text-slate-700">Item<select value={itemId} onChange={(e) => setItemId(e.target.value)} disabled={!items} className="mt-1 w-full rounded-lg border px-3 py-2 font-normal">{(items || []).map((i) => <option key={i.id} value={i.id}>{i.name} (qty {i.quantity}{i.status !== "available" ? ", " + i.status.replaceAll("_", " ") : ""})</option>)}</select></label>
      <label className="text-sm font-semibold text-slate-700">Event date<input type="date" required value={start} onChange={(e) => setStart(e.target.value)} className="mt-1 w-full rounded-lg border px-3 py-2 font-normal" /></label>
      <label className="text-sm font-semibold text-slate-700">End date <span className="font-normal text-slate-400">(optional)</span><input type="date" value={end} min={start} onChange={(e) => setEnd(e.target.value)} className="mt-1 w-full rounded-lg border px-3 py-2 font-normal" /></label>
      <label className="text-sm font-semibold text-slate-700">Quantity<input type="number" min={1} max={1000} value={quantity} onChange={(e) => setQuantity(Math.max(1, Number(e.target.value) || 1))} className="mt-1 w-full rounded-lg border px-3 py-2 font-normal" /></label>
      <button type="submit" disabled={busy || !itemId} className="rounded-lg bg-blue-700 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">{busy ? "Checking…" : "Check"}</button>
    </form>}
    {error && <p role="alert" className="mt-3 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800">{error}</p>}
    {result && <div className="mt-4 space-y-3" aria-live="polite">
      <p className={"rounded-xl border p-3 text-sm font-semibold " + (result.bookableOnline ? "border-emerald-300 bg-emerald-50 text-emerald-900" : result.bookableByStaff ? "border-amber-300 bg-amber-50 text-amber-900" : "border-red-300 bg-red-50 text-red-900")}>{result.summary}</p>
      <ol className="space-y-2">{result.steps.map((s) => { const [label, cls] = BADGE[s.state]; return <li key={s.key} className="rounded-xl border bg-white p-3"><div className="flex flex-wrap items-center justify-between gap-2"><b className="text-slate-900">{s.title}</b><span className={"rounded-full border px-2.5 py-0.5 text-xs font-semibold " + cls}>{label}</span></div><p className="mt-1 text-sm text-slate-700">{s.detail}</p>{s.fix && <p className="mt-1 text-sm text-slate-600"><span className="font-semibold">Fix:</span> {s.fix}</p>}</li>; })}</ol>
      {result.orders.length > 0 && <div className="overflow-x-auto rounded-xl border bg-white"><table className="w-full text-left text-sm"><caption className="p-3 text-left text-xs font-bold uppercase tracking-wide text-slate-500">Overlapping orders</caption><thead className="bg-slate-50 text-xs text-slate-500"><tr><th className="px-3 py-2">Order</th><th className="px-3 py-2">Dates</th><th className="px-3 py-2">Status</th><th className="px-3 py-2">Qty</th></tr></thead><tbody>{result.orders.map((o) => <tr key={o.orderNumber + o.eventDate} className="border-t"><td className="px-3 py-2 font-mono text-xs">{o.orderNumber}</td><td className="px-3 py-2">{day(o.eventDate)}{o.eventEndDate && o.eventEndDate !== o.eventDate ? " – " + day(o.eventEndDate) : ""}</td><td className="px-3 py-2">{o.status}{o.holdEndsAt ? " · hold ends " + new Date(o.holdEndsAt).toLocaleTimeString() : ""}</td><td className="px-3 py-2">{o.quantity}</td></tr>)}</tbody></table></div>}
    </div>}
  </section>;
}
