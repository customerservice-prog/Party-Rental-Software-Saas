"use client";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { formatDuration, SUPPORT_CATEGORIES, SUPPORT_PRIORITIES, SUPPORT_STATUS_LABELS, supportCategoryLabel, type SupportStatus } from "@/lib/support";

type Org = { id: string; name: string; slug: string; status: string; planTier: string } | null;
type Row = { id: string; number: number; subject: string; category: string; priority: string; status: SupportStatus; assignedToUserId: string | null; staffUnread: boolean; unanswered: boolean; createdByName: string; openedByStaff: boolean; updatedAt: string; createdAt: string; organization: Org; satisfaction: number | null };
type Metrics = { open: number; pending: number; urgentActive: number; unassignedActive: number; unanswered: number; newReplies: number; createdLast30: number; resolvedLast30: number; reopenedLast30: number; medianFirstResponseMs: number | null; medianResolutionMs: number | null; satisfactionAverage: number | null; satisfactionCount: number; topCategories: { category: string; label: string; count: number }[] };
type Admin = { id: string; name: string; username: string };
type Data = { rows: Row[]; total: number; page: number; pageSize: number; metrics: Metrics; admins: Admin[]; me: string };

const priorityStyle: Record<string, string> = { urgent: "bg-red-100 text-red-800", high: "bg-amber-100 text-amber-800", normal: "bg-slate-100 text-slate-700", low: "bg-slate-50 text-slate-500" };
const statusStyle: Record<string, string> = { open: "bg-blue-100 text-blue-800", pending: "bg-violet-100 text-violet-800", resolved: "bg-emerald-100 text-emerald-800", closed: "bg-slate-100 text-slate-600" };
function ago(iso: string) { const m = Math.round((Date.now() - new Date(iso).getTime()) / 60000); if (m < 60) return m + "m ago"; const h = Math.round(m / 60); return h < 48 ? h + "h ago" : Math.round(h / 24) + "d ago"; }

export default function SupportCenterPage() {
  const [data, setData] = useState<Data | null>(null), [error, setError] = useState(""), [busy, setBusy] = useState(false);
  const [status, setStatus] = useState("active"), [priority, setPriority] = useState(""), [category, setCategory] = useState(""), [assignee, setAssignee] = useState(""), [unread, setUnread] = useState(false), [q, setQ] = useState(""), [query, setQuery] = useState(""), [page, setPage] = useState(1);
  const [creating, setCreating] = useState(false);
  async function load() {
    setBusy(true); setError("");
    try {
      const params = new URLSearchParams({ status, priority, category, assignee, q: query, page: String(page), ...(unread ? { unread: "1" } : {}) });
      const r = await fetch("/api/admin/support/tickets?" + params, { cache: "no-store" }), b = await r.json();
      if (!r.ok) throw Error(b.error || "Unable to load support tickets.");
      setData(b);
    } catch (e) { setError(e instanceof Error ? e.message : "Unable to load support tickets."); } finally { setBusy(false); }
  }
  const [ready, setReady] = useState(false);
  // Links such as the diagnostics page can pre-fill the search (?q=tenant).
  useEffect(() => { const initial = new URLSearchParams(window.location.search).get("q") || ""; if (initial) { setQ(initial); setQuery(initial); setStatus("all"); } setReady(true); }, []);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { if (ready) void load(); }, [ready, status, priority, category, assignee, unread, query, page]);
  const m = data?.metrics, adminName = (id: string | null) => !id ? "Unassigned" : data?.admins.find((a) => a.id === id)?.name || "Team member";

  return <div className="space-y-6">
    <section className="support-hero">
      <div><p className="support-hero-label">PLATFORM SUPPORT</p><h1>Support Center</h1><p className="support-hero-description">Every tenant request in one queue: conversations, internal notes, screenshots, assignment and response times. Open the tenant&apos;s account straight from any ticket.</p>
        <div className="platform-command-actions"><button type="button" onClick={() => setCreating(true)} className="platform-white-action">+ New ticket for a tenant</button><Link href="/admin/support/library" className="platform-outline-action">Help articles & saved responses</Link></div></div>
      <div className="platform-command-snapshot"><small>WAITING ON SUPPORT</small><div><strong>{m ? m.open : "—"}</strong><span>{m ? m.newReplies + " with new replies" : ""}</span></div><p>{m ? (m.unanswered ? m.unanswered + " unanswered for over 4 hours" : "No requests waiting over 4 hours") : "Loading…"}</p><p>{m ? m.urgentActive + " urgent · " + m.unassignedActive + " unassigned" : ""}</p></div>
    </section>

    {error && <p role="alert" className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-800">{error}</p>}
    {m && m.unanswered > 0 && <div role="status" className="rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900"><b>{m.unanswered} request{m.unanswered === 1 ? " has" : "s have"} waited more than 4 hours without a reply.</b> <button type="button" className="ml-2 font-semibold underline" onClick={() => { setStatus("open"); setPage(1); }}>Show waiting requests</button></div>}

    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
      {[["First response (median, 30 days)", formatDuration(m?.medianFirstResponseMs ?? null)], ["Resolution time (median, 30 days)", formatDuration(m?.medianResolutionMs ?? null)], ["Customer satisfaction", m?.satisfactionAverage != null ? m.satisfactionAverage + " / 5" : "—", m ? m.satisfactionCount + " ratings in 30 days" : ""], ["Resolved in 30 days", m ? String(m.resolvedLast30) : "—", m ? "of " + m.createdLast30 + " new requests" : ""], ["Reopened in 30 days", m ? String(m.reopenedLast30) : "—"]].map(([label, value, detail]) => <div key={label} className="console-metric rounded-2xl border bg-white"><p className="console-metric-head">{label}</p><p className="console-metric-value mt-2">{value}</p>{detail && <p className="console-metric-detail mt-1">{detail}</p>}</div>)}
    </div>

    <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_300px]">
      <section className="platform-panel">
        <div className="platform-panel-title"><div><p>TICKET QUEUE</p><h2>{data ? data.total + " request" + (data.total === 1 ? "" : "s") : "Requests"}</h2><small>New replies appear first.</small></div></div>
        <form className="mb-4 grid gap-2 md:grid-cols-[minmax(0,1fr)_auto]" onSubmit={(e) => { e.preventDefault(); setPage(1); setQuery(q); }}>
          <input aria-label="Search tickets" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search by ticket #, subject, tenant or person" className="rounded-lg border px-3 py-2.5 text-sm" />
          <button className="rounded-lg bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white">Search</button>
        </form>
        <div className="mb-4 flex flex-wrap items-center gap-2 text-sm">
          <select aria-label="Status" value={status} onChange={(e) => { setStatus(e.target.value); setPage(1); }} className="rounded-lg border px-2 py-2"><option value="active">Active (open + waiting on customer)</option>{(Object.keys(SUPPORT_STATUS_LABELS) as SupportStatus[]).map((s) => <option key={s} value={s}>{SUPPORT_STATUS_LABELS[s]}</option>)}<option value="all">All requests</option></select>
          <select aria-label="Priority" value={priority} onChange={(e) => { setPriority(e.target.value); setPage(1); }} className="rounded-lg border px-2 py-2"><option value="">Any priority</option>{SUPPORT_PRIORITIES.map((p) => <option key={p} value={p}>{p[0].toUpperCase() + p.slice(1)}</option>)}</select>
          <select aria-label="Category" value={category} onChange={(e) => { setCategory(e.target.value); setPage(1); }} className="rounded-lg border px-2 py-2"><option value="">Any category</option>{SUPPORT_CATEGORIES.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>
          <select aria-label="Assigned to" value={assignee} onChange={(e) => { setAssignee(e.target.value); setPage(1); }} className="rounded-lg border px-2 py-2"><option value="">Anyone</option><option value="me">Assigned to me</option><option value="unassigned">Unassigned</option>{data?.admins.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}</select>
          <label className="flex items-center gap-2"><input type="checkbox" checked={unread} onChange={(e) => { setUnread(e.target.checked); setPage(1); }} /> Only new replies</label>
        </div>
        {busy && !data ? <p className="text-sm text-slate-500">Loading support requests…</p> : !data?.rows.length ? <div className="rounded-xl border border-dashed p-8 text-center text-sm text-slate-500">No support requests match these filters.</div> :
          <ul className="divide-y rounded-xl border">{data.rows.map((t) => <li key={t.id}><Link href={"/admin/support/" + t.id} className={"grid gap-2 p-4 hover:bg-slate-50 md:grid-cols-[minmax(0,1fr)_auto] " + (t.staffUnread ? "bg-blue-50/40" : "")}>
            <div className="min-w-0"><div className="flex flex-wrap items-center gap-2"><span className="text-xs font-bold text-slate-500">#{t.number}</span><b className="truncate text-slate-900">{t.subject}</b>{t.staffUnread && <span className="rounded-full bg-blue-600 px-2 py-0.5 text-[10px] font-bold text-white">NEW REPLY</span>}{t.unanswered && <span className="rounded-full bg-amber-500 px-2 py-0.5 text-[10px] font-bold text-white">WAITING 4H+</span>}</div>
              <p className="mt-1 truncate text-sm text-slate-600">{t.organization?.name || "Unknown tenant"}{t.organization ? " · " + t.organization.planTier + (t.organization.status === "suspended" ? " · SUSPENDED" : "") : ""} · {t.openedByStaff ? "Opened by support" : t.createdByName} · {supportCategoryLabel(t.category)}</p></div>
            <div className="flex flex-wrap items-center gap-2 text-xs md:justify-end"><span className={"rounded-full px-2 py-1 font-semibold " + (priorityStyle[t.priority] || "")}>{t.priority}</span><span className={"rounded-full px-2 py-1 font-semibold " + (statusStyle[t.status] || "")}>{SUPPORT_STATUS_LABELS[t.status] || t.status}</span><span className="text-slate-500">{adminName(t.assignedToUserId)}</span><span className="text-slate-400">{ago(t.updatedAt)}</span></div>
          </Link></li>)}</ul>}
        {data && data.total > data.pageSize && <div className="mt-4 flex items-center justify-between text-sm"><span>Page {data.page} of {Math.ceil(data.total / data.pageSize)}</span><div className="flex gap-2"><button type="button" disabled={page <= 1} onClick={() => setPage((p) => p - 1)} className="rounded-lg border px-3 py-2 disabled:opacity-40">Previous</button><button type="button" disabled={page >= Math.ceil(data.total / data.pageSize)} onClick={() => setPage((p) => p + 1)} className="rounded-lg border px-3 py-2 disabled:opacity-40">Next</button></div></div>}
      </section>
      <aside className="space-y-5">
        <section className="platform-panel"><div className="platform-panel-title"><div><p>LAST 30 DAYS</p><h2>Frequently reported</h2></div></div>{!m?.topCategories.length ? <p className="text-sm text-slate-500">No requests in the last 30 days.</p> : <ul className="space-y-2 text-sm">{m.topCategories.map((c) => <li key={c.category}><button type="button" onClick={() => { setCategory(c.category); setStatus("all"); setPage(1); }} className="flex w-full items-center justify-between rounded-lg px-2 py-1.5 text-left hover:bg-slate-50"><span>{c.label}</span><b>{c.count}</b></button></li>)}</ul>}</section>
        <section className="platform-panel"><div className="platform-panel-title"><div><p>RIGHT NOW</p><h2>Workload</h2></div></div><dl className="space-y-2 text-sm">{[["Waiting on support", m?.open], ["Waiting on customer", m?.pending], ["Urgent and active", m?.urgentActive], ["Unassigned and active", m?.unassignedActive]].map(([l, v]) => <div key={String(l)} className="flex justify-between"><dt className="text-slate-600">{l}</dt><dd className="font-bold">{v ?? "—"}</dd></div>)}</dl></section>
      </aside>
    </div>
    {creating && <NewTicketDialog onClose={() => setCreating(false)} />}
  </div>;
}

function NewTicketDialog({ onClose }: { onClose: () => void }) {
  const [q, setQ] = useState(""), [tenants, setTenants] = useState<{ id: string; name: string; slug: string }[]>([]), [tenantId, setTenantId] = useState(""), [busy, setBusy] = useState(false), [error, setError] = useState("");
  const form = useRef<HTMLFormElement>(null);
  useEffect(() => { const t = setTimeout(async () => { const r = await fetch("/api/admin/support/tenants?q=" + encodeURIComponent(q), { cache: "no-store" }); if (r.ok) setTenants((await r.json()).tenants); }, 250); return () => clearTimeout(t); }, [q]);
  async function submit(e: React.FormEvent) {
    e.preventDefault(); if (!form.current || busy) return; setBusy(true); setError("");
    try { const fd = new FormData(form.current); fd.set("organizationId", tenantId); const r = await fetch("/api/admin/support/tickets", { method: "POST", body: fd }), b = await r.json(); if (!r.ok) throw Error(b.error || "Unable to open the ticket."); window.location.href = "/admin/support/" + b.ticket.id; } catch (err) { setError(err instanceof Error ? err.message : "Unable to open the ticket."); setBusy(false); }
  }
  return <div role="dialog" aria-modal="true" aria-label="New ticket for a tenant" className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-slate-900/50 p-4"><form ref={form} onSubmit={submit} className="my-10 w-full max-w-2xl space-y-4 rounded-2xl bg-white p-6 shadow-2xl">
    <div className="flex items-start justify-between"><div><h2 className="text-xl font-bold">New ticket for a tenant</h2><p className="text-sm text-slate-600">Use this after a phone call or email. The tenant sees it in Help & Support and can reply.</p></div><button type="button" onClick={onClose} aria-label="Close" className="text-2xl text-slate-400">×</button></div>
    {error && <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-800">{error}</p>}
    <label className="block text-sm font-semibold">Tenant<input value={q} onChange={(e) => { setQ(e.target.value); setTenantId(""); }} placeholder="Search by company, website name or email" className="mt-1 w-full rounded-lg border px-3 py-2 font-normal" /></label>
    <div className="max-h-40 overflow-y-auto rounded-lg border">{tenants.map((t) => <button type="button" key={t.id} onClick={() => { setTenantId(t.id); setQ(t.name); }} className={"block w-full px-3 py-2 text-left text-sm hover:bg-slate-50 " + (tenantId === t.id ? "bg-blue-50 font-semibold" : "")}>{t.name} <span className="text-slate-500">/{t.slug}</span></button>)}{!tenants.length && <p className="p-3 text-sm text-slate-500">No tenants match.</p>}</div>
    <label className="block text-sm font-semibold">Title<input name="subject" required maxLength={160} className="mt-1 w-full rounded-lg border px-3 py-2 font-normal" /></label>
    <div className="grid gap-3 sm:grid-cols-2"><label className="text-sm font-semibold">Category<select name="category" className="mt-1 w-full rounded-lg border px-3 py-2 font-normal">{SUPPORT_CATEGORIES.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></label><label className="text-sm font-semibold">Priority<select name="priority" defaultValue="normal" className="mt-1 w-full rounded-lg border px-3 py-2 font-normal">{SUPPORT_PRIORITIES.map((p) => <option key={p} value={p}>{p}</option>)}</select></label></div>
    <label className="block text-sm font-semibold">First message to the tenant<textarea name="body" required rows={5} maxLength={8000} className="mt-1 w-full rounded-lg border px-3 py-2 font-normal" /></label>
    <label className="block text-sm font-semibold">Screenshots (optional, up to 3)<input name="files" type="file" multiple accept="image/png,image/jpeg,image/gif,image/webp" className="mt-1 block text-sm font-normal" /></label>
    <div className="flex justify-end gap-2"><button type="button" onClick={onClose} className="rounded-lg border px-4 py-2">Cancel</button><button disabled={busy || !tenantId} className="rounded-lg bg-blue-700 px-4 py-2 font-semibold text-white disabled:opacity-50">{busy ? "Opening…" : "Open ticket"}</button></div>
  </form></div>;
}
