"use client";

import Link from "next/link";
import { useRef, useState } from "react";
import topics from "./coach-topics.json";

type Topic = (typeof topics)[number];

function matchTopic(path: string, available: Topic[]) {
  const matches = available.filter(t => path === t.href || (t.href !== "/dashboard" && path.startsWith(t.href + "/")));
  return matches.sort((a,b) => b.href.length - a.href.length)[0] ?? available[0];
}

export default function TenantCoach({ pathname, owner }: { pathname: string; owner: boolean }) {
  const available = topics.filter(t => owner || !t.owner);
  const dialog = useRef<HTMLDialogElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const searchInput = useRef<HTMLInputElement>(null);
  const [query,setQuery] = useState("");
  const [selected,setSelected] = useState<string>(() => matchTopic(pathname,available).id);
  const [step,setStep] = useState(0);
  const topic = available.find(t => t.id === selected) ?? matchTopic(pathname,available);
  const currentStep = Math.min(step,topic.steps.length-1);
  const needle = query.trim().toLowerCase();
  const results = available.filter(t => !needle || [t.title,t.group,t.summary,...t.steps.flatMap(s => [s.title,s.body])].join(" ").toLowerCase().includes(needle));
  const groups = Array.from(new Set(results.map(t => t.group)));
  const choose = (id: string) => { setSelected(id); setStep(0); };
  function openCoach() {
    choose(matchTopic(pathname,available).id);
    setQuery("");
    dialog.current?.showModal();
    searchInput.current?.focus();
  }
  function closeCoach() { dialog.current?.close(); }
  return <>
    <button ref={trigger} type="button" onClick={openCoach} className="fixed bottom-4 right-4 z-[60] flex items-center gap-2 rounded-full bg-[#245c3c] px-5 py-3 font-bold text-white shadow-lg ring-2 ring-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-green-700" aria-haspopup="dialog" aria-label="Open Coach help and training">
      <span aria-hidden="true" className="flex h-6 w-6 items-center justify-center rounded-full bg-white text-[#245c3c]">?</span> Coach
    </button>
    <dialog ref={dialog} onClose={() => trigger.current?.focus()} aria-labelledby="tenant-coach-title" className="m-auto max-h-[90dvh] w-[min(95vw,900px)] max-w-none overflow-y-auto rounded-2xl border border-green-100 bg-white p-0 text-slate-800 shadow-2xl backdrop:bg-slate-900/55">
      <div className="flex items-start justify-between gap-4 border-b bg-[#f2f7f0] p-5">
        <div>
          <p className="text-xs font-bold uppercase tracking-widest text-green-800">Party Rental CRM · Training</p>
          <h2 id="tenant-coach-title" className="mt-1 text-2xl font-bold">Your rental business coach</h2>
          <p className="mt-1 text-sm text-slate-600">Learn a task, one step at a time. No prior experience required.</p>
        </div>
        <button type="button" onClick={closeCoach} aria-label="Close Coach" className="rounded-lg border bg-white px-3 py-2 text-lg font-bold">×</button>
      </div>
      <div className="grid md:grid-cols-[260px_1fr]">
        <div className="border-b bg-slate-50 p-4 md:border-b-0 md:border-r">
          <label htmlFor="coach-search" className="block text-sm font-bold">What do you need help with?</label>
          <input id="coach-search" ref={searchInput} value={query} onChange={e => setQuery(e.target.value)} placeholder="Search bookings, deposits…" className="mt-2 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"/>
          <button type="button" onClick={() => {setQuery(""); choose(matchTopic(pathname,available).id);}} className="mt-3 w-full rounded-lg bg-green-100 px-3 py-2 text-left text-sm font-bold text-green-900">Help with this page</button>
          <div className="mt-3 max-h-[32dvh] overflow-y-auto md:max-h-[48dvh]" aria-label="Training topics">
            {groups.map(group => <section key={group} className="mb-3">
              <h3 className="mb-1 text-xs font-bold uppercase tracking-wide text-slate-500">{group}</h3>
              {results.filter(t => t.group === group).map(t => <button type="button" key={t.id} aria-pressed={topic.id === t.id} onClick={() => choose(t.id)} className={"block w-full rounded-md px-2 py-2 text-left text-sm " + (topic.id === t.id ? "bg-green-100 font-bold text-green-900" : "hover:bg-slate-200")}>{t.title}</button>)}
            </section>)}
            {!results.length && <p className="py-3 text-sm text-slate-600">No matching tutorial. Try another word or ask your company owner for help.</p>}
          </div>
        </div>
        <div className="p-5 sm:p-7">
          <p className="text-xs font-bold uppercase tracking-wide text-green-800">{topic.group}</p>
          <h3 className="mt-1 text-2xl font-bold">{topic.title}</h3>
          <p className="mt-2 text-sm leading-relaxed text-slate-600">{topic.summary}</p>
          <div className="mt-5 flex justify-between text-sm font-semibold"><span>Step {currentStep+1} of {topic.steps.length}</span><span>{Math.round((currentStep+1)/topic.steps.length*100)}% through lesson</span></div>
          <progress className="mt-2 h-2 w-full accent-green-700" value={currentStep+1} max={topic.steps.length} aria-label="Lesson progress"/>
          <section aria-live="polite" className="my-4 rounded-xl border border-green-100 bg-[#f2f7f0] p-5">
            <h4 className="text-lg font-bold">{topic.steps[currentStep].title}</h4>
            <p className="mt-2 text-base leading-relaxed">{topic.steps[currentStep].body}</p>
          </section>
          <div className="flex flex-wrap items-center gap-2">
            <button type="button" disabled={currentStep === 0} onClick={() => setStep(currentStep-1)} className="rounded-lg border px-4 py-2 text-sm font-semibold disabled:opacity-40">Previous</button>
            {currentStep+1 < topic.steps.length ? <button type="button" onClick={() => setStep(currentStep+1)} className="rounded-lg bg-green-800 px-4 py-2 text-sm font-bold text-white">Next step</button> : <button type="button" onClick={() => setStep(0)} className="rounded-lg border px-4 py-2 text-sm font-semibold">Review lesson again</button>}
            <Link onClick={closeCoach} href={topic.href} className="rounded-lg border border-green-700 px-4 py-2 text-sm font-bold text-green-800">Open the tool →</Link>
          </div>
          <p className="mt-5 border-t pt-4 text-xs leading-relaxed text-slate-500">The Coach is instructional. It does not change records, collect payments or grant access. Your company role and plan determine which actions are available. Lesson progress is not a business-readiness check.</p>
        </div>
      </div>
    </dialog>
  </>;
}
