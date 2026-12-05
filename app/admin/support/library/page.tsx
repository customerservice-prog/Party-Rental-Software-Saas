"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { SUPPORT_CATEGORIES, supportCategoryLabel } from "@/lib/support";

type Article = { id: string; slug: string; title: string; category: string; summary: string; body: string; published: boolean; updatedAt: string };
type Saved = { id: string; title: string; body: string; updatedAt: string };
const emptyArticle = { id: "", title: "", category: "account", summary: "", body: "", published: true };

export default function SupportLibraryPage() {
  const [tab, setTab] = useState<"articles" | "responses">("articles");
  const [articles, setArticles] = useState<Article[]>([]), [responses, setResponses] = useState<Saved[]>([]);
  const [article, setArticle] = useState<typeof emptyArticle | null>(null), [response, setResponse] = useState<{ id: string; title: string; body: string } | null>(null);
  const [error, setError] = useState(""), [notice, setNotice] = useState(""), [busy, setBusy] = useState(false);
  async function load() {
    const [a, r] = await Promise.all([fetch("/api/admin/support/articles", { cache: "no-store" }), fetch("/api/admin/support/responses", { cache: "no-store" })]);
    if (a.ok) setArticles((await a.json()).articles); if (r.ok) setResponses((await r.json()).responses);
    if (!a.ok || !r.ok) setError("Unable to load the support library.");
  }
  useEffect(() => { void load(); }, []);
  async function call(url: string, method: string, payload?: unknown, message = "Saved.") {
    setBusy(true); setError(""); setNotice("");
    try { const r = await fetch(url, { method, headers: payload ? { "Content-Type": "application/json" } : undefined, body: payload ? JSON.stringify(payload) : undefined }), b = await r.json(); if (!r.ok) throw Error(b.error || "Request failed."); setNotice(message); await load(); return true; }
    catch (e) { setError(e instanceof Error ? e.message : "Request failed."); return false; } finally { setBusy(false); }
  }

  return <div className="space-y-5">
    <Link href="/admin/support" className="text-sm font-semibold text-blue-700">← Support Center</Link>
    <header><p className="text-[10px] font-black uppercase tracking-[.18em] text-blue-700">Support library</p><h1 className="mt-1 text-3xl font-bold">Help articles & saved responses</h1><p className="mt-2 max-w-3xl text-sm text-slate-600">Published articles appear in every tenant&apos;s Help & Support page. Saved responses are reusable replies for your support team and are never shown to tenants on their own.</p></header>
    <div className="flex gap-2"><button type="button" onClick={() => setTab("articles")} className={"rounded-lg px-4 py-2 text-sm font-semibold " + (tab === "articles" ? "bg-slate-900 text-white" : "border bg-white")}>Help articles ({articles.length})</button><button type="button" onClick={() => setTab("responses")} className={"rounded-lg px-4 py-2 text-sm font-semibold " + (tab === "responses" ? "bg-slate-900 text-white" : "border bg-white")}>Saved responses ({responses.length})</button></div>
    {error && <p role="alert" className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-800">{error}</p>}
    {notice && <p role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">{notice}</p>}

    {tab === "articles" ? <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
      <section className="platform-panel"><div className="platform-panel-title"><div><p>ARTICLES</p><h2>Knowledge base</h2></div><button type="button" onClick={() => setArticle({ ...emptyArticle })} className="rounded-lg bg-blue-700 px-3 py-2 text-sm font-semibold text-white">+ New article</button></div>
        <ul className="divide-y">{articles.map((a) => <li key={a.id} className="flex items-start justify-between gap-3 py-3"><div className="min-w-0"><b className="block truncate">{a.title}</b><p className="text-xs text-slate-500">{supportCategoryLabel(a.category)} · {a.published ? "Published" : "Draft"}</p><p className="mt-1 line-clamp-2 text-sm text-slate-600">{a.summary}</p></div><button type="button" onClick={() => setArticle({ id: a.id, title: a.title, category: a.category, summary: a.summary, body: a.body, published: a.published })} className="shrink-0 rounded-lg border px-3 py-1.5 text-sm">Edit</button></li>)}{!articles.length && <li className="py-6 text-center text-sm text-slate-500">No articles yet.</li>}</ul></section>
      {article && <form className="platform-panel space-y-3" onSubmit={async (e) => { e.preventDefault(); if (await call("/api/admin/support/articles", article.id ? "PATCH" : "POST", article, article.id ? "Article updated." : "Article created.")) setArticle(null); }}>
        <h2 className="text-lg font-bold">{article.id ? "Edit article" : "New article"}</h2>
        <label className="block text-sm font-semibold">Title<input required maxLength={160} value={article.title} onChange={(e) => setArticle({ ...article, title: e.target.value })} className="mt-1 w-full rounded-lg border px-3 py-2 font-normal" /></label>
        <label className="block text-sm font-semibold">Category<select value={article.category} onChange={(e) => setArticle({ ...article, category: e.target.value })} className="mt-1 w-full rounded-lg border px-3 py-2 font-normal">{SUPPORT_CATEGORIES.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></label>
        <label className="block text-sm font-semibold">Short summary<input required maxLength={400} value={article.summary} onChange={(e) => setArticle({ ...article, summary: e.target.value })} className="mt-1 w-full rounded-lg border px-3 py-2 font-normal" /></label>
        <label className="block text-sm font-semibold">Steps / article text<textarea required rows={10} maxLength={20000} value={article.body} onChange={(e) => setArticle({ ...article, body: e.target.value })} className="mt-1 w-full rounded-lg border px-3 py-2 font-normal" /></label>
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={article.published} onChange={(e) => setArticle({ ...article, published: e.target.checked })} /> Published (visible to tenants)</label>
        <div className="flex flex-wrap justify-between gap-2">{article.id ? <button type="button" disabled={busy} onClick={async () => { if (window.confirm("Delete this article for every tenant?") && await call("/api/admin/support/articles?id=" + encodeURIComponent(article.id), "DELETE", undefined, "Article deleted.")) setArticle(null); }} className="rounded-lg border border-red-300 px-3 py-2 text-sm text-red-700">Delete</button> : <span />}<div className="flex gap-2"><button type="button" onClick={() => setArticle(null)} className="rounded-lg border px-3 py-2 text-sm">Cancel</button><button disabled={busy} className="rounded-lg bg-blue-700 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">Save article</button></div></div>
      </form>}
    </div> : <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
      <section className="platform-panel"><div className="platform-panel-title"><div><p>TEAM REPLIES</p><h2>Saved responses</h2></div><button type="button" onClick={() => setResponse({ id: "", title: "", body: "" })} className="rounded-lg bg-blue-700 px-3 py-2 text-sm font-semibold text-white">+ New response</button></div>
        <ul className="divide-y">{responses.map((r) => <li key={r.id} className="flex items-start justify-between gap-3 py-3"><div className="min-w-0"><b className="block truncate">{r.title}</b><p className="mt-1 line-clamp-2 text-sm text-slate-600">{r.body}</p></div><button type="button" onClick={() => setResponse({ id: r.id, title: r.title, body: r.body })} className="shrink-0 rounded-lg border px-3 py-1.5 text-sm">Edit</button></li>)}{!responses.length && <li className="py-6 text-center text-sm text-slate-500">No saved responses yet. Add the replies you send most often.</li>}</ul></section>
      {response && <form className="platform-panel space-y-3" onSubmit={async (e) => { e.preventDefault(); if (await call("/api/admin/support/responses", response.id ? "PATCH" : "POST", response, "Saved response stored.")) setResponse(null); }}>
        <h2 className="text-lg font-bold">{response.id ? "Edit saved response" : "New saved response"}</h2>
        <label className="block text-sm font-semibold">Name<input required maxLength={120} value={response.title} onChange={(e) => setResponse({ ...response, title: e.target.value })} className="mt-1 w-full rounded-lg border px-3 py-2 font-normal" /></label>
        <label className="block text-sm font-semibold">Reply text<textarea required rows={8} maxLength={8000} value={response.body} onChange={(e) => setResponse({ ...response, body: e.target.value })} className="mt-1 w-full rounded-lg border px-3 py-2 font-normal" /></label>
        <div className="flex flex-wrap justify-between gap-2">{response.id ? <button type="button" disabled={busy} onClick={async () => { if (window.confirm("Delete this saved response?") && await call("/api/admin/support/responses?id=" + encodeURIComponent(response.id), "DELETE", undefined, "Saved response deleted.")) setResponse(null); }} className="rounded-lg border border-red-300 px-3 py-2 text-sm text-red-700">Delete</button> : <span />}<div className="flex gap-2"><button type="button" onClick={() => setResponse(null)} className="rounded-lg border px-3 py-2 text-sm">Cancel</button><button disabled={busy} className="rounded-lg bg-blue-700 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">Save response</button></div></div>
      </form>}
    </div>}
  </div>;
}
