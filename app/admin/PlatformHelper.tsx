"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import Icon from "@/app/dashboard/components/Icon";
import type { PlatformAccessRole } from "@/lib/platformCapabilities";
import type { AdminDestination } from "./navigation";
import { getPlatformHelper, isTenantSupportWorkspace } from "./helperModel";
import { getPlatformGuides, getHelperTenantId, helperCategories, type HelperCategory, type HelperGuide } from "./helperPlaybooks";

const frequentIds=["login","cannot-book","tenant-payments","storefront","no-email","support-ticket","outage"];
const categoryTheme:Record<HelperCategory,string> = {
  access:"bg-indigo-50 text-indigo-700",rentals:"bg-emerald-50 text-emerald-800",website:"bg-sky-50 text-sky-800",
  payments:"bg-amber-50 text-amber-800",support:"bg-violet-50 text-violet-700",operations:"bg-slate-100 text-slate-700",data:"bg-blue-50 text-blue-800"
};

function HelperDestination({ destination, onNavigate }: { destination: AdminDestination; onNavigate: () => void }) {
  return <Link href={destination.href} onClick={onNavigate} className="flex min-h-14 items-start gap-3 rounded-xl border border-slate-200 bg-white p-3 transition hover:border-blue-300 hover:bg-blue-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-blue-700">
    <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-blue-50 text-blue-700"><Icon name={destination.icon} className="h-5 w-5"/></span>
    <span className="min-w-0 flex-1"><span className="block text-sm font-bold text-slate-900">{destination.label}</span><span className="mt-1 block text-xs leading-5 text-slate-600">{destination.description}</span></span>
    <Icon name="arrow" className="mt-1 h-4 w-4 shrink-0 text-blue-700"/>
  </Link>;
}

function GuideCard({guide,onSelect}:{guide:HelperGuide;onSelect:()=>void}) {
  const category=helperCategories.find(c=>c.id===guide.category)!;
  return <button type="button" onClick={onSelect} className="group flex w-full min-w-0 items-start gap-3 rounded-xl border border-slate-200 bg-white p-3 text-left shadow-sm transition hover:border-blue-300 hover:bg-blue-50/60 focus-visible:outline focus-visible:outline-2 focus-visible:outline-blue-700">
    <span className={"grid h-10 w-10 shrink-0 place-items-center rounded-xl "+categoryTheme[guide.category]}><Icon name={category.icon} className="h-5 w-5"/></span>
    <span className="min-w-0 flex-1"><span className="block text-sm font-bold leading-5 text-slate-900">{guide.title}</span><span className="mt-1 block text-xs leading-5 text-slate-600">{guide.summary}</span><span className="mt-2 block text-[10px] font-semibold uppercase tracking-wide text-blue-700">3 steps · verification</span></span>
    <Icon name="arrow" className="mt-1 h-4 w-4 shrink-0 text-blue-600 transition group-hover:translate-x-0.5"/>
  </button>;
}

function GuideDetail({guide,onBack,onNavigate}:{guide:HelperGuide;onBack:()=>void;onNavigate:()=>void}) {
  const [checked,setChecked]=useState<number[]>([]);
  const [copyState,setCopyState]=useState<"idle"|"copied"|"error">("idle");
  const category=helperCategories.find(c=>c.id===guide.category)!;
  const progress=Math.round(checked.length/guide.steps.length*100);
  const copy=async()=>{
    const value=[guide.title,"Information to collect: "+guide.gather,...guide.steps.map((step,index)=>(index+1)+". "+step),"Verify: "+guide.verify,"Escalate when: "+guide.escalate,guide.careful?"Safety: "+guide.careful:""].filter(Boolean).join("\n");
    try{await navigator.clipboard.writeText(value);setCopyState("copied");}catch{setCopyState("error");}
  };
  return <article aria-label="Troubleshooting guide" className="space-y-4">
    <button type="button" onClick={onBack} className="flex min-h-10 items-center gap-2 text-xs font-bold text-blue-700 hover:underline"><Icon name="arrow" className="h-4 w-4 rotate-180"/>Back to guides</button>
    <div className="rounded-2xl border border-blue-100 bg-gradient-to-br from-white to-blue-50 p-4">
      <span className={"inline-flex items-center gap-1.5 rounded-lg px-2 py-1.5 text-[11px] font-semibold "+categoryTheme[guide.category]}><Icon name={category.icon} className="h-4 w-4"/>{category.label}</span>
      <h3 className="mt-3 text-xl font-extrabold leading-tight tracking-tight text-slate-950">{guide.title}</h3>
      <p className="mt-2 text-sm leading-6 text-slate-600">{guide.summary}</p>
    </div>
    <section aria-label="Information to collect" className="rounded-xl border border-slate-200 bg-white p-4">
      <div className="flex items-center gap-2"><Icon name="search" className="h-4 w-4 text-blue-600"/><h4 className="text-sm font-bold">Before you start</h4></div>
      <p className="mt-2 text-xs leading-5 text-slate-600">{guide.gather}</p>
    </section>
    <section aria-label="Troubleshooting steps" className="rounded-xl border border-slate-200 bg-white p-4">
      <div className="flex items-center justify-between gap-3"><h4 className="text-sm font-bold">Step-by-step checklist</h4><span className="text-xs font-bold text-blue-700">{checked.length}/{guide.steps.length}</span></div>
      <progress aria-label="Reviewed troubleshooting steps" value={checked.length} max={guide.steps.length} className="mt-3 h-1.5 w-full overflow-hidden rounded-full accent-blue-600"/>
      <p className="mt-1 text-[11px] text-slate-500">{progress}% reviewed in this session · not a confirmed resolution</p>
      <ol className="mt-3 space-y-3">{guide.steps.map((step,index)=><li key={index}><label className={"flex cursor-pointer items-start gap-3 rounded-xl border p-3 "+(checked.includes(index)?"border-emerald-200 bg-emerald-50":"border-slate-200 bg-slate-50")}><input type="checkbox" checked={checked.includes(index)} onChange={()=>setChecked(previous=>previous.includes(index)?previous.filter(value=>value!==index):[...previous,index])} className="mt-0.5 h-5 w-5 shrink-0 accent-blue-700"/><span className="min-w-0 flex-1"><span className="block text-[10px] font-bold uppercase tracking-wider text-blue-700">Step {index+1}</span><span className="mt-1 block text-xs leading-5 text-slate-800">{step}</span></span></label></li>)}</ol>
    </section>
    <section aria-label="Related admin tools" className="rounded-xl border border-blue-200 bg-blue-50 p-4">
      <div className="flex items-center gap-2"><Icon name="settings" className="h-4 w-4 text-blue-700"/><h4 className="text-sm font-bold text-blue-950">Open the right tool</h4></div>
      <p className="mt-1 text-xs leading-5 text-blue-900">Only links permitted for your role appear here. Select the correct company before working with tenant data.</p>
      <div className="mt-3 grid gap-2">{guide.links.map(link=><Link key={link.href} href={link.href} onClick={onNavigate} className="flex min-h-11 items-center justify-between gap-2 rounded-lg border border-blue-200 bg-white px-3 py-2 text-xs font-bold text-blue-900 hover:bg-blue-100">{link.label}<Icon name="arrow" className="h-4 w-4 shrink-0"/></Link>)}</div>
    </section>
    <section aria-label="Verify the result" className="rounded-xl border border-emerald-200 bg-emerald-50 p-4">
      <h4 className="flex items-center gap-2 text-sm font-bold text-emerald-950"><Icon name="check" className="h-4 w-4"/>How to verify the fix</h4><p className="mt-2 text-xs leading-5 text-emerald-950">{guide.verify}</p>
    </section>
    <section aria-label="When to escalate" className="rounded-xl border border-amber-200 bg-amber-50 p-4">
      <h4 className="flex items-center gap-2 text-sm font-bold text-amber-950"><Icon name="shield" className="h-4 w-4"/>When to escalate</h4><p className="mt-2 text-xs leading-5 text-amber-950">{guide.escalate}</p>
      {guide.careful&&<p className="mt-3 border-t border-amber-200 pt-3 text-xs font-semibold leading-5 text-amber-950">{guide.careful}</p>}
    </section>
    <button type="button" onClick={copy} className="flex min-h-11 w-full items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-3 text-xs font-bold text-slate-800 hover:bg-slate-100"><Icon name="orders" className="h-4 w-4"/>Copy troubleshooting checklist</button>
    <span role="status" className="block text-xs text-slate-600">{copyState==="copied"?"Checklist copied.":copyState==="error"?"Clipboard unavailable. You can select and copy the steps manually.":""}</span>
  </article>;
}

export default function PlatformHelper({accessRole}:{accessRole:PlatformAccessRole}) {
  const pathname = usePathname();
  const dialog = useRef<HTMLDialogElement>(null);
  const content = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [mode,setMode]=useState<"guides"|"tools">("guides");
  const [category,setCategory]=useState<HelperCategory|"all">("all");
  const [selected,setSelected]=useState<string|null>(null);
  const helper = getPlatformHelper(accessRole, pathname, query);
  const available=getPlatformGuides(accessRole,pathname);
  const matches=getPlatformGuides(accessRole,pathname,query,category);
  const guide=available.find(item=>item.id===selected);
  const featured=frequentIds.flatMap(id=>matches.filter(item=>item.id===id));
  const ordered=!query.trim()&&category==="all"?[...featured,...matches.filter(item=>!frequentIds.includes(item.id))]:matches;
  const hasQuery=query.trim().length>0;
  const hasTools=helper.groups.length>0;
  const tenantContext=Boolean(getHelperTenantId(pathname));
  const close = () => dialog.current?.close();
  const reset=()=>{setQuery("");setCategory("all");setMode("guides");setSelected(null);};
  useEffect(() => { dialog.current?.close(); setOpen(false); reset(); }, [pathname, accessRole]);
  useEffect(()=>{content.current?.scrollTo({top:0});},[selected,mode,category]);
  // Individual tenant support has a dedicated checklist widget (PR #59).
  if (isTenantSupportWorkspace(pathname)) return null;
  function show() {
    if (dialog.current && !dialog.current.open) {
      reset();
      dialog.current.showModal();
      setOpen(true);
      content.current?.scrollTo({top:0});
    }
  }
  function chooseMode(next:"guides"|"tools") {setMode(next);setSelected(null);setCategory("all");}
  return <div className="print:hidden" data-testid="platform-helper-dock">
    <button type="button" aria-label="Open platform helper" aria-expanded={open} aria-haspopup="dialog" aria-controls="platform-helper-dialog" onClick={show}
      className="fixed bottom-5 right-4 z-50 flex min-h-14 items-center gap-3 rounded-full border border-blue-400/30 bg-gradient-to-r from-slate-950 via-blue-950 to-blue-700 py-2 pl-3 pr-4 text-left text-white shadow-xl shadow-slate-900/25 transition hover:brightness-110 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-blue-700 sm:right-6">
      <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full border border-white/20 bg-white/10"><Icon name="sparkle" className="h-5 w-5"/></span><span><span className="block text-sm font-extrabold">Helper</span><span className="block text-[10px] font-medium text-blue-100">Support & admin</span></span>
    </button>
    <dialog ref={dialog} id="platform-helper-dialog" aria-labelledby="platform-helper-title" onClose={()=>setOpen(false)}
      className="fixed bottom-0 left-auto right-0 top-auto m-0 h-[min(94dvh,850px)] max-h-none w-[min(100vw,480px)] max-w-none overflow-hidden rounded-t-2xl border border-slate-200 bg-slate-50 p-0 text-slate-900 shadow-2xl backdrop:bg-slate-950/40 sm:inset-y-0 sm:h-[100dvh] sm:rounded-none">
      <div className="flex h-full min-h-0 flex-col">
        <header className="relative shrink-0 overflow-hidden bg-gradient-to-br from-slate-950 via-blue-950 to-blue-800 px-4 pb-4 pt-4 text-white sm:px-5">
          <div aria-hidden className="pointer-events-none absolute -right-14 -top-16 h-48 w-48 rounded-full border-[22px] border-white/5"/>
          <div className="relative flex items-start justify-between gap-3">
            <div className="min-w-0"><div className="flex items-center gap-2 text-[10px] font-bold uppercase tracking-[0.16em] text-blue-200"><Icon name="sparkle" className="h-4 w-4"/> Party Rental CRM · Help desk</div>
              <h2 id="platform-helper-title" className="mt-2 text-2xl font-extrabold tracking-tight text-white">Platform Helper</h2>
              <p className="mt-1 text-xs leading-5 text-blue-100">Troubleshoot issues. Find tools. Follow proven procedures.</p>
            </div>
            <button type="button" aria-label="Close platform helper" onClick={close} className="grid h-10 w-10 shrink-0 place-items-center rounded-xl border border-white/25 bg-white/10 hover:bg-white/20 focus-visible:outline focus-visible:outline-white"><Icon name="close"/></button>
          </div>
          <div className="relative mt-3 flex items-center justify-between gap-2 rounded-xl border border-white/15 bg-white/10 p-2.5">
            <div className="min-w-0"><p className="text-[10px] font-semibold uppercase tracking-wider text-blue-200">Current workspace</p><p className="mt-0.5 break-words text-sm font-bold">{helper.current}</p></div>
            <span className="shrink-0 rounded-lg bg-white/10 px-2 py-1.5 text-[10px] font-semibold text-blue-100">{tenantContext?"Tenant context":"Platform"}</span>
          </div>
        </header>
        <div className="shrink-0 border-b border-slate-200 bg-white px-4 pb-3 pt-3 sm:px-5">
          <label className="flex min-h-12 items-center gap-2 rounded-xl border border-slate-300 bg-slate-50 px-3 focus-within:border-blue-600 focus-within:ring-2 focus-within:ring-blue-100">
            <Icon name="search" className="h-5 w-5 shrink-0 text-blue-700"/><input type="search" aria-label="Search helper tools" value={query} onChange={event=>{setQuery(event.target.value);setCategory("all");setSelected(null);setMode("guides");content.current?.scrollTo({top:0});}} placeholder="What isn't working? (e.g. can't book)" className="w-full min-w-0 bg-transparent text-base text-slate-900 outline-none placeholder:text-slate-500"/>
          </label>
          <div className="mt-3 grid grid-cols-2 gap-1 rounded-xl bg-slate-100 p-1" aria-label="Helper sections">
            <button type="button" aria-pressed={mode==="guides"} onClick={()=>chooseMode("guides")} className={"flex min-h-10 items-center justify-center gap-1.5 rounded-lg px-2 text-xs font-bold "+(mode==="guides"?"bg-white text-blue-800 shadow-sm":"text-slate-600")}><Icon name="orders" className="h-4 w-4"/>Troubleshoot</button>
            <button type="button" aria-pressed={mode==="tools"} onClick={()=>chooseMode("tools")} className={"flex min-h-10 items-center justify-center gap-1.5 rounded-lg px-2 text-xs font-bold "+(mode==="tools"?"bg-white text-blue-800 shadow-sm":"text-slate-600")}><Icon name="settings" className="h-4 w-4"/>Admin tools</button>
          </div>
        </div>
        <div ref={content} className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-4 sm:p-5">
          {mode==="guides"&&guide?<GuideDetail key={guide.id} guide={guide} onBack={()=>setSelected(null)} onNavigate={close}/>:<>
            {mode==="guides"&&<>
              {!hasQuery&&<section className="mb-4 rounded-2xl border border-blue-100 bg-white p-3 shadow-sm">
                <div className="flex items-start gap-3"><span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-blue-700 text-white"><Icon name="shield" className="h-5 w-5"/></span><div className="min-w-0"><h3 className="text-sm font-extrabold">Your support playbook</h3><p className="mt-1 text-xs leading-5 text-slate-600">{available.length} role-appropriate guides. Start with a reported problem, follow its steps, then verify the actual records.</p></div></div>
              </section>}
              <div className="flex flex-wrap gap-1.5" aria-label="Guide categories">
                <button type="button" aria-pressed={category==="all"} onClick={()=>{setCategory("all");setSelected(null);}} className={"min-h-9 rounded-full border px-3 py-1 text-xs font-bold "+(category==="all"?"border-blue-700 bg-blue-700 text-white":"border-slate-200 bg-white text-slate-700")}>All issues</button>
                {helperCategories.filter(c=>available.some(g=>g.category===c.id)).map(c=><button key={c.id} type="button" aria-pressed={category===c.id} onClick={()=>{setCategory(c.id);setSelected(null);}} className={"min-h-9 rounded-full border px-3 py-1 text-xs font-semibold "+(category===c.id?"border-blue-700 bg-blue-700 text-white":"border-slate-200 bg-white text-slate-700 hover:border-blue-300")}>{c.label}</button>)}
              </div>
              <section aria-label="Troubleshooting guides" className="mt-4">
                <div className="mb-3 flex items-center justify-between gap-2"><h3 className="text-sm font-extrabold">{hasQuery?"Matching guides":category==="all"?"Common problems":"Guides in this category"}</h3><span className="text-xs font-semibold text-slate-500">{ordered.length} guides</span></div>
                <div className="space-y-2">{ordered.map(item=><GuideCard key={item.id} guide={item} onSelect={()=>setSelected(item.id)}/>)}</div>
                {!ordered.length&&<p className="rounded-xl border border-slate-200 bg-white p-4 text-xs leading-5 text-slate-600">No matching guides in this category. Try a shorter description or select All issues.</p>}
              </section>
            </>}
            {mode==="tools"&&!hasQuery&&helper.suggested.length>0&&<section aria-label="Suggested next steps">
              <p className="text-[10px] font-bold uppercase tracking-widest text-blue-700">Current workspace</p>
              <h3 className="mt-1 text-sm font-bold text-slate-900">Suggested next steps</h3>
              <div className="mt-3 space-y-2">{helper.suggested.map(destination=><HelperDestination key={destination.href} destination={destination} onNavigate={close}/>)}</div>
            </section>}
            {(mode==="tools"||hasQuery)&&<section aria-label="Find a platform workflow" className="mt-4 border-t border-slate-200 pt-4">
              <h3 className="text-sm font-extrabold">{hasQuery?"Matching admin tools":"All available tools"}</h3>
              <nav aria-label="Helper tools" className="mt-3 space-y-4">
                {helper.groups.map(group=><section key={group.name}><h4 className="mb-2 text-[10px] font-bold uppercase tracking-wider text-slate-500">{group.name}</h4><div className="space-y-2">{group.links.map(destination=><HelperDestination key={destination.href} destination={destination} onNavigate={close}/>)}</div></section>)}
                {!hasTools&&<p className="text-sm text-slate-600">No matching tools. Try a different search.</p>}
              </nav>
            </section>}
          </>}
        </div>
        <footer className="shrink-0 border-t border-slate-200 bg-white px-4 py-3 text-[11px] leading-4 text-slate-600 sm:px-5">
          <div className="flex items-start gap-2"><Icon name="shield" className="mt-0.5 h-4 w-4 shrink-0 text-blue-700"/><span>Guidance, not a live diagnosis. Only permitted tools are shown. No accounts, payments or settings change automatically.</span></div>
        </footer>
      </div>
    </dialog>
  </div>;
}
