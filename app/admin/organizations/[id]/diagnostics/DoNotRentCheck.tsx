"use client";
import { useState, type FormEvent } from "react";

type Result = { blocked: boolean; active: { fields: string[]; createdAt: string; hasReason: boolean }[]; inactiveMatches: number; recentAttempts: number; checked: { email: boolean; phone: boolean; address: boolean } };
const LABEL: Record<string, string> = { email: "email", phone: "phone number", address: "address" };

// Checks a customer against the tenant's Do Not Rent list with checkout's matching.
export default function DoNotRentCheck({ organizationId }: { organizationId: string }) {
  const [email, setEmail] = useState(""), [phone, setPhone] = useState(""), [address, setAddress] = useState("");
  const [result, setResult] = useState<Result | null>(null), [busy, setBusy] = useState(false), [error, setError] = useState("");
  async function check(e: FormEvent) {
    e.preventDefault(); setBusy(true); setError(""); setResult(null);
    try {
      const r = await fetch("/api/admin/organizations/" + encodeURIComponent(organizationId) + "/diagnostics/do-not-rent", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email, phone, address }) }), b = await r.json();
      if (!r.ok) throw Error(b.error || "Unable to check.");
      setResult(b);
    } catch (err) { setError(err instanceof Error ? err.message : "Unable to check."); } finally { setBusy(false); }
  }
  const input = "mt-1 w-full rounded-lg border px-3 py-2 font-normal";
  return <section className="platform-panel" aria-labelledby="dnr-check-title">
    <div className="platform-panel-title"><div><p>REPAIR TOOL</p><h2 id="dnr-check-title">Why can&apos;t this customer book?</h2></div></div>
    <p className="text-sm text-slate-600">Checkout shows customers on the tenant&apos;s Do Not Rent list a general &quot;unable to complete this booking&quot; message. Enter what the customer typed to see whether that list is the reason. Formatting is ignored, as at checkout. Nothing is stored.</p>
    <form onSubmit={check} className="mt-3 grid gap-3 sm:grid-cols-3">
      <label className="text-sm font-semibold text-slate-700">Email<input type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="off" className={input} /></label>
      <label className="text-sm font-semibold text-slate-700">Phone<input value={phone} onChange={(e) => setPhone(e.target.value)} autoComplete="off" className={input} /></label>
      <label className="text-sm font-semibold text-slate-700">Delivery address<input value={address} onChange={(e) => setAddress(e.target.value)} autoComplete="off" className={input} /></label>
      <div className="sm:col-span-3"><button type="submit" disabled={busy || !(email.trim() || phone.trim() || address.trim())} className="rounded-lg bg-blue-700 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">{busy ? "Checking…" : "Check Do Not Rent list"}</button></div>
    </form>
    {error && <p role="alert" className="mt-3 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800">{error}</p>}
    {result && <div className="mt-4 space-y-2 text-sm" aria-live="polite">
      {result.blocked
        ? <p className="rounded-xl border border-red-300 bg-red-50 p-3 font-semibold text-red-900">Blocked by the tenant&apos;s Do Not Rent list: matched by {[...new Set(result.active.flatMap((a) => a.fields))].map((f) => LABEL[f]).join(" and ")}. Checkout and staff orders refuse this customer.</p>
        : <p className="rounded-xl border border-emerald-300 bg-emerald-50 p-3 font-semibold text-emerald-900">Not on the active Do Not Rent list. The booking problem has another cause: run the item and delivery checks.</p>}
      {result.active.map((a, i) => <p key={i} className="rounded-lg border bg-white p-3">Entry added {new Date(a.createdAt).toLocaleDateString()} · matches {a.fields.map((f) => LABEL[f]).join(", ")} · {a.hasReason ? "reason recorded" : "no reason recorded"}</p>)}
      {result.blocked && <p className="text-slate-600">{result.recentAttempts} blocked attempt{result.recentAttempts === 1 ? "" : "s"} by this customer in the last 30 days. <b>Fix:</b> only the tenant decides. If the entry is a mistake, the owner removes or deactivates it on their Do Not Rent page; reasons are reviewed there.</p>}
      {result.inactiveMatches > 0 && <p className="text-slate-600">{result.inactiveMatches} inactive entr{result.inactiveMatches === 1 ? "y matches" : "ies match"} but no longer block{result.inactiveMatches === 1 ? "s" : ""} bookings.</p>}
    </div>}
  </section>;
}
