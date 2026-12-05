"use client";
import { useState, type FormEvent } from "react";
import { storefrontHref } from "@/lib/storefrontPaths";

const newId = () => (typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : "00000000-0000-4000-8000-" + Date.now().toString(16).padStart(12, "0").slice(-12));
const field = "mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-slate-900";

export default function InquiryForm({ basePath, accent }: { basePath: string; accent: string }) {
  const [requestId, setRequestId] = useState(newId);
  const [form, setForm] = useState({ name: "", email: "", phone: "", eventDate: "", message: "", website: "" });
  const [state, setState] = useState<"idle" | "sending" | "sent">("idle"), [error, setError] = useState("");
  const set = (k: keyof typeof form) => (e: { target: { value: string } }) => setForm((f) => ({ ...f, [k]: e.target.value }));

  async function submit(e: FormEvent) {
    e.preventDefault(); setError(""); setState("sending");
    try {
      const r = await fetch(storefrontHref(basePath, "/api/storefront/inquiries"), { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ requestId, ...form }) });
      const b = await r.json().catch(() => ({}));
      if (!r.ok) { setError(b.error || "We couldn't send your question. Please try again."); setState("idle"); return; }
      setState("sent");
    } catch { setError("We couldn't reach the server. Check your connection and try again."); setState("idle"); }
  }

  if (state === "sent") return <div role="status" className="mt-6 rounded-xl border border-emerald-200 bg-emerald-50 p-5 text-emerald-900">
    <p className="font-bold">Thanks, your question was sent.</p><p className="mt-1 text-sm">The team will reply by email or phone.</p>
    <button type="button" className="mt-3 text-sm font-semibold underline" onClick={() => { setRequestId(newId()); setForm({ name: "", email: "", phone: "", eventDate: "", message: "", website: "" }); setState("idle"); }}>Send another question</button>
  </div>;

  return <form onSubmit={submit} className="mt-6 space-y-4 rounded-xl border border-slate-200 bg-white p-5 shadow-sm" data-testid="inquiry-form">
    <div className="grid gap-4 sm:grid-cols-2">
      <label className="text-sm font-semibold text-slate-700">Name<input className={field} value={form.name} onChange={set("name")} required minLength={2} maxLength={100} autoComplete="name" /></label>
      <label className="text-sm font-semibold text-slate-700">Email<input className={field} type="email" value={form.email} onChange={set("email")} required maxLength={254} autoComplete="email" /></label>
      <label className="text-sm font-semibold text-slate-700">Phone (optional)<input className={field} type="tel" value={form.phone} onChange={set("phone")} maxLength={40} autoComplete="tel" /></label>
      <label className="text-sm font-semibold text-slate-700">Event date (optional)<input className={field} type="date" value={form.eventDate} onChange={set("eventDate")} /></label>
    </div>
    <label className="block text-sm font-semibold text-slate-700">Your question<textarea className={field} rows={6} value={form.message} onChange={set("message")} required minLength={10} maxLength={4000} /></label>
    <label className="hidden" aria-hidden="true">Website<input tabIndex={-1} autoComplete="off" value={form.website} onChange={set("website")} /></label>
    {error && <p role="alert" className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">{error}</p>}
    <button type="submit" disabled={state === "sending"} className="rounded-xl px-5 py-2.5 font-bold text-white disabled:opacity-60" style={{ backgroundColor: accent }}>{state === "sending" ? "Sending…" : "Send question"}</button>
  </form>;
}
