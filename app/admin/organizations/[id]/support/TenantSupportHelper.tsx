"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import Icon from "@/app/dashboard/components/Icon";
import { buildTenantHelper, type TenantMilestone, type HelperLink } from "@/lib/tenantHelper";
import type { SupportHint } from "@/lib/tenantSupportHints";

type Props = {
  organizationId: string;
  organizationName: string;
  milestones: readonly TenantMilestone[];
  hints: readonly SupportHint[];
  expired: boolean;
  refreshing: boolean;
  error: string;
  onRefresh: () => void;
};

function HelperAction({ link, onNavigate }: { link: HelperLink; onNavigate: () => void }) {
    if (link.href.startsWith("#")) return <a href={link.href} onClick={onNavigate} className="inline-flex min-h-9 items-center gap-1 text-xs font-bold text-blue-700 underline underline-offset-2">{link.label}<Icon name="arrow" className="h-3.5 w-3.5"/></a>;
    return <Link href={link.href} onClick={onNavigate} className="inline-flex min-h-9 items-center gap-1 text-xs font-bold text-blue-700 underline underline-offset-2">{link.label}<Icon name="arrow" className="h-3.5 w-3.5"/></Link>;
  }

export default function TenantSupportHelper({ organizationId, organizationName, milestones, hints, expired, refreshing, error, onRefresh }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState<"checklist" | "issues">("checklist");
  const helper = buildTenantHelper(organizationId, milestones, hints, expired);
  const percent = helper.total ? Math.round(helper.completed / helper.total * 100) : 0;
  function close() { dialog.current?.close(); }
  function show() {
    if (dialog.current && !dialog.current.open) {
      dialog.current.showModal();
      setOpen(true);
    }
  }
  return <>
    <button type="button" aria-label="Open tenant helper" aria-expanded={open} aria-haspopup="dialog" aria-controls="tenant-helper-dialog" onClick={show}
      className="fixed bottom-5 right-4 z-50 flex min-h-12 items-center gap-2 rounded-full border border-blue-200 bg-white py-2 pl-4 pr-3 text-sm font-bold text-blue-900 shadow-lg hover:bg-blue-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-blue-700 print:hidden sm:right-6">
      <Icon name="orders" className="h-5 w-5"/><span>Helper</span>
      <span className="rounded-full bg-blue-700 px-2 py-1 text-[11px] font-bold text-white" aria-label={helper.completed+" of "+helper.total+" milestones recorded"}>{helper.completed}/{helper.total}</span>
    </button>
    <dialog ref={dialog} id="tenant-helper-dialog" aria-labelledby="tenant-helper-title" onClose={()=>setOpen(false)}
      className="fixed bottom-0 left-auto right-0 top-auto m-0 h-[min(88dvh,760px)] max-h-none w-[min(100vw,400px)] max-w-none overflow-hidden rounded-t-2xl border border-slate-200 bg-white p-0 text-slate-900 shadow-2xl backdrop:bg-slate-950/40 sm:inset-y-0 sm:h-[100dvh] sm:rounded-none">
      <div className="flex h-full min-h-0 flex-col">
        <header className="shrink-0 bg-slate-900 p-5 text-white">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0"><div className="flex items-center gap-2 text-xs font-bold uppercase tracking-widest text-blue-200"><Icon name="orders" className="h-4 w-4"/> Guided support</div>
              <h2 id="tenant-helper-title" className="mt-2 text-lg font-bold text-white">Tenant Helper</h2>
              <p className="mt-1 break-words text-xs leading-5 text-slate-300">{organizationName}</p>
            </div>
            <button type="button" aria-label="Close tenant helper" onClick={close} className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-white/20 text-white hover:bg-white/10 focus-visible:outline focus-visible:outline-white"><Icon name="close" className="h-5 w-5"/></button>
          </div>
          <div className="mt-5 flex items-center justify-between gap-2 text-xs font-semibold"><span>Recorded setup milestones</span><span>{helper.completed}/{helper.total}</span></div>
          <progress aria-label="Recorded setup milestones" value={helper.completed} max={helper.total||1} className="mt-2 h-2 w-full overflow-hidden rounded-full accent-blue-400"/>
          <p className="mt-2 text-[11px] leading-4 text-slate-300">{percent}% recorded · Optional steps may be intentionally incomplete.</p>
        </header>
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-4">
          <section className="rounded-xl border border-blue-200 bg-blue-50 p-4" aria-label="Recommended next step">
            <div className="text-[10px] font-bold uppercase tracking-wider text-blue-700">Recommended next step</div>
            <h3 className="mt-1 text-sm font-bold text-slate-900">{helper.next.title}</h3>
            <p className="mt-1 text-xs leading-5 text-slate-700">{helper.next.detail}</p>
            <HelperAction onNavigate={close} link={helper.next.link}/>
          </section>
          <div className="mt-4 grid grid-cols-2 gap-1 rounded-xl bg-slate-100 p-1" aria-label="Helper sections">
            <button type="button" aria-pressed={tab==="checklist"} onClick={()=>setTab("checklist")} className={"min-h-11 rounded-lg px-2 text-xs font-bold "+(tab==="checklist"?"bg-white text-blue-800 shadow-sm":"text-slate-600")}>Setup checklist</button>
            <button type="button" aria-pressed={tab==="issues"} onClick={()=>setTab("issues")} className={"min-h-11 rounded-lg px-2 text-xs font-bold "+(tab==="issues"?"bg-white text-blue-800 shadow-sm":"text-slate-600")}>Troubleshoot ({helper.issues.length})</button>
          </div>
          {tab==="checklist"?<ol className="mt-3 space-y-2" aria-label="Tenant setup checklist">{helper.steps.map((step,i)=><li key={step.title} className="rounded-xl border border-slate-200 p-3">
            <div className="flex items-start gap-3"><span className={"flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-xs font-bold "+(step.recorded?"bg-emerald-100 text-emerald-800":"bg-slate-100 text-slate-700")} aria-hidden>{step.recorded?<Icon name="check" className="h-4 w-4"/>:i+1}</span>
              <div className="min-w-0 flex-1"><div className="flex flex-wrap items-center justify-between gap-1"><h3 className="text-sm font-semibold">{step.title}</h3><span className={"text-[10px] font-bold "+(step.recorded?"text-emerald-700":"text-slate-500")}>{step.recorded?"Recorded":"Not recorded"}</span></div><p className="mt-1 text-xs leading-5 text-slate-600">{step.detail}</p><HelperAction onNavigate={close} link={step.link}/></div>
            </div>
          </li>)}</ol>:<div className="mt-3 space-y-2" aria-label="Tenant troubleshooting signals">
            {helper.issues.length?helper.issues.map(issue=><section key={issue.id} className="rounded-xl border border-slate-200 p-3"><h3 className="text-sm font-bold">{issue.title}</h3><p className="mt-1 text-xs leading-5 text-slate-600">{issue.detail}</p><HelperAction onNavigate={close} link={issue.link}/></section>):<p className="rounded-xl border border-slate-200 p-4 text-xs leading-5 text-slate-600">No signals found in the loaded account records. This does not verify every workflow or provider.</p>}
          </div>}
          <section className="mt-4 border-t border-slate-200 pt-4" aria-label="Quick links"><h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">Quick links</h3><div className="mt-2 grid grid-cols-2 gap-x-3">{helper.links.map(link=><HelperAction onNavigate={close} key={link.href} link={link}/>)}</div></section>
        </div>
        <footer className="shrink-0 border-t border-slate-200 bg-white p-4">
          {error&&<p role="alert" className="mb-2 rounded-lg bg-rose-50 p-2 text-xs text-rose-800">{error} The checklist may reflect previously loaded records.</p>}
          <button type="button" disabled={refreshing} onClick={onRefresh} className="min-h-11 w-full rounded-xl bg-blue-700 px-3 py-2 text-xs font-bold text-white hover:bg-blue-800 disabled:opacity-50">{refreshing?"Refreshing…":"Refresh account checks"}</button>
          <p className="mt-2 text-[11px] leading-4 text-slate-500">Guidance only. Uses the loaded tenant records; no automatic changes, messages or payments.</p>
        </footer>
      </div>
    </dialog>
  </>;
}
