"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { SUPPORT_AREAS, SUPPORT_CATEGORIES, supportCategoryLabel } from "@/lib/support";

type Article = { id: string; slug: string; title: string; category: string; summary: string; body: string };
type TicketRow = { id: string; number: number; subject: string; category: string; status: string; priority: string; createdByName: string; openedByStaff?: boolean; createdAt: string; updatedAt: string; tenantUnread: boolean; satisfaction: number | null };
type Attachment = { id: string; fileName: string };
type Detail = { ticket: TicketRow & { area: string | null; satisfactionComment: string | null; resolvedAt: string | null }; messages: { id: string; authorType: string; authorName: string; body: string; createdAt: string; attachments: Attachment[] }[] };

const TENANT_STATUS: Record<string, [string, string]> = {
  open: ["We're working on it", "bg-blue-100 text-blue-800"],
  pending: ["Waiting for your reply", "bg-amber-100 text-amber-900"],
  resolved: ["Resolved", "bg-emerald-100 text-emerald-800"],
  closed: ["Closed", "bg-slate-100 text-slate-600"],
};
const URGENCY: [string, string][] = [["low", "Low — whenever you can"], ["normal", "Normal"], ["high", "High — it's affecting bookings today"], ["urgent", "Urgent — my business can't operate"]];

export default function HelpSupportPage() {
  const [articles, setArticles] = useState<Article[]>([]), [search, setSearch] = useState(""), [openArticle, setOpenArticle] = useState("");
  const [tickets, setTickets] = useState<TicketRow[]>([]), [supportView, setSupportView] = useState(false), [loaded, setLoaded] = useState(false);
  const [mode, setMode] = useState<"home" | "new" | "ticket">("home"), [category, setCategory] = useState("other"), [selected, setSelected] = useState<Detail | null>(null);
  const [error, setError] = useState(""), [notice, setNotice] = useState(""), [busy, setBusy] = useState(false);
  const newForm = useRef<HTMLFormElement>(null), replyFiles = useRef<HTMLInputElement>(null);
  const [reply, setReply] = useState(""), [rating, setRating] = useState(0), [ratingComment, setRatingComment] = useState("");

  async function loadTickets() {
    const r = await fetch("/api/support/tickets", { cache: "no-store" }), b = await r.json().catch(() => ({}));
    if (r.ok) { setTickets(b.tickets || []); setSupportView(Boolean(b.viewer?.supportView)); } else setError(b.error || "Unable to load your support requests.");
    setLoaded(true);
  }
  useEffect(() => {
    void loadTickets();
    fetch("/api/support/articles", { cache: "no-store" }).then((r) => r.ok ? r.json() : { articles: [] }).then((b) => setArticles(b.articles || []));
  }, []);
  const filtered = useMemo(() => { const n = search.trim().toLowerCase(); return n ? articles.filter((a) => (a.title + " " + a.summary + " " + a.body).toLowerCase().includes(n)) : articles; }, [articles, search]);

  async function openTicket(id: string) {
    setError(""); setNotice(""); setBusy(true);
    try { const r = await fetch("/api/support/tickets/" + encodeURIComponent(id), { cache: "no-store" }), b = await r.json(); if (!r.ok) throw Error(b.error || "Unable to open this request."); setSelected(b); setMode("ticket"); setReply(""); setRating(b.ticket.satisfaction || 0); setRatingComment(b.ticket.satisfactionComment || ""); void loadTickets(); }
    catch (e) { setError(e instanceof Error ? e.message : "Unable to open this request."); } finally { setBusy(false); }
  }
  async function submitNew(e: React.FormEvent) {
    e.preventDefault(); if (!newForm.current || busy) return; setBusy(true); setError(""); setNotice("");
    try { const r = await fetch("/api/support/tickets", { method: "POST", body: new FormData(newForm.current) }), b = await r.json(); if (!r.ok) throw Error(b.error || "Unable to send your request."); newForm.current.reset(); setNotice("Thanks! Request #" + b.ticket.number + " was sent to Party Rental CRM support. We'll reply here."); await loadTickets(); await openTicket(b.ticket.id); }
    catch (err) { setError(err instanceof Error ? err.message : "Unable to send your request."); } finally { setBusy(false); }
  }
  async function sendReply(e: React.FormEvent) {
    e.preventDefault(); if (!selected || !reply.trim() || busy) return; setBusy(true); setError(""); setNotice("");
    try { const fd = new FormData(); fd.set("body", reply); for (const f of Array.from(replyFiles.current?.files || [])) fd.append("files", f); const r = await fetch("/api/support/tickets/" + selected.ticket.id, { method: "POST", body: fd }), b = await r.json(); if (!r.ok) throw Error(b.error || "Unable to send your reply."); if (replyFiles.current) replyFiles.current.value = ""; await openTicket(selected.ticket.id); setNotice(b.reopened ? "Your request was reopened and support has been notified." : "Reply sent."); }
    catch (err) { setError(err instanceof Error ? err.message : "Unable to send your reply."); } finally { setBusy(false); }
  }
  async function action(payload: Record<string, unknown>, message: string) {
    if (!selected || busy) return; setBusy(true); setError(""); setNotice("");
    try { const r = await fetch("/api/support/tickets/" + selected.ticket.id, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) }), b = await r.json(); if (!r.ok) throw Error(b.error || "Request failed."); await openTicket(selected.ticket.id); setNotice(message); }
    catch (err) { setError(err instanceof Error ? err.message : "Request failed."); } finally { setBusy(false); }
  }
  function startRequest(cat: string) { setCategory(cat); setMode("new"); setError(""); setNotice(""); }

  const t = selected?.ticket;
  return <div className="friendly-admin-page space-y-5">
    <div className="flex flex-wrap items-end justify-between gap-3"><div><h1 className="!text-[28px] font-bold text-[#1a1a1a]">Help & Support</h1><p className="mt-1 text-sm text-slate-600">Find quick answers, or send a request to the Party Rental CRM support team.</p></div>{mode !== "home" && <button type="button" onClick={() => { setMode("home"); setSelected(null); }} className="friendly-admin-secondary">← Back to Help & Support</button>}</div>
    {supportView && <p role="status" className="rounded-lg border border-violet-200 bg-violet-50 p-3 text-sm text-violet-900">You are viewing this tenant through platform support. Reply to tickets from the Support Center; requests can&apos;t be sent from here.</p>}
    {error && <p role="alert" className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800">{error}</p>}
    {notice && <p role="status" className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">{notice}</p>}

    {mode === "home" && <>
      <div className="grid gap-3 md:grid-cols-3">
        <button type="button" disabled={supportView} onClick={() => startRequest("other")} className="rounded-lg border-2 border-[#1f6b35] bg-[#1f6b35] p-5 text-left text-white disabled:opacity-50"><b className="block text-lg">Report a problem</b><span className="mt-1 block text-sm text-green-50">Tell us what&apos;s wrong. Screenshots help us fix it faster.</span></button>
        <button type="button" disabled={supportView} onClick={() => startRequest("setup")} className="rounded-lg border-2 border-[#1f6b35] bg-white p-5 text-left text-[#1f6b35] disabled:opacity-50"><b className="block text-lg">Get help setting up</b><span className="mt-1 block text-sm">We&apos;ll help with inventory, prices, delivery, taxes or your website.</span></button>
        <a href="#my-requests" className="rounded-lg border-2 border-slate-200 bg-white p-5 text-left"><b className="block text-lg text-slate-900">My requests</b><span className="mt-1 block text-sm text-slate-600">{tickets.length ? tickets.length + " request" + (tickets.length === 1 ? "" : "s") + (tickets.some((x) => x.tenantUnread) ? " · new reply waiting" : "") : "See replies and the status of your requests."}</span></a>
      </div>

      <section className="friendly-admin-card space-y-3"><h2 className="text-lg font-bold">Search help articles</h2><input aria-label="Search help articles" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="For example: password, delivery, website, tax" className="w-full rounded-md border px-3 py-2.5 text-sm" />
        <ul className="divide-y rounded-lg border bg-white">{filtered.map((a) => <li key={a.id}><button type="button" aria-expanded={openArticle === a.id} onClick={() => setOpenArticle(openArticle === a.id ? "" : a.id)} className="flex w-full items-start justify-between gap-3 p-4 text-left"><div><b className="block text-slate-900">{a.title}</b><span className="text-sm text-slate-600">{a.summary}</span></div><span className="text-xl text-slate-400">{openArticle === a.id ? "−" : "+"}</span></button>{openArticle === a.id && <div className="border-t bg-slate-50 p-4"><p className="whitespace-pre-wrap text-sm leading-6 text-slate-800">{a.body}</p><p className="mt-3 text-sm">Still stuck? <button type="button" disabled={supportView} onClick={() => startRequest(a.category)} className="font-semibold text-[#1f6b35] underline disabled:opacity-50">Ask support about this</button></p></div>}</li>)}{!filtered.length && <li className="p-4 text-sm text-slate-500">No articles match &quot;{search}&quot;. Send us a request and we&apos;ll help.</li>}</ul></section>

      <section id="my-requests" className="friendly-admin-card"><h2 className="mb-3 text-lg font-bold">My requests</h2>{!loaded ? <p className="text-sm text-slate-500">Loading…</p> : !tickets.length ? <p className="text-sm text-slate-600">You haven&apos;t sent any support requests yet.</p> : <ul className="divide-y rounded-lg border bg-white">{tickets.map((x) => { const [label, cls] = TENANT_STATUS[x.status] || [x.status, ""]; return <li key={x.id}><button type="button" onClick={() => openTicket(x.id)} className="flex w-full flex-wrap items-center justify-between gap-2 p-4 text-left hover:bg-slate-50"><div className="min-w-0"><span className="text-xs font-bold text-slate-500">#{x.number}</span> <b className="text-slate-900">{x.subject}</b>{x.tenantUnread && <span className="ml-2 rounded-full bg-[#1f6b35] px-2 py-0.5 text-[10px] font-bold text-white">NEW REPLY</span>}<p className="text-xs text-slate-500">{supportCategoryLabel(x.category)} · {x.openedByStaff ? "opened by Party Rental CRM Support" : "sent by " + x.createdByName} · updated {new Date(x.updatedAt).toLocaleString()}</p></div><span className={"rounded-full px-3 py-1 text-xs font-semibold " + cls}>{label}</span></button></li>; })}</ul>}</section>
    </>}

    {mode === "new" && <form ref={newForm} onSubmit={submitNew} className="friendly-admin-card max-w-3xl space-y-4">
      <h2 className="text-lg font-bold">Send a request to support</h2>
      <p className="text-sm text-slate-600">Explain what you were trying to do and what happened instead. Never include card numbers or passwords.</p>
      <div className="grid gap-4 sm:grid-cols-2">
        <label className="text-sm font-semibold">What is this about?<select name="category" value={category} onChange={(e) => setCategory(e.target.value)} className="mt-1 block w-full rounded-md border px-3 py-2.5 font-normal">{SUPPORT_CATEGORIES.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></label>
        <label className="text-sm font-semibold">Which page or department?<select name="area" defaultValue="" className="mt-1 block w-full rounded-md border px-3 py-2.5 font-normal"><option value="">Not sure</option>{SUPPORT_AREAS.map((a) => <option key={a} value={a}>{a}</option>)}</select></label>
      </div>
      <label className="block text-sm font-semibold">How urgent is it?<select name="priority" defaultValue="normal" className="mt-1 block w-full rounded-md border px-3 py-2.5 font-normal">{URGENCY.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></label>
      <label className="block text-sm font-semibold">Short title<input name="subject" required maxLength={160} placeholder={category === "setup" ? "Help me set up delivery fees" : "Customer can't finish checkout"} className="mt-1 block w-full rounded-md border px-3 py-2.5 font-normal" /></label>
      <label className="block text-sm font-semibold">Describe the problem<textarea name="body" required rows={7} maxLength={8000} placeholder={"What were you trying to do?\nWhat happened instead? Any message on screen?\nWhich customer, order or item (if any)?"} className="mt-1 block w-full rounded-md border px-3 py-2.5 font-normal" /></label>
      <label className="block text-sm font-semibold">Screenshots (optional, up to 3 images, 2 MB each)<input name="files" type="file" multiple accept="image/png,image/jpeg,image/gif,image/webp" className="mt-1 block text-sm font-normal" /></label>
      <div className="flex justify-end gap-2"><button type="button" onClick={() => setMode("home")} className="friendly-admin-secondary">Cancel</button><button disabled={busy || supportView} className="friendly-admin-primary disabled:opacity-50">{busy ? "Sending…" : "Send request"}</button></div>
    </form>}

    {mode === "ticket" && t && <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_300px]">
      <section className="space-y-3">
        <div className="friendly-admin-card"><p className="text-xs font-bold uppercase text-slate-500">Request #{t.number} · {supportCategoryLabel(t.category)}{t.area ? " · " + t.area : ""}</p><h2 className="mt-1 text-xl font-bold">{t.subject}</h2><span className={"mt-2 inline-block rounded-full px-3 py-1 text-xs font-semibold " + (TENANT_STATUS[t.status]?.[1] || "")}>{TENANT_STATUS[t.status]?.[0] || t.status}</span></div>
        <ol className="space-y-3">{selected!.messages.map((m) => <li key={m.id} className={"rounded-lg border p-4 " + (m.authorType === "staff" ? "border-green-200 bg-green-50" : "bg-white")}><div className="flex flex-wrap justify-between gap-2 text-sm"><b>{m.authorName}</b><span className="text-slate-500">{new Date(m.createdAt).toLocaleString()}</span></div><p className="mt-2 whitespace-pre-wrap break-words text-sm text-slate-800">{m.body}</p>{m.attachments.length > 0 && <div className="mt-3 flex flex-wrap gap-2">{m.attachments.map((a) => <a key={a.id} href={"/api/support/attachments/" + a.id} target="_blank" rel="noreferrer" className="block w-32 overflow-hidden rounded border bg-white"><img src={"/api/support/attachments/" + a.id} alt={a.fileName} className="h-20 w-full object-cover" /><span className="block truncate px-2 py-1 text-xs">{a.fileName}</span></a>)}</div>}</li>)}</ol>
        {t.status !== "closed" ? <form onSubmit={sendReply} className="friendly-admin-card space-y-3"><label className="block text-sm font-semibold">{t.status === "resolved" ? "Still having trouble? Reply to reopen this request" : "Reply to support"}<textarea value={reply} onChange={(e) => setReply(e.target.value)} rows={4} maxLength={8000} className="mt-1 block w-full rounded-md border px-3 py-2.5 font-normal" /></label><div className="flex flex-wrap items-center justify-between gap-2"><input ref={replyFiles} type="file" multiple accept="image/png,image/jpeg,image/gif,image/webp" aria-label="Attach screenshots" className="text-sm" /><button disabled={busy || supportView || !reply.trim()} className="friendly-admin-primary disabled:opacity-50">{busy ? "Sending…" : "Send reply"}</button></div></form> : <p className="rounded-lg bg-slate-100 p-3 text-sm text-slate-700">This request is closed. If you still need help, <button type="button" onClick={() => startRequest(t.category)} className="font-semibold underline">start a new request</button>.</p>}
      </section>
      <aside className="space-y-3">
        <div className="friendly-admin-card space-y-2 text-sm"><p><b>Sent by:</b> {t.openedByStaff ? "Party Rental CRM Support" : t.createdByName}</p><p><b>Opened:</b> {new Date(t.createdAt).toLocaleString()}</p>{t.resolvedAt && <p><b>Resolved:</b> {new Date(t.resolvedAt).toLocaleString()}</p>}
          {(t.status === "open" || t.status === "pending") && <button type="button" disabled={busy || supportView} onClick={() => action({ action: "resolve" }, "Marked as resolved. Thanks for letting us know!")} className="friendly-admin-secondary w-full disabled:opacity-50">My problem is solved</button>}
          {t.status === "resolved" && <button type="button" disabled={busy || supportView} onClick={() => action({ action: "reopen" }, "Request reopened. Support has been notified.")} className="friendly-admin-secondary w-full disabled:opacity-50">Reopen this request</button>}
        </div>
        {(t.status === "resolved" || t.status === "closed") && <div className="friendly-admin-card space-y-2"><b className="block text-sm">How did we do?</b><div className="flex gap-1" role="radiogroup" aria-label="Rate support from 1 to 5">{[1, 2, 3, 4, 5].map((n) => <button key={n} type="button" role="radio" aria-checked={rating === n} aria-label={n + " out of 5"} onClick={() => setRating(n)} className={"h-9 w-9 rounded-full border text-sm font-bold " + (rating >= n ? "border-amber-400 bg-amber-300" : "bg-white")}>{n}</button>)}</div><textarea value={ratingComment} onChange={(e) => setRatingComment(e.target.value)} rows={2} maxLength={1000} placeholder="Anything we could do better? (optional)" className="block w-full rounded-md border px-3 py-2 text-sm" /><button type="button" disabled={busy || supportView || !rating} onClick={() => action({ action: "rate", satisfaction: rating, comment: ratingComment }, "Thanks for your feedback!")} className="friendly-admin-primary w-full disabled:opacity-50">{t.satisfaction ? "Update rating" : "Send rating"}</button></div>}
      </aside>
    </div>}
  </div>;
}
