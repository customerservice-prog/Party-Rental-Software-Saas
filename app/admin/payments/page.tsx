"use client";
import Link from "next/link";
import type { PaymentProviderProbe } from "@/lib/paymentProviderProbe";
import { useCallback, useEffect, useState } from "react";

type Org = { id: string; name: string; slug: string; planTier: string; status: string } | null;
type Merchant = { organizationId: string; organization: Org; status: string; statusLabel: string; applied: boolean; chargesEnabled: boolean; payoutsEnabled: boolean; requirementsDue: number; requirementsPastDue: number; disabledReason: string | null; fee: string | null; feeCurrent: boolean; monthlyVolumeExpected: number | null; paused: boolean; pausedReason: string | null; volume30: number; fees30: number; charges30: number };
type Data = {
  platform: { mode: "live" | "test" | null; secretKey: boolean; publishableKey: boolean; connectWebhook: boolean; subscriptionWebhook: boolean; failedEvents7d: number };
  feeSchedule: { basisPoints: number; fixedCents: number; version: number; approvedAt: string; label: string } | null; feeLimits: { maxBasisPoints: number; maxFixedCents: number };
  feeHistory: { basisPoints: number; fixedCents: number; version: number; createdAt: string }[];
  totals: { last30: { amount: number; fees: number; refunds: number; count: number }; allTime: { amount: number; fees: number; refunds: number; count: number } };
  statusCounts: Record<string, number>; merchants: Merchant[];
  disputes: { id: string; organization: Org; amountCents: number; reason: string | null; status: string; evidenceDueBy: string | null; orderId: string | null; createdAt: string }[];
};
const usd = (c: number) => "$" + (c / 100).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const pct = (bp: number) => (bp / 100).toFixed(2) + "%";

export default function MerchantServicesPage() {
  const [d, setD] = useState<Data | null>(null), [error, setError] = useState(""), [notice, setNotice] = useState(""), [busy, setBusy] = useState(false);
  const [probe, setProbe] = useState<PaymentProviderProbe | null>(null), [checking, setChecking] = useState(false), [probeError, setProbeError] = useState("");
  async function verifyProvider() {
    setChecking(true); setProbe(null); setProbeError("");
    try {
      const response = await fetch("/api/admin/payments", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "provider.check" }), cache: "no-store" });
      const body = await response.json();
      if (!response.ok || !body.probe) throw Error("Could not complete the provider check.");
      setProbe(body.probe);
    } catch { setProbeError("Could not complete the provider check. Try again."); }
    finally { setChecking(false); }
  }
  const [feePct, setFeePct] = useState("0.25"), [feeFixed, setFeeFixed] = useState("0"), [confirm, setConfirm] = useState("");
  const load = useCallback(async () => { try { const r = await fetch("/api/admin/payments", { cache: "no-store" }), b = await r.json(); if (!r.ok) throw Error(b.error || "Could not load Merchant Services."); setD(b); if (b.feeSchedule) { setFeePct((b.feeSchedule.basisPoints / 100).toFixed(2)); setFeeFixed(String(b.feeSchedule.fixedCents)); } } catch (e) { setError(e instanceof Error ? e.message : "Could not load."); } }, []);
  useEffect(() => { void load(); }, [load]);
  async function post(body: Record<string, unknown>, ok: string) {
    setBusy(true); setError(""); setNotice("");
    try { const r = await fetch("/api/admin/payments", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }), b = await r.json(); if (!r.ok) throw Error(b.error || "Action failed."); setNotice(ok); setConfirm(""); await load(); }
    catch (e) { setError(e instanceof Error ? e.message : "Action failed."); } finally { setBusy(false); }
  }
  if (!d) return <div className="p-6 text-slate-500">{error || "Loading Merchant Services…"}</div>;
  const p = d.platform, ready = p.secretKey && p.publishableKey && p.connectWebhook;
  const bp = Math.round(Number(feePct) * 100), fixed = Math.round(Number(feeFixed));

  return <div className="space-y-5">
    <section className="support-hero"><div><p className="support-hero-label">MERCHANT SERVICES</p><h1>Party Rental CRM Payments</h1><p className="support-hero-description">Rental companies apply and verify inside Party Rental CRM, accept cards on their own merchant accounts and get paid by direct deposit. Your approved fee is earned on every successful payment, separate from subscription revenue.</p></div>
      <div className="platform-command-snapshot"><small>LAST 30 DAYS</small><div><strong>{usd(d.totals.last30.fees)}</strong><span>fees earned</span></div><p>{usd(d.totals.last30.amount)} processed · {d.totals.last30.count} payments</p></div></section>
    {(error || notice) && <p role={error ? "alert" : "status"} className={"rounded-xl border p-3 text-sm " + (error ? "border-red-200 bg-red-50 text-red-800" : "border-emerald-200 bg-emerald-50 text-emerald-800")}>{error || notice}</p>}

    <section className="grid gap-4 xl:grid-cols-2">
      <div className="platform-panel"><div className="platform-panel-title"><div><p>PROCESSOR</p><h2>Stripe Connect readiness</h2></div></div>
        <ul className="space-y-1 text-sm">{[["Mode", p.mode ? (p.mode === "live" ? "Live" : "Test (sandbox)") : "Not configured"], ["Secret key", p.secretKey ? "Set" : "Missing"], ["Publishable key", p.publishableKey ? "Set" : "Missing"], ["Payments webhook", p.connectWebhook ? "Set" : "Missing"], ["Subscription webhook", p.subscriptionWebhook ? "Set" : "Missing"], ["Failed or rejected events (7 days)", String(p.failedEvents7d)]].map(([k, v]) => <li key={k} className="flex justify-between gap-3 border-b py-1.5 last:border-0"><span className="text-slate-600">{k}</span><b className={v === "Missing" || v === "Not configured" ? "text-red-700" : ""}>{v}</b></li>)}</ul>
        <p className="mt-3 text-xs text-slate-500">Account configuration: no Stripe dashboard for merchants, Stripe-run verification and underwriting, Stripe-owned loss liability, Stripe fees paid by the merchant, direct charges. {ready ? "" : "Applications stay closed until keys and the payments webhook are set."}</p>
        <div className="mt-4 rounded-xl border border-slate-200 bg-slate-50 p-3">
          <button type="button" onClick={() => void verifyProvider()} disabled={checking} className="rounded-lg bg-blue-700 px-3 py-2 text-sm font-semibold text-white disabled:opacity-50">{checking ? "Checking Stripe…" : "Verify payment provider"}</button>
          <p className="mt-2 text-xs text-slate-600">Read-only: checks provider access, account capabilities and subscription prices. No charge or merchant application is created.</p>
          {probeError && <p role="alert" className="mt-2 text-sm text-red-700">{probeError}</p>}
          {probe && <div role="status" className="mt-3 text-sm">
            <p className="font-semibold">Provider check · {probe.mode === "live" ? "Live" : probe.mode === "test" ? "Test" : "Not configured"}</p>
            <p className="text-xs text-slate-500">{new Date(probe.checkedAt).toLocaleString()}</p>
            <dl className="mt-2 space-y-1">
              {[
                ["Stripe platform connection", probe.account.replaceAll("_", " ")],
                ["Platform card charges", probe.platformChargesEnabled === null ? "Unverified" : probe.platformChargesEnabled ? "Enabled" : "Disabled"],
                ["Platform payouts", probe.platformPayoutsEnabled === null ? "Unverified" : probe.platformPayoutsEnabled ? "Enabled" : "Disabled"],
                ["Connect account read", probe.connectRead.replaceAll("_", " ")],
                ["Subscription prices", probe.subscriptionPrices === "unverified" || probe.subscriptionPrices === "not_configured" ? "Unverified" : probe.verifiedPriceCount + " / " + probe.expectedPriceCount + " verified"],
                ["Payments signing secret format", probe.connectSigningSecretValid ? "Valid format" : "Missing or invalid"],
                ["Subscription signing secret format", probe.subscriptionSigningSecretValid ? "Valid format" : "Missing or invalid"],
              ].map(([label,value]) => <div key={label} className="flex flex-wrap justify-between gap-1 border-b border-slate-200 py-1"><dt className="text-slate-600">{label}</dt><dd className="font-semibold">{value}</dd></div>)}
            </dl>
            <p className="mt-2 text-xs text-amber-800">These checks do not establish merchant approval, webhook delivery, successful checkout or bank settlement. Each rental company must complete its own verification.</p>
          </div>}
        </div></div>
      <div className="platform-panel"><div className="platform-panel-title"><div><p>PRICING</p><h2>Approved Payments fee</h2></div></div>
        <p className="text-sm">{d.feeSchedule ? <>Current: <b data-testid="fee-current">{d.feeSchedule.label}</b> per successful payment (version {d.feeSchedule.version}, approved {new Date(d.feeSchedule.approvedAt).toLocaleDateString()}).</> : <b className="text-amber-800">No fee approved. Tenants cannot apply until you approve one.</b>}</p>
        <p className="mt-1 text-xs text-slate-500">Merchants also pay Stripe&apos;s standard card processing directly. Existing merchants keep the fee they accepted until they accept a new one.</p>
        <div className="mt-3 grid gap-2 sm:grid-cols-[1fr_1fr_1fr_auto] sm:items-end">
          <label className="text-sm font-semibold">Percent<input type="number" step="0.01" min={0} max={d.feeLimits.maxBasisPoints / 100} value={feePct} onChange={(e) => setFeePct(e.target.value)} className="mt-1 w-full rounded-lg border px-3 py-2" /></label>
          <label className="text-sm font-semibold">Fixed (¢)<input type="number" step="1" min={0} max={d.feeLimits.maxFixedCents} value={feeFixed} onChange={(e) => setFeeFixed(e.target.value)} className="mt-1 w-full rounded-lg border px-3 py-2" /></label>
          <label className="text-sm font-semibold">Type APPROVE<input value={confirm} onChange={(e) => setConfirm(e.target.value)} className="mt-1 w-full rounded-lg border px-3 py-2" /></label>
          <button type="button" disabled={busy || confirm !== "APPROVE"} onClick={() => post({ action: "fee.approve", basisPoints: bp, fixedCents: fixed, confirm }, "Fee approved: " + pct(bp) + (fixed ? " + " + fixed + "¢" : ""))} className="rounded-lg bg-blue-700 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">Approve fee</button>
        </div>
        <p className="mt-2 text-xs text-slate-500">On a $500 deposit this fee earns {usd(Math.min(50000, Math.round(50000 * (bp || 0) / 10000) + (fixed || 0)))}.</p>
        {d.feeHistory.length > 0 && <details className="mt-2 text-xs text-slate-600"><summary>Fee history</summary><ul>{d.feeHistory.map((h) => <li key={h.version}>v{h.version}: {pct(h.basisPoints)}{h.fixedCents ? " + " + h.fixedCents + "¢" : ""} · {new Date(h.createdAt).toLocaleString()}</li>)}</ul></details>}
      </div>
    </section>

    <section className="grid gap-3 sm:grid-cols-4">{[["Processed (30 days)", usd(d.totals.last30.amount)], ["Fees earned (30 days)", usd(d.totals.last30.fees)], ["Refunded (30 days)", usd(d.totals.last30.refunds)], ["Fees earned (all time)", usd(d.totals.allTime.fees)]].map(([k, v]) => <div key={k} className="platform-panel"><p className="text-xs font-bold uppercase text-slate-500">{k}</p><p className="mt-1 text-2xl font-bold">{v}</p></div>)}</section>

    <section className="platform-panel"><div className="platform-panel-title"><div><p>APPLICATIONS</p><h2>Merchant accounts</h2></div><p className="text-xs text-slate-500">{Object.entries(d.statusCounts).filter(([, n]) => n).map(([k, n]) => n + " " + k.replace("_", " ")).join(" · ") || "No applications yet"}</p></div>
      {d.merchants.length === 0 ? <p className="text-sm text-slate-600">No rental company has applied yet. Every tenant sees the Payments Center in Admin → Payments Center.</p> :
      <div className="overflow-x-auto"><table className="w-full text-left text-sm"><thead className="text-xs text-slate-500"><tr><th className="p-2">Business</th><th className="p-2">Status</th><th className="p-2">Verification</th><th className="p-2">Fee</th><th className="p-2">30-day volume</th><th className="p-2">Fees earned</th><th className="p-2">Actions</th></tr></thead>
        <tbody>{d.merchants.map((m) => <tr key={m.organizationId} className="border-t align-top"><td className="p-2"><Link href={"/admin/payments/" + m.organizationId} className="font-semibold text-blue-700 underline">{m.organization?.name || m.organizationId}</Link><div className="text-xs text-slate-500">{m.organization?.slug} · {m.organization?.planTier}</div></td>
          <td className="p-2">{m.statusLabel}{m.paused && m.pausedReason ? <div className="text-xs text-amber-800">{m.pausedReason}</div> : null}</td>
          <td className="p-2 text-xs">{m.chargesEnabled ? "Cards on" : "Cards off"} · {m.payoutsEnabled ? "Payouts on" : "Payouts off"}{m.requirementsDue ? <div className="text-amber-800">{m.requirementsDue} item(s) due{m.requirementsPastDue ? ", " + m.requirementsPastDue + " past due" : ""}</div> : null}</td>
          <td className="p-2">{m.fee || "—"}{m.fee && !m.feeCurrent ? <div className="text-xs text-amber-800">older fee</div> : null}</td>
          <td className="p-2">{usd(m.volume30)}<div className="text-xs text-slate-500">{m.charges30} payments</div></td><td className="p-2">{usd(m.fees30)}</td>
          <td className="p-2"><div className="flex flex-wrap gap-1"><button type="button" disabled={busy || !m.applied} onClick={() => post({ action: "merchant.refresh", organizationId: m.organizationId }, "Refreshed from Stripe.")} className="rounded border px-2 py-1 text-xs">Refresh</button>
            {m.paused ? <button type="button" disabled={busy} onClick={() => post({ action: "merchant.resume", organizationId: m.organizationId }, "Payments resumed.")} className="rounded border px-2 py-1 text-xs">Resume</button>
            : <button type="button" disabled={busy} onClick={() => { const reason = window.prompt("Reason shown to the business (required):"); if (reason) void post({ action: "merchant.pause", organizationId: m.organizationId, reason }, "Payments paused."); }} className="rounded border border-amber-300 px-2 py-1 text-xs text-amber-900">Pause</button>}</div></td></tr>)}</tbody></table></div>}
    </section>

    <section className="platform-panel"><div className="platform-panel-title"><div><p>RISK</p><h2>Open disputes</h2></div></div>
      {d.disputes.length === 0 ? <p className="text-sm text-slate-600">No open disputes.</p> : <table className="w-full text-left text-sm"><thead className="text-xs text-slate-500"><tr><th className="p-2">Business</th><th className="p-2">Amount</th><th className="p-2">Reason</th><th className="p-2">Status</th><th className="p-2">Evidence due</th></tr></thead><tbody>{d.disputes.map((x) => <tr key={x.id} className="border-t"><td className="p-2">{x.organization?.name}</td><td className="p-2">{usd(x.amountCents)}</td><td className="p-2">{x.reason?.replaceAll("_", " ")}</td><td className="p-2">{x.status.replaceAll("_", " ")}</td><td className="p-2">{x.evidenceDueBy ? new Date(x.evidenceDueBy).toLocaleDateString() : "—"}</td></tr>)}</tbody></table>}
      <p className="mt-2 text-xs text-slate-500">Merchants respond to disputes in their Payments Center. Stripe owns loss liability on these accounts.</p>
    </section>
  </div>;
}
