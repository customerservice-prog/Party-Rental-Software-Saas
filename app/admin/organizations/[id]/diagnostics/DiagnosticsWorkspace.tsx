"use client";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import ItemAvailabilityCheck from "./ItemAvailabilityCheck";
import DeliveryQuoteCheck from "./DeliveryQuoteCheck";
import DoNotRentCheck from "./DoNotRentCheck";
import OrderLookupCheck from "./OrderLookupCheck";

type Link_ = { label: string; href: string; scope: "admin" | "tenant" };
type Result = { id: string; group: string; title: string; checked: string; state: "ok" | "warning" | "problem" | "info"; finding: string; meaning?: string; cause?: string; fix?: string; links?: Link_[] };
type Report = { tenant: { id: string; name: string; slug: string; planTier: string }; results: Result[]; ranAt: string; summary: { problem: number; warning: number; ok: number; info: number } };

const STATE: Record<Result["state"], [string, string]> = {
  problem: ["Problem found", "border-red-300 bg-red-50 text-red-800"],
  warning: ["Needs attention", "border-amber-300 bg-amber-50 text-amber-900"],
  info: ["For your information", "border-slate-200 bg-slate-50 text-slate-700"],
  ok: ["No problem detected", "border-emerald-200 bg-emerald-50 text-emerald-800"],
};
const ORDER = { problem: 0, warning: 1, info: 2, ok: 3 } as const;

export default function DiagnosticsWorkspace({ organizationId }: { organizationId: string }) {
  const [report, setReport] = useState<Report | null>(null), [busy, setBusy] = useState(false), [error, setError] = useState(""), [onlyIssues, setOnlyIssues] = useState(true);
  const previous = useRef<Record<string, Result["state"]>>({});
  const [resolved, setResolved] = useState<string[]>([]);
  async function run() {
    setBusy(true); setError("");
    try {
      const r = await fetch("/api/admin/organizations/" + encodeURIComponent(organizationId) + "/diagnostics", { cache: "no-store" }), b = await r.json();
      if (!r.ok) throw Error(b.error || "Unable to run diagnostics.");
      const before = previous.current;
      if (Object.keys(before).length) setResolved((b.results as Result[]).filter((x) => (before[x.id] === "problem" || before[x.id] === "warning") && x.state === "ok").map((x) => x.id));
      previous.current = Object.fromEntries((b.results as Result[]).map((x) => [x.id, x.state]));
      setReport(b);
    } catch (e) { setError(e instanceof Error ? e.message : "Unable to run diagnostics."); } finally { setBusy(false); }
  }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { void run(); }, [organizationId]);
  const shown = report ? [...report.results].filter((r) => !onlyIssues || r.state === "problem" || r.state === "warning" || resolved.includes(r.id)).sort((a, b) => ORDER[a.state] - ORDER[b.state]) : [];
  const groups = [...new Set(shown.map((r) => r.group))];

  return <div className="space-y-5">
    <section className="support-hero"><div><p className="support-hero-label">TENANT DIAGNOSTICS</p><h1>{report ? report.tenant.name : "Checking tenant…"}</h1><p className="support-hero-description">Checks this company&apos;s real settings and records: sign-in, subscription, website, inventory, pricing, taxes, delivery, payments, messaging, drivers and background jobs. Fix something, then re-run to confirm it&apos;s resolved.</p>
      <div className="platform-command-actions"><button type="button" onClick={run} disabled={busy} className="platform-white-action">{busy ? "Checking…" : "Re-run all checks"}</button><Link href={"/admin/organizations/" + organizationId + "/support"} className="platform-outline-action">Users & View as tenant</Link><Link href={"/admin/support?q=" + encodeURIComponent(report?.tenant.slug || "")} className="platform-outline-action">Support tickets</Link></div></div>
      {report && <div className="platform-command-snapshot"><small>LAST RUN {new Date(report.ranAt).toLocaleTimeString()}</small><div><strong>{report.summary.problem}</strong><span>problem{report.summary.problem === 1 ? "" : "s"} · {report.summary.warning} need attention</span></div><p>{report.summary.ok} checks passed · {report.summary.info} for information</p></div>}
    </section>
    {error && <p role="alert" className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-800">{error}</p>}
    {resolved.length > 0 && <p role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">Verified on re-check: {resolved.length} issue{resolved.length === 1 ? " is" : "s are"} now resolved.</p>}
    {report && <div className="flex flex-wrap items-center justify-between gap-3"><label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={onlyIssues} onChange={(e) => setOnlyIssues(e.target.checked)} /> Show only problems and items needing attention</label><p className="text-xs text-slate-500">Tenant links open the tenant dashboard. Start <b>View as tenant</b> first for audited access.</p></div>}
    {report && !shown.length && <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-8 text-center text-emerald-900"><b>No problems detected.</b><p className="mt-1 text-sm">Untick the filter to see every check that passed.</p></div>}
    {groups.map((group) => <section key={group} className="platform-panel"><div className="platform-panel-title"><div><p>CHECK GROUP</p><h2>{group}</h2></div></div><div className="space-y-3">{shown.filter((r) => r.group === group).map((r) => { const [label, cls] = STATE[r.state]; const fixed = resolved.includes(r.id); return <article key={r.id} className={"rounded-xl border p-4 " + (fixed ? "border-emerald-300 bg-emerald-50" : cls.split(" ").slice(0, 2).join(" "))}>
      <div className="flex flex-wrap items-center justify-between gap-2"><h3 className="font-bold text-slate-900">{r.title}</h3><span className={"rounded-full border px-2.5 py-1 text-xs font-semibold " + (fixed ? "border-emerald-300 bg-white text-emerald-800" : cls)}>{fixed ? "Resolved after re-check" : label}</span></div>
      <dl className="mt-2 grid gap-1 text-sm sm:grid-cols-[140px_minmax(0,1fr)]"><dt className="text-slate-500">What we checked</dt><dd>{r.checked}</dd><dt className="text-slate-500">What we found</dt><dd className="font-medium text-slate-900">{r.finding}</dd>{r.meaning && <><dt className="text-slate-500">What it means</dt><dd>{r.meaning}</dd></>}{r.cause && <><dt className="text-slate-500">Likely cause</dt><dd>{r.cause}</dd></>}{r.fix && <><dt className="text-slate-500">How to fix it</dt><dd>{r.fix}</dd></>}</dl>
      {r.links && r.links.length > 0 && <div className="mt-3 flex flex-wrap gap-2">{r.links.map((l) => <Link key={l.href + l.label} href={l.href} target={l.scope === "tenant" ? "_blank" : undefined} className={"rounded-lg px-3 py-1.5 text-xs font-semibold " + (l.scope === "admin" ? "bg-blue-700 text-white" : "border bg-white text-slate-800")}>{l.label}{l.scope === "tenant" ? " ↗" : ""}</Link>)}</div>}
    </article>; })}</div></section>)}
    <div className="grid gap-5 xl:grid-cols-2"><ItemAvailabilityCheck organizationId={organizationId} /><DeliveryQuoteCheck organizationId={organizationId} /></div>
    <DoNotRentCheck organizationId={organizationId} />
    <OrderLookupCheck organizationId={organizationId} />
  </div>;
}
