"use client";

import { useCallback, useEffect, useMemo, useState, type FormEvent, type ReactNode } from "react";
import Link from "next/link";
import { loadStripe } from "@stripe/stripe-js";
import { Elements, PaymentElement, useElements, useStripe } from "@stripe/react-stripe-js";

type SavedCard = { id: string; brand: string; last4: string; expMonth: number | null; expYear: number | null };
type Status = {
  ready: boolean; reason?: string; message?: string; canCharge: boolean; supportView: boolean; chargeable: boolean;
  balanceDueCents: number; testMode: boolean; publishableKey?: string; accountId?: string; savedCards: SavedCard[];
};
type Entry = { clientSecret: string; paymentIntentId: string; amountCents: number };

const money = (cents: number) => "$" + (cents / 100).toFixed(2);
const newKey = () => (typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2) + "-attempt");
const cardLabel = (c: SavedCard) => c.brand.charAt(0).toUpperCase() + c.brand.slice(1) + " •••• " + c.last4 + (c.expMonth && c.expYear ? " · exp " + String(c.expMonth).padStart(2, "0") + "/" + String(c.expYear).slice(-2) : "");
const box = "rounded-lg border border-slate-200 bg-slate-50 p-3 text-sm text-slate-700";

async function post(url: string, body: unknown) {
  const res = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  const data = await res.json().catch(() => ({}));
  return { ok: res.ok, status: res.status, data } as { ok: boolean; status: number; data: Record<string, any> };
}

// Charge a card against this order through the business's own Party Rental CRM
// Payments merchant account. Card numbers are typed into Stripe's secure field
// and never pass through Party Rental CRM.
export default function CardTerminal({ orderId, onPaid }: { orderId: string; onPaid: () => void | Promise<void> }) {
  const [s, setS] = useState<Status | null>(null);
  const [amount, setAmount] = useState("");
  const [source, setSource] = useState("new");
  const [save, setSave] = useState(false);
  const [consent, setConsent] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [entry, setEntry] = useState<Entry | null>(null);
  const [attemptKey, setAttemptKey] = useState(newKey);
  const base = "/api/orders/" + orderId;

  const load = useCallback(async () => {
    const res = await fetch(base + "/card-payment", { cache: "no-store" });
    const data = await res.json().catch(() => null);
    if (!res.ok || !data) { setS(null); return; }
    setS(data);
    setAmount((current) => current || (data.balanceDueCents > 0 ? (data.balanceDueCents / 100).toFixed(2) : ""));
  }, [base]);
  useEffect(() => { void load(); }, [load]);

  // A changed amount, card or save choice is a new attempt with a new key.
  const changed = () => { setAttemptKey(newKey()); setConfirming(false); };
  const changeAmount = (v: string) => { setAmount(v); changed(); };
  const changeSource = (v: string) => { setSource(v); changed(); };
  const changeSave = (v: boolean) => { setSave(v); if (!v) setConsent(false); changed(); };

  // Returning from a bank approval page (rare for cards): record the result.
  useEffect(() => {
    const url = new URL(window.location.href), pi = url.searchParams.get("payment_intent");
    if (!pi) return;
    ["payment_intent", "payment_intent_client_secret", "redirect_status"].forEach((k) => url.searchParams.delete(k));
    window.history.replaceState(null, "", url.toString());
    void post(base + "/card-payment/confirm", { paymentIntentId: pi }).then(async (r) => { if (r.data.status === "succeeded") { setNotice("Card payment recorded."); await onPaid(); await load(); } });
  }, [base, load, onPaid]);

  // One Stripe.js instance per merchant account; it must not change once Elements mounts.
  const pk = s?.ready ? s.publishableKey : undefined, merchantAccount = s?.ready ? s.accountId : undefined;
  const stripePromise = useMemo(() => (pk && merchantAccount ? loadStripe(pk, { stripeAccount: merchantAccount }) : null), [pk, merchantAccount]);

  async function finished(message: string) {
    setNotice(message); setEntry(null); setAmount(""); setSource("new"); setSave(false); setConsent(false); setAttemptKey(newKey());
    await onPaid(); await load();
  }

  async function start(e: FormEvent) {
    e.preventDefault(); setError(""); setNotice("");
    const value = Number(amount);
    if (!Number.isFinite(value) || value < 0.5) { setError("Enter an amount of at least $0.50."); return; }
    if (source !== "new" && !confirming) { setConfirming(true); return; }
    setBusy(true);
    const r = await post(base + "/card-payment", { amount: value, idempotencyKey: attemptKey, ...(source === "new" ? { saveCard: save, customerConsent: consent } : { paymentMethodId: source }) }).catch(() => null);
    setBusy(false); setConfirming(false);
    if (!r) { setError("Couldn't reach the server. Check your connection and try again."); return; }
    setAttemptKey(newKey());
    if (!r.ok) { setError(r.data.error || "The card couldn't be charged."); if (r.status === 202) await load(); return; }
    if (source === "new") { setEntry({ clientSecret: r.data.clientSecret, paymentIntentId: r.data.paymentIntentId, amountCents: r.data.amountCents }); return; }
    await finished("Charged " + money(Math.round(value * 100)) + " to the saved card.");
  }

  async function cancelEntry() {
    if (entry) await post(base + "/card-payment/confirm", { paymentIntentId: entry.paymentIntentId, action: "cancel" }).catch(() => null);
    setEntry(null); setAttemptKey(newKey());
  }

  async function removeCard(card: SavedCard) {
    setError(""); setNotice(""); setBusy(true);
    const res = await fetch(base + "/saved-cards?paymentMethodId=" + encodeURIComponent(card.id), { method: "DELETE" });
    const data = await res.json().catch(() => ({}));
    setBusy(false);
    if (!res.ok) { setError(data.error || "Couldn't remove the card."); return; }
    if (source === card.id) setSource("new");
    setNotice(cardLabel(card) + " removed."); await load();
  }

  if (!s || s.reason === "platform_not_ready") return null;
  const due = s.balanceDueCents;
  let blocked: ReactNode = null;
  if (s.supportView) blocked = <p className="rounded-lg border border-violet-200 bg-violet-50 p-3 text-sm text-violet-900">Card charges are turned off while viewing this business through platform support.</p>;
  else if (!s.ready) blocked = <p className={box}>{s.message} <Link href="/dashboard/payments" className="font-semibold text-brand-700 hover:underline">Payments</Link></p>;
  else if (!s.canCharge) blocked = <p className={box}>Your role can&apos;t charge cards. Ask the account owner for the &ldquo;Charge customer cards&rdquo; permission.</p>;
  else if (!s.chargeable) blocked = <p className={box}>Cancelled orders can&apos;t be charged.</p>;
  else if (due < 50 && !entry) blocked = <p className={box}>No balance due on this order.</p>;

  return (
    <div className="mb-5 rounded-xl border border-slate-200 p-4" data-testid="card-terminal">
      <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
        <h3 className="text-base font-bold text-slate-900">Charge a card</h3>
        {s.ready && <span className="text-xs text-slate-500">Balance due {money(due)}{s.testMode ? " · Test mode, no real money moves" : ""}</span>}
      </div>
      {notice && <p role="status" className="mb-3 rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">{notice}</p>}
      {error && <p role="alert" className="mb-3 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">{error}</p>}
      {blocked ? blocked : entry && stripePromise ? (
        <Elements stripe={stripePromise} options={{ clientSecret: entry.clientSecret, appearance: { variables: { colorPrimary: "#1f6b35", borderRadius: "8px" } } }}>
          <CardEntry entry={entry} onError={setError} onCancel={cancelEntry}
            onDone={async (status) => {
              const r = await post(base + "/card-payment/confirm", { paymentIntentId: entry.paymentIntentId }).catch(() => null);
              const final = r?.data.status || status;
              if (final === "succeeded") await finished("Charged " + money(entry.amountCents) + " to the card.");
              else if (final === "processing") await finished("The payment is processing. It will appear on the order when it completes.");
              else setError("The payment wasn't completed. Check the card details and try again.");
            }} />
        </Elements>
      ) : (
        <form onSubmit={start} className="space-y-3">
          <div className="flex flex-wrap items-end gap-3">
            <label className="text-xs text-gray-500">Amount ($)
              <input className="mt-1 block w-32 rounded border px-3 py-2 text-sm text-slate-900" type="number" step="0.01" min="0.50" max={(due / 100).toFixed(2)} value={amount} onChange={(e) => changeAmount(e.target.value)} required />
            </label>
          </div>
          <fieldset className="space-y-2">
            <legend className="mb-1 text-xs text-gray-500">Card</legend>
            {s.savedCards.map((card) => (
              <div key={card.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 px-3 py-2 text-sm">
                <label className="flex items-center gap-2"><input type="radio" name="card-source" value={card.id} checked={source === card.id} onChange={() => changeSource(card.id)} />Saved {cardLabel(card)}</label>
                <button type="button" disabled={busy} onClick={() => void removeCard(card)} className="text-xs text-red-600 hover:underline disabled:opacity-50">Remove</button>
              </div>
            ))}
            <label className="flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-sm"><input type="radio" name="card-source" value="new" checked={source === "new"} onChange={() => changeSource("new")} />Enter a new card</label>
          </fieldset>
          {source === "new" && <div className="space-y-2 text-sm text-slate-700">
            <label className="flex items-start gap-2"><input type="checkbox" className="mt-1" checked={save} onChange={(e) => changeSave(e.target.checked)} />Save this card for future charges on this customer&apos;s orders</label>
            {save && <label className="ml-6 flex items-start gap-2 text-xs text-slate-600"><input type="checkbox" className="mt-0.5" checked={consent} onChange={(e) => setConsent(e.target.checked)} required />The customer authorized saving this card and charging it later for amounts they agree to, such as a remaining balance or damage fees.</label>}
          </div>}
          {confirming && source !== "new" && <p className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">Charge {money(Math.round(Number(amount) * 100))} to the saved {cardLabel(s.savedCards.find((c) => c.id === source) || { id: "", brand: "card", last4: "", expMonth: null, expYear: null })}? This charges the card right away.</p>}
          <div className="flex flex-wrap gap-2">
            <button type="submit" disabled={busy} className="rounded bg-brand-600 px-3 py-2 text-sm text-white disabled:opacity-50">
              {busy ? "Working…" : source === "new" ? "Enter card details" : confirming ? "Confirm charge" : "Charge saved card"}
            </button>
            {confirming && <button type="button" onClick={() => setConfirming(false)} className="rounded border px-3 py-2 text-sm">Cancel</button>}
          </div>
        </form>
      )}
    </div>
  );
}

function CardEntry({ entry, onDone, onError, onCancel }: { entry: Entry; onDone: (status: string) => Promise<void>; onError: (message: string) => void; onCancel: () => Promise<void> }) {
  const stripe = useStripe(), elements = useElements();
  const [busy, setBusy] = useState(false), [ready, setReady] = useState(false);
  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!stripe || !elements) return;
    onError(""); setBusy(true);
    const { error, paymentIntent } = await stripe.confirmPayment({ elements, redirect: "if_required", confirmParams: { return_url: window.location.href } });
    if (error) { setBusy(false); onError(error.message || "The card couldn't be charged."); return; }
    await onDone(paymentIntent?.status || "processing");
    setBusy(false);
  }
  return (
    <form onSubmit={submit} className="space-y-3" data-testid="card-entry">
      <p className="text-sm text-slate-700">Charging <strong>{money(entry.amountCents)}</strong>. Card details are entered securely with Stripe.</p>
      <PaymentElement onReady={() => setReady(true)} options={{ wallets: { applePay: "never", googlePay: "never", link: "never" } }} />
      <div className="flex flex-wrap gap-2">
        <button type="submit" disabled={!stripe || !ready || busy} className="rounded bg-brand-600 px-3 py-2 text-sm text-white disabled:opacity-50">{busy ? "Charging…" : "Charge " + money(entry.amountCents)}</button>
        <button type="button" disabled={busy} onClick={() => void onCancel()} className="rounded border px-3 py-2 text-sm disabled:opacity-50">Cancel</button>
      </div>
    </form>
  );
}
