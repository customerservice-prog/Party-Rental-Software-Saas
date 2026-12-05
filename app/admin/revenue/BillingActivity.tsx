"use client";
import { useEffect, useState } from "react";

type Org = { id: string; name: string };
type Row = { id: string; customer: string | null; organizationId?: string | null; at?: number | null };
type Data = {
  configured: boolean; problem?: string | null; mode?: "live" | "test"; error?: string; truncated?: { charges: boolean; subscriptions: boolean };
  balance?: { available: number; pending: number }; customers?: Record<string, Org>;
  payments?: { succeededCount: number; succeededCents: number; failedCount: number; failedCents: number; failures: { id: string; amountCents: number; customer: string | null; message: string | null; created: number }[] };
  invoices?: { openCount: number; outstandingCents: number; overdue: number; retrying: number; list: { id: string; number: string | null; customer: string | null; amountRemainingCents: number; dueDate: number | null; attempts: number; nextAttempt: number | null }[] };
  trialsEnding?: Row[]; renewals?: Row[]; cancellations?: { scheduled: Row[]; last30: Row[] };
  refunds?: { count: number; cents: number }; payouts?: { id: string; amountCents: number; status: string; arrival: number; failureCode: string | null }[]; statusCounts?: Record<string, number>;
};
const usd = (c: number) => "$" + (c / 100).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const day = (s: number | null | undefined) => (s ? new Date(s * 1000).toLocaleDateString() : "—");

// Live subscription billing activity from Stripe (platform account only).
export default function BillingActivity() {
  const [d, setD] = useState<Data | null>(null);
  useEffect(() => { fetch("/api/admin/billing/activity", { cache: "no-store" }).then((r) => r.json()).then(setD).catch(() => setD({ configured: true, error: "Could not load billing activity." })); }, []);
  if (!d) return <section className="platform-panel text-sm text-slate-500">Loading Stripe billing activity…</section>;
  if (!d.configured) return <section className="platform-panel" data-testid="billing-activity"><h2 className="text-lg font-bold">Stripe billing activity</h2><p className="mt-1 text-sm text-slate-600">{d.problem ? "Stripe can't be used yet: " + d.problem + "." : "Stripe is not configured on this deployment, so there is no confirmed payment activity to show."} Locally recorded subscription records above are not Stripe-confirmed.</p></section>;
  if (d.error) return <section className="platform-panel" role="alert">{d.error}</section>;
  const name = (c: string | null | undefined) => (c && d.customers?.[c]?.name) || "Unlinked Stripe customer";
  const list = (rows: Row[] | undefined, empty: string) => rows && rows.length ? <ul className="space-y-1 text-sm">{rows.slice(0, 10).map((r) => <li key={r.id} className="flex justify-between gap-2"><span>{name(r.customer)}</span><span className="text-slate-500">{day(r.at)}</span></li>)}</ul> : <p className="text-sm text-slate-500">{empty}</p>;
  return <section className="space-y-4" data-testid="billing-activity">
    <div className="flex flex-wrap items-baseline justify-between gap-2"><h2 className="text-xl font-bold">Stripe billing activity {d.mode === "test" ? <span className="ml-2 rounded-full bg-blue-100 px-2 py-0.5 text-xs text-blue-800">TEST MODE</span> : null}</h2><p className="text-xs text-slate-500">Stripe-confirmed records on the Party Rental CRM account; rental payments settle on merchant accounts and are not included.</p></div>
    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
      {[["Successful payments · 30 days", usd(d.payments!.succeededCents), d.payments!.succeededCount + " charges"], ["Failed payments · 30 days", String(d.payments!.failedCount), usd(d.payments!.failedCents) + " attempted"], ["Outstanding invoices", usd(d.invoices!.outstandingCents), d.invoices!.openCount + " open · " + d.invoices!.overdue + " overdue · " + d.invoices!.retrying + " retrying"], ["Refunds · 30 days", usd(d.refunds!.cents), d.refunds!.count + " refunds"]].map(([k, v, s]) => <div key={k} className="platform-panel"><p className="text-xs font-bold uppercase text-slate-500">{k}</p><p className="mt-1 text-2xl font-bold">{v}</p><p className="text-xs text-slate-500">{s}</p></div>)}
    </div>
    <div className="grid gap-4 xl:grid-cols-3">
      <div className="platform-panel"><h3 className="font-bold">Trials ending · 14 days</h3>{list(d.trialsEnding, "No trials ending soon.")}</div>
      <div className="platform-panel"><h3 className="font-bold">Renewals · 7 days</h3>{list(d.renewals, "No renewals in the next week.")}</div>
      <div className="platform-panel"><h3 className="font-bold">Cancellations</h3><p className="text-xs text-slate-500">Scheduled at period end</p>{list(d.cancellations!.scheduled, "None scheduled.")}<p className="mt-2 text-xs text-slate-500">Canceled in the last 30 days</p>{list(d.cancellations!.last30, "None.")}</div>
    </div>
    <div className="grid gap-4 xl:grid-cols-2">
      <div className="platform-panel"><h3 className="font-bold">Open invoices</h3>{d.invoices!.list.length ? <table className="w-full text-left text-sm"><thead className="text-xs text-slate-500"><tr><th>Company</th><th>Due</th><th>Remaining</th><th>Attempts</th></tr></thead><tbody>{d.invoices!.list.map((i) => <tr key={i.id} className="border-t"><td className="py-1">{name(i.customer)}</td><td>{day(i.dueDate)}</td><td>{usd(i.amountRemainingCents)}</td><td>{i.attempts}{i.nextAttempt ? " · retry " + day(i.nextAttempt) : ""}</td></tr>)}</tbody></table> : <p className="text-sm text-slate-500">No open invoices.</p>}
        {d.payments!.failures.length > 0 && <><h3 className="mt-3 font-bold">Recent failed payments</h3><ul className="text-sm">{d.payments!.failures.map((f) => <li key={f.id} className="border-t py-1">{name(f.customer)} · {usd(f.amountCents)} · {day(f.created)}{f.message ? " · " + f.message : ""}</li>)}</ul></>}</div>
      <div className="platform-panel"><h3 className="font-bold">Payouts to your bank</h3><p className="text-sm text-slate-600">Balance available {usd(d.balance!.available)} · pending {usd(d.balance!.pending)}</p>{d.payouts!.length ? <table className="mt-2 w-full text-left text-sm"><thead className="text-xs text-slate-500"><tr><th>Arrives</th><th>Amount</th><th>Status</th></tr></thead><tbody>{d.payouts!.map((p) => <tr key={p.id} className="border-t"><td className="py-1">{day(p.arrival)}</td><td>{usd(p.amountCents)}</td><td>{p.status}{p.failureCode ? " · " + p.failureCode : ""}</td></tr>)}</tbody></table> : <p className="text-sm text-slate-500">No payouts yet.</p>}
        <p className="mt-2 text-xs text-slate-500">Subscriptions by status: {Object.entries(d.statusCounts || {}).map(([k, n]) => n + " " + k).join(" · ") || "none"}{d.truncated?.subscriptions || d.truncated?.charges ? " (first 100 shown)" : ""}</p></div>
    </div>
  </section>;
}
