"use client";
import Link from "next/link";
import { use, useEffect, useRef, useState } from "react";
import { SUPPORT_CATEGORIES, SUPPORT_PRIORITIES, SUPPORT_STATUS_LABELS, SUPPORT_STATUSES, supportCategoryLabel, type SupportStatus } from "@/lib/support";

type Attachment = { id: string; messageId: string; fileName: string; contentType: string; size: number };
type Message = { id: string; authorType: string; authorName: string; body: string; internal: boolean; createdAt: string; attachments: Attachment[] };
type Ticket = { id: string; number: number; organizationId: string; subject: string; category: string; area: string | null; priority: string; status: SupportStatus; assignedToUserId: string | null; createdByName: string; openedByStaff: boolean; createdAt: string; updatedAt: string; firstResponseAt: string | null; resolvedAt: string | null; reopenCount: number; satisfaction: number | null; satisfactionComment: string | null };
type Org = { id: string; name: string; slug: string; status: string; planTier: string; contactEmail: string | null; contactPhone: string | null; customDomain: string | null; createdAt: string; subscription: { status: string; planTier: string } | null; _count: { users: number; items: number; customers: number; orders: number } } | null;
type State = { percent: number; next: string; subscription: string; trialDays: number | null; expiredTrial: boolean; suspended: boolean; ownerReady: boolean; lastOwnerLogin: string | null; steps: { label: string; done: boolean }[] } | null;
type Detail = { ticket: Ticket; messages: Message[]; organization: Org; tenantState: State; history: { id: string; number: number; subject: string; status: SupportStatus; createdAt: string }[]; admins: { id: string; name: string }[]; me: string };
type Saved = { id: string; title: string; body: string };

const when = (iso: string) => new Date(iso).toLocaleString();

export default function SupportTicketPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const [d, setD] = useState<Detail | null>(null), [error, setError] = useState(""), [notice, setNotice] = useState(""), [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState<Saved[]>([]), [body, setBody] = useState(""), [internal, setInternal] = useState(false), [nextStatus, setNextStatus] = useState<string>("pending");
  const files = useRef<HTMLInputElement>(null);
  async function load() {
    const r = await fetch("/api/admin/support/tickets/" + encodeURIComponent(id), { cache: "no-store" }), b = await r.json();
    if (!r.ok) { setError(b.error || "Unable to load this ticket."); return; }
    setD(b);
  }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { void load(); fetch("/api/admin/support/responses", { cache: "no-store" }).then((r) => r.ok ? r.json() : { responses: [] }).then((b) => setSaved(b.responses || [])); }, [id]);

  async function update(change: Record<string, unknown>, message: string) {
    setBusy(true); setError(""); setNotice("");
    try { const r = await fetch("/api/admin/support/tickets/" + encodeURIComponent(id), { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(change) }), b = await r.json(); if (!r.ok) throw Error(b.error || "Update failed."); setNotice(message); await load(); }
    catch (e) { setError(e instanceof Error ? e.message : "Update failed."); } finally { setBusy(false); }
  }
  async function send(e: React.FormEvent) {
    e.preventDefault(); if (busy || !body.trim()) return; setBusy(true); setError(""); setNotice("");
    try {
      const fd = new FormData(); fd.set("body", body); fd.set("internal", String(internal)); if (nextStatus) fd.set("status", nextStatus);
      for (const f of Array.from(files.current?.files || [])) fd.append("files", f);
      const r = await fetch("/api/admin/support/tickets/" + encodeURIComponent(id), { method: "POST", body: fd }), b = await r.json();
      if (!r.ok) throw Error(b.error || "Unable to send.");
      setBody(""); if (files.current) files.current.value = ""; setNotice(internal ? "Internal note saved. The tenant cannot see it." : "Reply sent. The tenant will see it in Help & Support."); await load();
    } catch (err) { setError(err instanceof Error ? err.message : "Unable to send."); } finally { setBusy(false); }
  }

  if (error && !d) return <div className="space-y-4"><Link href="/admin/support" className="text-sm font-semibold text-blue-700">← Support Center</Link><p role="alert" className="rounded-xl bg-red-50 p-4 text-red-800">{error}</p></div>;
  if (!d) return <p className="text-sm text-slate-500">Loading ticket…</p>;
  const t = d.ticket, org = d.organization, s = d.tenantState;

  return <div className="space-y-5">
    <div className="flex flex-wrap items-center justify-between gap-3"><Link href="/admin/support" className="text-sm font-semibold text-blue-700">← Support Center</Link>{org && <div className="flex flex-wrap gap-2 text-sm"><Link href={"/admin/organizations/" + org.id} className="rounded-lg border bg-white px-3 py-2 font-semibold">Open tenant account</Link><Link href={"/admin/organizations/" + org.id + "/support"} className="rounded-lg border bg-white px-3 py-2 font-semibold">Support workspace / View as tenant</Link><Link href={"/admin/organizations/" + org.id + "/diagnostics"} className="rounded-lg bg-blue-700 px-3 py-2 font-semibold text-white">Run diagnostics</Link></div>}</div>
    <header className="platform-panel"><p className="text-xs font-bold uppercase tracking-wide text-blue-700">Ticket #{t.number} · {supportCategoryLabel(t.category)}{t.area ? " · " + t.area : ""}</p><h1 className="mt-1 break-words text-2xl font-bold text-slate-900">{t.subject}</h1><p className="mt-1 text-sm text-slate-600">Opened {when(t.createdAt)} by {t.openedByStaff ? "support on the tenant's behalf" : t.createdByName}{t.reopenCount ? " · reopened " + t.reopenCount + "×" : ""}{t.openedByStaff ? "" : t.firstResponseAt ? " · first reply " + when(t.firstResponseAt) : " · no reply yet"}</p>{t.satisfaction != null && <p className="mt-2 rounded-lg bg-emerald-50 p-2 text-sm text-emerald-900">Customer rating: <b>{t.satisfaction} / 5</b>{t.satisfactionComment ? " — " + t.satisfactionComment : ""}</p>}</header>
    {error && <p role="alert" className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-800">{error}</p>}
    {notice && <p role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">{notice}</p>}

    <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_340px]">
      <section className="space-y-4">
        <ol className="space-y-3">{d.messages.map((m) => <li key={m.id} className={"rounded-xl border p-4 " + (m.internal ? "border-amber-300 bg-amber-50" : m.authorType === "staff" ? "border-blue-200 bg-blue-50/50" : "bg-white")}>
          <div className="flex flex-wrap items-center justify-between gap-2 text-sm"><b>{m.authorName}{m.authorType === "staff" ? " (support)" : " (tenant)"}</b><span className="text-slate-500">{m.internal ? "INTERNAL NOTE · " : ""}{when(m.createdAt)}</span></div>
          <p className="mt-2 whitespace-pre-wrap break-words text-sm text-slate-800">{m.body}</p>
          {m.attachments.length > 0 && <div className="mt-3 flex flex-wrap gap-2">{m.attachments.map((a) => <a key={a.id} href={"/api/admin/support/attachments/" + a.id} target="_blank" rel="noreferrer" className="block w-36 overflow-hidden rounded-lg border bg-white"><img src={"/api/admin/support/attachments/" + a.id} alt={a.fileName} className="h-24 w-full object-cover" /><span className="block truncate px-2 py-1 text-xs">{a.fileName}</span></a>)}</div>}
        </li>)}</ol>
        <form onSubmit={send} className="platform-panel space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2"><div className="flex rounded-lg border p-1 text-sm"><button type="button" onClick={() => { setInternal(false); setNextStatus("pending"); }} className={"rounded-md px-3 py-1.5 " + (!internal ? "bg-blue-700 text-white" : "")}>Reply to tenant</button><button type="button" onClick={() => { setInternal(true); setNextStatus(""); }} className={"rounded-md px-3 py-1.5 " + (internal ? "bg-amber-500 text-white" : "")}>Internal note</button></div>
            {saved.length > 0 && <select aria-label="Insert saved response" value="" onChange={(e) => { const r = saved.find((x) => x.id === e.target.value); if (r) setBody((b) => (b ? b + "\n\n" : "") + r.body); }} className="rounded-lg border px-2 py-1.5 text-sm"><option value="">Insert saved response…</option>{saved.map((r) => <option key={r.id} value={r.id}>{r.title}</option>)}</select>}</div>
          <textarea aria-label={internal ? "Internal note" : "Reply"} value={body} onChange={(e) => setBody(e.target.value)} rows={6} maxLength={8000} placeholder={internal ? "Only the platform team can see internal notes." : "Write your reply to the tenant…"} className={"w-full rounded-lg border px-3 py-2 text-sm " + (internal ? "bg-amber-50" : "")} />
          <div className="flex flex-wrap items-center justify-between gap-3"><input ref={files} type="file" multiple accept="image/png,image/jpeg,image/gif,image/webp" aria-label="Attach screenshots" className="text-sm" />
            <div className="flex flex-wrap items-center gap-2"><label className="text-sm">After sending:<select value={nextStatus} onChange={(e) => setNextStatus(e.target.value)} className="ml-2 rounded-lg border px-2 py-1.5"><option value="">{internal ? "Keep current status" : "Waiting on customer"}</option>{SUPPORT_STATUSES.map((st) => <option key={st} value={st}>{SUPPORT_STATUS_LABELS[st]}</option>)}</select></label><button disabled={busy || !body.trim()} className={"rounded-lg px-4 py-2 text-sm font-semibold text-white disabled:opacity-50 " + (internal ? "bg-amber-600" : "bg-blue-700")}>{busy ? "Saving…" : internal ? "Save note" : "Send reply"}</button></div></div>
        </form>
      </section>

      <aside className="space-y-5">
        <section className="platform-panel space-y-3"><div className="platform-panel-title !mb-0"><div><p>TICKET</p><h2>Status & assignment</h2></div></div>
          <label className="block text-sm font-semibold">Status<select value={t.status} disabled={busy} onChange={(e) => update({ status: e.target.value }, "Status updated.")} className="mt-1 w-full rounded-lg border px-2 py-2 font-normal">{SUPPORT_STATUSES.map((st) => <option key={st} value={st}>{SUPPORT_STATUS_LABELS[st]}</option>)}</select></label>
          <label className="block text-sm font-semibold">Priority<select value={t.priority} disabled={busy} onChange={(e) => update({ priority: e.target.value }, "Priority updated.")} className="mt-1 w-full rounded-lg border px-2 py-2 font-normal">{SUPPORT_PRIORITIES.map((p) => <option key={p} value={p}>{p}</option>)}</select></label>
          <label className="block text-sm font-semibold">Category<select value={t.category} disabled={busy} onChange={(e) => update({ category: e.target.value }, "Category updated.")} className="mt-1 w-full rounded-lg border px-2 py-2 font-normal">{SUPPORT_CATEGORIES.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></label>
          <label className="block text-sm font-semibold">Assigned to<select value={t.assignedToUserId || ""} disabled={busy} onChange={(e) => update({ assignedToUserId: e.target.value || null }, "Assignment updated.")} className="mt-1 w-full rounded-lg border px-2 py-2 font-normal"><option value="">Unassigned</option>{d.admins.map((a) => <option key={a.id} value={a.id}>{a.name}{a.id === d.me ? " (me)" : ""}</option>)}</select></label>
          {t.assignedToUserId !== d.me && <button type="button" disabled={busy} onClick={() => update({ assignedToUserId: d.me }, "Assigned to you.")} className="w-full rounded-lg border px-3 py-2 text-sm font-semibold">Assign to me</button>}
        </section>
        {org ? <section className="platform-panel space-y-3"><div className="platform-panel-title !mb-0"><div><p>TENANT</p><h2 className="break-words">{org.name}</h2><small>/{org.slug}{org.customDomain ? " · " + org.customDomain : ""}</small></div></div>
          <dl className="grid grid-cols-2 gap-2 text-sm"><dt className="text-slate-500">Plan</dt><dd className="font-semibold">{org.subscription?.planTier || org.planTier}</dd><dt className="text-slate-500">Account</dt><dd className={"font-semibold " + (org.status === "suspended" ? "text-red-700" : "")}>{org.status}</dd><dt className="text-slate-500">Subscription</dt><dd className="font-semibold">{s?.subscription || "no record"}{s?.trialDays != null ? (s.expiredTrial ? " (trial ended)" : " (" + s.trialDays + " days left)") : ""}</dd><dt className="text-slate-500">Owner sign-in</dt><dd className="font-semibold">{s?.ownerReady ? (s.lastOwnerLogin ? new Date(s.lastOwnerLogin).toLocaleDateString() : "never") : "needs password change"}</dd><dt className="text-slate-500">Email</dt><dd className="break-all">{org.contactEmail || "—"}</dd><dt className="text-slate-500">Phone</dt><dd>{org.contactPhone || "—"}</dd><dt className="text-slate-500">Records</dt><dd>{org._count.items} items · {org._count.orders} orders · {org._count.users} users</dd></dl>
          {s && <div><div className="flex justify-between text-sm"><span className="font-semibold">Setup progress</span><span>{s.percent}%</span></div><div className="mt-1 h-2 overflow-hidden rounded-full bg-slate-100"><div className="h-full bg-emerald-500" style={{ width: s.percent + "%" }} /></div><p className="mt-1 text-xs text-slate-600">Next: {s.next}</p></div>}
        </section> : <p className="rounded-xl bg-amber-50 p-3 text-sm text-amber-900">The tenant for this ticket is no longer available.</p>}
        <section className="platform-panel"><div className="platform-panel-title"><div><p>HISTORY</p><h2>Previous requests</h2></div></div>{!d.history.length ? <p className="text-sm text-slate-500">This is the tenant&apos;s first request.</p> : <ul className="space-y-2 text-sm">{d.history.map((h) => <li key={h.id}><Link href={"/admin/support/" + h.id} className="flex justify-between gap-2 hover:underline"><span className="truncate">#{h.number} {h.subject}</span><span className="shrink-0 text-slate-500">{SUPPORT_STATUS_LABELS[h.status]}</span></Link></li>)}</ul>}</section>
      </aside>
    </div>
  </div>;
}
