"use client";
import Link from "next/link";
import { useEffect, useState, use } from "react";

type Detail = {
  organization: { id: string; name: string; slug: string; planTier: string; status: string };
  merchant: { status: string; statusLabel: string; stripeAccountId: string | null; chargesEnabled: boolean; payoutsEnabled: boolean; requirementsDue: number; requirementsPastDue: number; fee: string | null; termsVersion: string | null; termsAcceptedAt: string | null; paused: boolean; pausedReason: string | null; lastSyncedAt: string | null; profile: { legalName: string | null; businessType: string | null; website: string | null; monthlyVolumeCents: number | null; averageTicketCents: number | null; maxTicketCents: number | null; onlinePercent: number | null; seasonal: boolean } };
  live: null | { businessName: string | null; capabilities: Record<string, string>; currentlyDue: string[]; pastDue: string[]; pendingVerification: string[]; disabledReason: string | null; currentDeadline: string | null; payoutSchedule: { interval?: string; delay_days?: number } | null; bank: { name: string | null; last4: string | null } | null; balance: { available: number; pending: number } | null; payouts: { id: string; amount: number; status: string; arrivalDate: string; failureCode: string | null }[] | null };
  liveError: string | null;
  charges: { id: string; orderId: string | null; amountCents: number; applicationFeeCents: number; refundedCents: number; status: string; kind: string; liveMode: boolean; createdAt: string }[];
  disputes: { id: string; amountCents: number; reason: string | null; status: string; evidenceDueBy: string | null; createdAt: string }[];
};
const usd = (c: number | null) => c == null ? "—" : "$" + (c / 100).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export default function MerchantDetailPage({ params }: { params: Promise<{ organizationId: string }> }) {
  const { organizationId } = use(params);
  const [d, setD] = useState<Detail | null>(null), [error, setError] = useState("");
  useEffect(() => { fetch("/api/admin/payments/" + encodeURIComponent(organizationId), { cache: "no-store" }).then(async (r) => { const b = await r.json(); if (!r.ok) throw Error(b.error || "Not found"); setD(b); }).catch((e) => setError(e.message)); }, [organizationId]);
  if (error) return <p role="alert" className="rounded-xl border border-red-200 bg-red-50 p-3 text-red-800">{error}</p>;
  if (!d) return <p className="p-6 text-slate-500">Loading merchant…</p>;
  const m = d.merchant, l = d.live, p = m.profile;
  return <div className="space-y-5">
    <Link href="/admin/payments" className="text-sm text-blue-700 underline">← Merchant Services</Link>
    <section className="platform-panel"><p className="text-xs font-bold uppercase text-blue-700">Merchant account</p><h1 className="mt-1 text-2xl font-bold">{d.organization.name}</h1><p className="text-sm text-slate-600">{m.statusLabel} · {m.chargesEnabled ? "accepting cards" : "cards off"} · {m.payoutsEnabled ? "payouts on" : "payouts off"} · fee {m.fee || "not accepted"}{m.termsAcceptedAt ? " (accepted " + new Date(m.termsAcceptedAt).toLocaleDateString() + ")" : ""}</p>
      <div className="mt-2 flex flex-wrap gap-2"><Link href={"/admin/organizations/" + d.organization.id} className="rounded-lg border px-3 py-1.5 text-sm">Tenant account</Link><Link href={"/admin/organizations/" + d.organization.id + "/diagnostics"} className="rounded-lg border px-3 py-1.5 text-sm">Diagnostics</Link></div>
      {m.paused && <p className="mt-2 rounded-lg border border-amber-300 bg-amber-50 p-2 text-sm text-amber-900">Paused: {m.pausedReason}</p>}
      {d.liveError && <p className="mt-2 text-sm text-amber-800">{d.liveError}</p>}</section>
    <section className="grid gap-4 xl:grid-cols-2">
      <div className="platform-panel"><div className="platform-panel-title"><div><p>APPLICATION</p><h2>Processing profile</h2></div></div>
        <dl className="grid grid-cols-[180px_1fr] gap-1 text-sm">{[["Legal name", p.legalName], ["Business type", p.businessType], ["Website", p.website], ["Expected monthly volume", usd(p.monthlyVolumeCents)], ["Average sale", usd(p.averageTicketCents)], ["Largest sale", usd(p.maxTicketCents)], ["Taken online", p.onlinePercent == null ? "—" : p.onlinePercent + "%"], ["Seasonal", p.seasonal ? "Yes" : "No"], ["Terms version", m.termsVersion]].flatMap(([k, v]) => [<dt key={k + "k"} className="text-slate-500">{k}</dt>, <dd key={k + "v"}>{v || "—"}</dd>])}</dl></div>
      <div className="platform-panel"><div className="platform-panel-title"><div><p>VERIFICATION</p><h2>Requirements from Stripe</h2></div></div>
        {!l ? <p className="text-sm text-slate-600">{m.stripeAccountId ? "Live details unavailable." : "Not applied yet."}</p> : <div className="space-y-2 text-sm">
          <p>Card payments: <b>{l.capabilities.card_payments || "—"}</b> · Transfers: <b>{l.capabilities.transfers || "—"}</b></p>
          {l.disabledReason && <p className="text-amber-800">Restriction: {l.disabledReason.replaceAll("_", " ").replaceAll(".", " · ")}</p>}
          {[["Due now", l.currentlyDue], ["Past due", l.pastDue], ["Being verified", l.pendingVerification]].map(([k, list]) => (list as string[]).length ? <div key={k as string}><p className="font-semibold">{k as string}</p><ul className="list-inside list-disc text-slate-700">{(list as string[]).map((x) => <li key={x}>{x}</li>)}</ul></div> : null)}
          {!l.currentlyDue.length && !l.pastDue.length && !l.pendingVerification.length && <p className="text-emerald-800">Nothing outstanding.</p>}
          {l.currentDeadline && <p>Deadline: {new Date(l.currentDeadline).toLocaleDateString()}</p>}
          <p className="text-xs text-slate-500">Merchants complete requirements in their Payments Center. Identity documents and bank numbers are held by Stripe only.</p></div>}</div>
    </section>
    <section className="grid gap-4 xl:grid-cols-2">
      <div className="platform-panel"><div className="platform-panel-title"><div><p>MONEY</p><h2>Balance and payouts</h2></div></div>
        {!l ? <p className="text-sm text-slate-600">—</p> : <div className="space-y-2 text-sm"><p>Available {usd(l.balance?.available ?? null)} · Pending {usd(l.balance?.pending ?? null)}</p><p>Bank: {l.bank ? (l.bank.name || "Bank") + " ••" + l.bank.last4 : "not added"} · Schedule: {l.payoutSchedule?.interval || "—"}{l.payoutSchedule?.delay_days ? " (" + l.payoutSchedule.delay_days + "-day delay)" : ""}</p>
          {l.payouts && l.payouts.length ? <table className="w-full text-left"><thead className="text-xs text-slate-500"><tr><th>Arrives</th><th>Amount</th><th>Status</th></tr></thead><tbody>{l.payouts.map((x) => <tr key={x.id} className="border-t"><td>{new Date(x.arrivalDate).toLocaleDateString()}</td><td>{usd(x.amount)}</td><td>{x.status}{x.failureCode ? " — " + x.failureCode : ""}</td></tr>)}</tbody></table> : <p className="text-slate-600">No payouts yet.</p>}</div>}</div>
      <div className="platform-panel"><div className="platform-panel-title"><div><p>RISK</p><h2>Disputes</h2></div></div>
        {d.disputes.length ? <table className="w-full text-left text-sm"><tbody>{d.disputes.map((x) => <tr key={x.id} className="border-t"><td className="py-1">{usd(x.amountCents)}</td><td>{x.reason?.replaceAll("_", " ")}</td><td>{x.status.replaceAll("_", " ")}</td><td>{x.evidenceDueBy ? "due " + new Date(x.evidenceDueBy).toLocaleDateString() : ""}</td></tr>)}</tbody></table> : <p className="text-sm text-slate-600">No disputes.</p>}</div>
    </section>
    <section className="platform-panel"><div className="platform-panel-title"><div><p>LEDGER</p><h2>Stripe-confirmed payments</h2></div></div>
      {d.charges.length ? <div className="overflow-x-auto"><table className="w-full text-left text-sm"><thead className="text-xs text-slate-500"><tr><th className="p-2">Date</th><th className="p-2">Kind</th><th className="p-2">Amount</th><th className="p-2">Your fee</th><th className="p-2">Refunded</th><th className="p-2">Status</th></tr></thead><tbody>{d.charges.map((c) => <tr key={c.id} className="border-t"><td className="p-2">{new Date(c.createdAt).toLocaleString()}</td><td className="p-2">{c.kind.replaceAll("_", " ")}{c.liveMode ? "" : " (test)"}</td><td className="p-2">{usd(c.amountCents)}</td><td className="p-2">{usd(c.applicationFeeCents)}</td><td className="p-2">{usd(c.refundedCents)}</td><td className="p-2">{c.status.replaceAll("_", " ")}</td></tr>)}</tbody></table></div> : <p className="text-sm text-slate-600">No card payments yet.</p>}</section>
  </div>;
}
