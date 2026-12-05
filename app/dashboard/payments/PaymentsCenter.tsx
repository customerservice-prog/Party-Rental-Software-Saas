"use client";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { loadConnectAndInitialize, type StripeConnectInstance } from "@stripe/connect-js";
import { ConnectAccountManagement, ConnectAccountOnboarding, ConnectComponentsProvider, ConnectDocuments, ConnectNotificationBanner, ConnectPayments, ConnectPayouts } from "@stripe/react-connect-js";

type Fee = { basisPoints: number; fixedCents: number; label: string };
type Status = {
  brand: string; platformReady: boolean; testMode: boolean; supportView: boolean; publishableKey: string | null;
  feeSchedule: (Fee & { version: number }) | null; business: { name: string };
  merchant: { status: string; statusLabel: string; applied: boolean; chargesEnabled?: boolean; payoutsEnabled?: boolean; requirementsDue?: number; requirementsPastDue?: number; acceptedFee?: Fee | null; termsAcceptedAt?: string | null; pausedReason?: string | null; profile?: { legalName: string | null; businessType: string | null; website: string | null; monthlyVolume: number | null; averageTicket: number | null; maxTicket: number | null; onlinePercent: number | null; seasonal: boolean } };
};
const TABS = [["payments", "Payments & refunds"], ["payouts", "Payouts & deposits"], ["account", "Business & bank details"], ["documents", "Tax documents"]] as const;
const input = "mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-normal";

export default function PaymentsCenter() {
  const [s, setS] = useState<Status | null>(null), [error, setError] = useState(""), [busy, setBusy] = useState(false), [tab, setTab] = useState<(typeof TABS)[number][0]>("payments");
  const [connect, setConnect] = useState<StripeConnectInstance | null>(null), [editing, setEditing] = useState(false);
  const load = useCallback(async () => {
    try { const r = await fetch("/api/payments/status", { cache: "no-store" }), b = await r.json(); if (!r.ok) throw Error(b.error || "Could not load Payments."); setS(b); }
    catch (e) { setError(e instanceof Error ? e.message : "Could not load Payments."); }
  }, []);
  useEffect(() => { void load(); }, [load]);

  const applied = Boolean(s?.merchant.applied), key = s?.publishableKey;
  useEffect(() => {
    if (!applied || !key || connect) return;
    setConnect(loadConnectAndInitialize({
      publishableKey: key,
      fetchClientSecret: async () => { const r = await fetch("/api/payments/account-session", { method: "POST" }), b = await r.json(); if (!r.ok) throw Error(b.error || "Could not open secure payments."); return b.clientSecret as string; },
      appearance: { overlays: "dialog", variables: { colorPrimary: "#1f6b35", fontFamily: "Roboto, system-ui, sans-serif", borderRadius: "8px" } },
    }));
  }, [applied, key, connect]);

  if (error) return <main className="p-6"><p role="alert" className="rounded-lg border border-red-200 bg-red-50 p-3 text-red-800">{error}</p></main>;
  if (!s) return <main className="p-6 text-slate-500">Loading Payments…</main>;
  const m = s.merchant, fee = s.feeSchedule;
  const needsFeeAcceptance = Boolean(fee && m.applied && (!m.acceptedFee || m.acceptedFee.basisPoints !== fee.basisPoints || m.acceptedFee.fixedCents !== fee.fixedCents));

  return <main className="space-y-5 p-4 sm:p-6" data-testid="payments-center">
    <div className="flex flex-wrap items-end justify-between gap-3"><div><h1 className="!text-[28px] font-bold text-[#1a1a1a]">{s.brand}</h1><p className="mt-1 text-sm text-slate-600">Take deposits, balances and refunds by card, and get paid by direct deposit, all inside Party Rental CRM. No separate payment account or keys to manage.</p></div>
      <span className={"rounded-full border px-3 py-1 text-sm font-semibold " + (m.status === "active" ? "border-emerald-300 bg-emerald-50 text-emerald-800" : m.status === "restricted" || m.status === "paused" || m.status === "rejected" ? "border-amber-300 bg-amber-50 text-amber-900" : "border-slate-200 bg-white text-slate-700")} data-testid="payments-status">{m.statusLabel}</span></div>
    {s.testMode && <p className="rounded-lg border border-blue-200 bg-blue-50 p-3 text-sm text-blue-900">Test mode: no real money moves. Use test details only.</p>}
    {s.supportView && <p role="status" className="rounded-lg border border-violet-200 bg-violet-50 p-3 text-sm text-violet-900">You are viewing this business through platform support. Only the owner can apply or manage payments; review the merchant account in Merchant Services.</p>}

    {!s.platformReady || !fee ? <section className="friendly-admin-card space-y-2" data-testid="payments-coming-soon"><h2 className="text-lg font-bold">Coming soon</h2><p className="text-sm text-slate-700">{s.brand} is opening shortly. You will be able to accept cards for online bookings, deposits and balances, with payouts straight to your bank account.</p></section>
    : (!m.applied || needsFeeAcceptance || editing) && !s.supportView ? <Application s={s} fee={fee} onDone={async () => { setEditing(false); await load(); }} busy={busy} setBusy={setBusy} reaccept={needsFeeAcceptance} />
    : m.status === "paused" ? <section className="friendly-admin-card"><h2 className="text-lg font-bold">Payments are paused</h2><p className="mt-1 text-sm text-slate-700">Party Rental CRM paused card payments for this business{m.pausedReason ? ": " + m.pausedReason : "."} Customers cannot pay online until this is resolved.</p><Link href="/dashboard/help" className="friendly-admin-secondary mt-3 inline-block">Contact support</Link></section>
    : m.status === "rejected" ? <section className="friendly-admin-card"><h2 className="text-lg font-bold">Application not approved</h2><p className="mt-1 text-sm text-slate-700">The payment processor could not approve this business for card payments. Contact support to review options.</p><Link href="/dashboard/help" className="friendly-admin-secondary mt-3 inline-block">Contact support</Link></section>
    : !connect ? <p className="text-slate-500">{s.supportView ? "Status only in support view." : "Opening secure payments…"}</p>
    : <ConnectComponentsProvider connectInstance={connect}>
        <ConnectNotificationBanner />
        {m.status === "verification" || m.status === "restricted" || (m.status === "review" && !m.chargesEnabled) ? <section className="friendly-admin-card space-y-3" data-testid="payments-verification">
          <div><h2 className="text-lg font-bold">{m.status === "review" ? "Verification submitted" : "Verify your business"}</h2><p className="text-sm text-slate-700">{m.status === "review" ? "Your details are being reviewed. This usually takes a few minutes and can take up to two business days. You can update anything below." : "Securely provide your legal business details, EIN, owner verification, bank account for direct deposit and any documents requested, then accept the merchant agreement. This information goes directly to our payment processor (Stripe) and is never stored by Party Rental CRM."}</p></div>
          <ConnectAccountOnboarding onExit={() => { void load(); }} collectionOptions={{ fields: "eventually_due", futureRequirements: "include" }} />
        </section> : <>
          <section className="grid gap-3 sm:grid-cols-3">
            <div className="friendly-admin-card"><p className="text-xs font-bold uppercase text-slate-500">Card payments</p><p className="mt-1 font-semibold">{m.chargesEnabled ? "Accepting cards" : "Not yet enabled"}</p></div>
            <div className="friendly-admin-card"><p className="text-xs font-bold uppercase text-slate-500">Direct deposit</p><p className="mt-1 font-semibold">{m.payoutsEnabled ? "Payouts enabled" : "Bank details needed"}</p></div>
            <div className="friendly-admin-card"><p className="text-xs font-bold uppercase text-slate-500">Your pricing</p><p className="mt-1 font-semibold">{m.acceptedFee ? m.acceptedFee.label + " Party Rental CRM Payments fee" : "—"}</p><p className="text-xs text-slate-500">plus Stripe card processing</p></div>
          </section>
          <nav className="flex flex-wrap gap-2" aria-label="Payments sections">{TABS.map(([k, label]) => <button key={k} type="button" onClick={() => setTab(k)} aria-pressed={tab === k} className={"rounded-lg border px-3 py-2 text-sm font-semibold " + (tab === k ? "border-[#1f6b35] bg-[#1f6b35] text-white" : "bg-white")}>{label}</button>)}<button type="button" onClick={() => setEditing(true)} className="ml-auto rounded-lg border bg-white px-3 py-2 text-sm">Edit processing profile</button></nav>
          <section className="friendly-admin-card">{tab === "payments" ? <ConnectPayments /> : tab === "payouts" ? <ConnectPayouts /> : tab === "account" ? <ConnectAccountManagement collectionOptions={{ fields: "eventually_due", futureRequirements: "include" }} /> : <ConnectDocuments />}</section>
        </>}
      </ConnectComponentsProvider>}
  </main>;
}

function Application({ s, fee, onDone, busy, setBusy, reaccept }: { s: Status; fee: Fee & { version: number }; onDone: () => Promise<void>; busy: boolean; setBusy: (b: boolean) => void; reaccept: boolean }) {
  const p = s.merchant.profile;
  const [f, setF] = useState({ legalName: p?.legalName || s.business.name, businessType: p?.businessType || "company", website: p?.website || "", monthlyVolume: p?.monthlyVolume?.toString() || "", averageTicket: p?.averageTicket?.toString() || "", maxTicket: p?.maxTicket?.toString() || "", onlinePercent: p?.onlinePercent?.toString() || "50", seasonal: p?.seasonal || false, acceptTerms: false });
  const [error, setError] = useState("");
  const set = (k: keyof typeof f, v: string | boolean) => setF((x) => ({ ...x, [k]: v }));
  async function submit(e: FormEvent) {
    e.preventDefault(); setBusy(true); setError("");
    try {
      const r = await fetch("/api/payments/application", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...f, monthlyVolume: Number(f.monthlyVolume), averageTicket: Number(f.averageTicket), maxTicket: Number(f.maxTicket), onlinePercent: Number(f.onlinePercent), feeVersion: fee.version }) }), b = await r.json();
      if (!r.ok) throw Error(b.error || "Could not submit the application.");
      await onDone();
    } catch (err) { setError(err instanceof Error ? err.message : "Could not submit the application."); } finally { setBusy(false); }
  }
  return <form onSubmit={submit} className="space-y-4" data-testid="payments-application">
    {reaccept && <p role="status" className="rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">The Party Rental CRM Payments fee was updated. Review and accept it to keep taking card payments.</p>}
    <section className="friendly-admin-card space-y-3"><h2 className="text-lg font-bold">1. Your business</h2>
      <label className="block text-sm font-semibold">Legal business name<input value={f.legalName} onChange={(e) => set("legalName", e.target.value)} required maxLength={200} className={input} /><span className="text-xs font-normal text-slate-500">Exactly as registered with the IRS or your state.</span></label>
      <div className="grid gap-3 sm:grid-cols-2"><label className="block text-sm font-semibold">Business type<select value={f.businessType} onChange={(e) => set("businessType", e.target.value)} className={input}><option value="company">Company (LLC, corporation or partnership)</option><option value="individual">Sole proprietor</option><option value="non_profit">Non-profit</option></select></label>
      <label className="block text-sm font-semibold">Website (optional)<input value={f.website} onChange={(e) => set("website", e.target.value)} placeholder="https://" maxLength={300} className={input} /></label></div>
    </section>
    <section className="friendly-admin-card space-y-3"><h2 className="text-lg font-bold">2. Expected card processing</h2>
      <div className="grid gap-3 sm:grid-cols-3"><label className="block text-sm font-semibold">Monthly card volume ($)<input type="number" min={0} step="1" value={f.monthlyVolume} onChange={(e) => set("monthlyVolume", e.target.value)} required className={input} /></label>
      <label className="block text-sm font-semibold">Average sale ($)<input type="number" min={1} step="1" value={f.averageTicket} onChange={(e) => set("averageTicket", e.target.value)} required className={input} /></label>
      <label className="block text-sm font-semibold">Largest single sale ($)<input type="number" min={1} step="1" value={f.maxTicket} onChange={(e) => set("maxTicket", e.target.value)} required className={input} /></label></div>
      <div className="grid gap-3 sm:grid-cols-2"><label className="block text-sm font-semibold">Share of card payments taken online (%)<input type="number" min={0} max={100} step="1" value={f.onlinePercent} onChange={(e) => set("onlinePercent", e.target.value)} required className={input} /></label>
      <label className="flex items-center gap-2 self-end text-sm"><input type="checkbox" checked={f.seasonal} onChange={(e) => set("seasonal", e.target.checked)} /> My business is seasonal (closed a month or more each year)</label></div>
    </section>
    <section className="friendly-admin-card space-y-3"><h2 className="text-lg font-bold">3. Pricing and authorization</h2>
      <div className="rounded-lg bg-slate-50 p-3 text-sm text-slate-800"><p><b>Party Rental CRM Payments fee: {fee.label}</b> of each successful card payment, deducted automatically.</p><p className="mt-1">Card processing is charged separately by our payment processor, Stripe, at its standard rate (see stripe.com/pricing). There is no monthly fee for Payments and no setup fee. Refunds, disputes and payouts are handled here in Party Rental CRM.</p></div>
      <p className="text-sm text-slate-700">Next you will securely verify your business with Stripe inside this page: legal details, EIN or SSN, owners (anyone with 25% or more), a bank account for direct deposit and any documents requested (for example a voided check or bank statement), and accept Stripe&apos;s merchant agreement. Party Rental CRM never stores those details.</p>
      <label className="flex items-start gap-2 text-sm"><input type="checkbox" checked={f.acceptTerms} onChange={(e) => set("acceptTerms", e.target.checked)} required className="mt-1" /> <span>I am the owner or am authorized to apply for this business. I agree to the Party Rental CRM Payments fee of {fee.label} per successful card payment and authorize Party Rental CRM to deduct it automatically, and I consent to Stripe verifying this business and its owners.</span></label>
    </section>
    {error && <p role="alert" className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800">{error}</p>}
    <button type="submit" disabled={busy || !f.acceptTerms} className="friendly-admin-primary disabled:opacity-50">{busy ? "Submitting…" : reaccept ? "Accept updated fee" : "Continue to secure verification"}</button>
  </form>;
}
