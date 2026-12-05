"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import Icon from "@/app/dashboard/components/Icon";
import type { PlatformAccessRole } from "@/lib/platformCapabilities";
import type { AdminDestination } from "./navigation";
import { getPlatformHelper, isTenantSupportWorkspace } from "./helperModel";

function HelperDestination({ destination, onNavigate }: { destination: AdminDestination; onNavigate: () => void }) {
  return <Link href={destination.href} onClick={onNavigate} className="flex min-h-14 items-start gap-3 rounded-xl border border-slate-200 bg-white p-3 hover:border-blue-300 hover:bg-blue-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-blue-700">
    <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-blue-50 text-blue-700"><Icon name={destination.icon} className="h-5 w-5"/></span>
    <span className="min-w-0 flex-1"><span className="block text-sm font-bold text-slate-900">{destination.label}</span><span className="mt-1 block text-xs leading-5 text-slate-600">{destination.description}</span></span>
    <Icon name="arrow" className="mt-1 h-4 w-4 shrink-0 text-blue-700"/>
  </Link>;
}

export default function PlatformHelper({accessRole}:{accessRole:PlatformAccessRole}) {
  const pathname = usePathname();
  const dialog = useRef<HTMLDialogElement>(null);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const helper = getPlatformHelper(accessRole, pathname, query);
  const close = () => dialog.current?.close();
  useEffect(() => { dialog.current?.close(); setOpen(false); setQuery(""); }, [pathname, accessRole]);
  // Individual tenant support has its own live-record Helper (PR #59).
  if (isTenantSupportWorkspace(pathname)) return null;
  function show() {
    if (dialog.current && !dialog.current.open) {
      setQuery("");
      dialog.current.showModal();
      setOpen(true);
    }
  }
  return <div className="print:hidden" data-testid="platform-helper-dock">
    <button type="button" aria-label="Open platform helper" aria-expanded={open} aria-haspopup="dialog" aria-controls="platform-helper-dialog" onClick={show}
      className="fixed bottom-5 right-4 z-50 flex min-h-12 items-center gap-2 rounded-full border border-blue-200 bg-white py-2 pl-4 pr-4 text-sm font-bold text-blue-900 shadow-xl transition hover:bg-blue-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-blue-700 sm:right-6">
      <Icon name="orders" className="h-5 w-5"/><span>Helper</span><span className="rounded-full bg-blue-100 px-2 py-1 text-[10px] font-bold uppercase tracking-wide text-blue-800">Admin</span>
    </button>
    <dialog ref={dialog} id="platform-helper-dialog" aria-labelledby="platform-helper-title" onClose={()=>setOpen(false)}
      className="fixed bottom-0 left-auto right-0 top-auto m-0 h-[min(88dvh,760px)] max-h-none w-[min(100vw,400px)] max-w-none overflow-hidden rounded-t-2xl border border-slate-200 bg-white p-0 text-slate-900 shadow-2xl backdrop:bg-slate-950/40 sm:inset-y-0 sm:h-[100dvh] sm:rounded-none">
      <div className="flex h-full min-h-0 flex-col">
        <header className="shrink-0 bg-slate-900 p-5 text-white">
          <div className="flex items-start justify-between gap-3"><div className="min-w-0">
            <div className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-widest text-blue-200"><Icon name="orders" className="h-4 w-4"/> Your control center</div>
            <h2 id="platform-helper-title" className="mt-2 text-xl font-bold">Platform Helper</h2>
            <p className="mt-1 text-xs leading-5 text-slate-300">Find the right tool and follow the next steps.</p>
          </div><button type="button" aria-label="Close platform helper" onClick={close} className="grid h-10 w-10 shrink-0 place-items-center rounded-lg border border-white/20 hover:bg-white/10 focus-visible:outline focus-visible:outline-white"><Icon name="close"/></button></div>
          <div className="mt-4 rounded-lg border border-white/15 bg-white/10 p-3"><p className="text-[10px] font-semibold uppercase tracking-wider text-blue-200">Current workspace</p><p className="mt-1 text-sm font-bold">{helper.current}</p></div>
        </header>
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-4">
          {helper.suggested.length>0&&<section aria-label="Suggested next steps">
            <p className="text-[10px] font-bold uppercase tracking-widest text-blue-700">Suggested next steps</p>
            <h3 className="mt-1 text-sm font-bold text-slate-900">What would you like to do next?</h3>
            <div className="mt-3 space-y-2">{helper.suggested.map(destination=><HelperDestination key={destination.href} destination={destination} onNavigate={close}/>)}</div>
          </section>}
          <section aria-label="Find a platform workflow" className="mt-5 border-t border-slate-200 pt-4">
            <h3 className="text-sm font-bold">All available tools</h3>
            <label className="mt-3 flex min-h-11 items-center gap-2 rounded-lg border border-slate-300 px-3 focus-within:border-blue-600"><Icon name="search" className="h-4 w-4 shrink-0 text-slate-500"/><input type="search" aria-label="Search helper tools" value={query} onChange={event=>setQuery(event.target.value)} placeholder="Search billing, support, setup…" className="w-full min-w-0 bg-transparent text-base outline-none"/></label>
            <nav aria-label="Helper tools" className="mt-4 space-y-4">
              {helper.groups.map(group=><section key={group.name}><h4 className="mb-2 text-[10px] font-bold uppercase tracking-wider text-slate-500">{group.name}</h4><div className="space-y-2">{group.links.map(destination=><HelperDestination key={destination.href} destination={destination} onNavigate={close}/>)}</div></section>)}
              {!helper.groups.length&&<p className="text-sm text-slate-600">No matching tools. Try a different search.</p>}
            </nav>
          </section>
        </div>
        <footer className="shrink-0 border-t border-slate-200 bg-white p-4 text-xs leading-5 text-slate-600">
          <div className="flex items-start gap-2"><Icon name="shield" className="mt-0.5 h-4 w-4 shrink-0 text-blue-700"/><span>Only tools permitted for your platform role are shown. Suggested steps are guidance, not a verified completion checklist. No records or payment settings are changed automatically.</span></div>
        </footer>
      </div>
    </dialog>
  </div>;
}
