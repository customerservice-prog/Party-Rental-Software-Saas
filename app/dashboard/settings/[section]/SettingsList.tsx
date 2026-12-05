"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import type { Field, SettingKind } from "@/lib/tenantSettingKinds";

type Row = { id: string; name: string; data: Record<string, unknown>; isActive: boolean };
const WEEK = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const input = "mt-1 w-full rounded border border-slate-300 px-3 py-2 text-sm";

function blank(kind: SettingKind) {
  const data: Record<string, unknown> = {};
  for (const f of kind.fields) data[f.key] = f.default !== undefined ? f.default : f.type === "boolean" ? false : f.type === "days" ? [] : "";
  return { name: "", data, isActive: true };
}

function show(f: Field, v: unknown) {
  if (v === undefined || v === null || v === "") return "—";
  if (f.type === "money") return "$" + Number(v).toFixed(2);
  if (f.type === "boolean") return v ? "Yes" : "No";
  if (f.type === "days") return Array.isArray(v) ? v.join(", ") : "—";
  if (f.type === "textarea") { const t = String(v); return t.length > 80 ? t.slice(0, 80) + "…" : t; }
  return String(v);
}

export default function SettingsList({ kind }: { kind: SettingKind }) {
  const [rows, setRows] = useState<Row[] | null>(null);
  const [draft, setDraft] = useState(() => blank(kind));
  const [editing, setEditing] = useState<string | null>(null);
  const [error, setError] = useState(""), [notice, setNotice] = useState(""), [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const r = await fetch("/api/settings/records?kind=" + kind.kind, { cache: "no-store" }), b = await r.json().catch(() => ({}));
    if (!r.ok) { setError(b.error || "Couldn't load this list."); setRows([]); return; }
    setRows(b.records);
    if (kind.singleton && b.records[0]) { setEditing(b.records[0].id); setDraft({ name: b.records[0].name, data: { ...blank(kind).data, ...b.records[0].data }, isActive: b.records[0].isActive }); }
  }, [kind]);
  useEffect(() => { void load(); }, [load]);

  async function save(e: FormEvent) {
    e.preventDefault(); setError(""); setNotice(""); setBusy(true);
    const data: Record<string, unknown> = {};
    for (const f of kind.fields) { const v = draft.data[f.key]; data[f.key] = (f.type === "money" || f.type === "percent" || f.type === "int") && v !== "" && v !== null && v !== undefined ? Number(v) : v; }
    const r = await fetch("/api/settings/records", { method: editing ? "PATCH" : "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ kind: kind.kind, id: editing || undefined, name: draft.name, data, isActive: draft.isActive }) });
    const b = await r.json().catch(() => ({}));
    setBusy(false);
    if (!r.ok) { setError(b.error || "Couldn't save."); return; }
    setNotice("Saved.");
    if (!kind.singleton) { setEditing(null); setDraft(blank(kind)); }
    await load();
  }

  async function act(row: Row, action: "delete" | "up" | "down" | "toggle") {
    setError(""); setNotice("");
    if (action === "delete" && !window.confirm("Remove “" + row.name + "”?")) return;
    const r = action === "delete" ? await fetch("/api/settings/records?id=" + encodeURIComponent(row.id), { method: "DELETE" })
      : await fetch("/api/settings/records", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(action === "toggle" ? { id: row.id, name: row.name, data: row.data, isActive: !row.isActive } : { id: row.id, move: action }) });
    if (!r.ok) { const b = await r.json().catch(() => ({})); setError(b.error || "Couldn't update."); return; }
    if (editing === row.id && action === "delete") { setEditing(null); setDraft(blank(kind)); }
    await load();
  }

  const set = (key: string, v: unknown) => setDraft((d) => ({ ...d, data: { ...d.data, [key]: v } }));

  return (
    <div className="space-y-4" data-testid={"settings-list-" + kind.kind}>
      {kind.note && <p className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">{kind.note}</p>}
      {notice && <p role="status" className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">{notice}</p>}
      {error && <p role="alert" className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">{error}</p>}

      <form onSubmit={save} className="friendly-admin-card space-y-3">
        <h2 className="friendly-admin-card-title">{kind.singleton ? kind.title : editing ? "Edit entry" : "Add entry"}</h2>
        <div className="grid gap-3 sm:grid-cols-2">
          {!kind.singleton && <label className="text-xs font-semibold text-slate-600">{kind.nameLabel}<input className={input} value={draft.name} maxLength={120} required onChange={(e) => setDraft((d) => ({ ...d, name: e.target.value }))} /></label>}
          {kind.fields.map((f) => {
            const v = draft.data[f.key];
            const label = f.label + (f.required ? "" : f.type === "boolean" ? "" : " (optional)");
            if (f.type === "boolean") return <label key={f.key} className="flex items-center gap-2 text-sm text-slate-700 sm:col-span-2"><input type="checkbox" checked={v === true} onChange={(e) => set(f.key, e.target.checked)} />{f.label}</label>;
            if (f.type === "days") return <fieldset key={f.key} className="sm:col-span-2"><legend className="text-xs font-semibold text-slate-600">{f.label}</legend><div className="mt-1 flex flex-wrap gap-3">{WEEK.map((d) => <label key={d} className="flex items-center gap-1 text-sm"><input type="checkbox" checked={Array.isArray(v) && v.includes(d)} onChange={(e) => set(f.key, e.target.checked ? [...((v as string[]) || []), d] : ((v as string[]) || []).filter((x) => x !== d))} />{d}</label>)}</div></fieldset>;
            if (f.type === "select") return <label key={f.key} className="text-xs font-semibold text-slate-600">{label}<select className={input} value={String(v ?? "")} onChange={(e) => set(f.key, e.target.value)}>{(f.options || []).map((o) => <option key={o} value={o}>{o || "—"}</option>)}</select></label>;
            if (f.type === "textarea") return <label key={f.key} className="text-xs font-semibold text-slate-600 sm:col-span-2">{label}<textarea className={input} rows={4} maxLength={4000} value={String(v ?? "")} required={f.required} onChange={(e) => set(f.key, e.target.value)} /></label>;
            const type = f.type === "date" ? "date" : f.type === "url" ? "url" : f.type === "text" ? "text" : "number";
            return <label key={f.key} className="text-xs font-semibold text-slate-600">{label}<input className={input} type={type} step={f.type === "int" ? 1 : f.type === "money" || f.type === "percent" ? 0.01 : undefined} min={type === "number" ? f.min ?? 0 : undefined} max={type === "number" ? f.max : undefined} value={String(v ?? "")} required={f.required} onChange={(e) => set(f.key, e.target.value)} />{f.help && <span className="mt-1 block font-normal text-slate-500">{f.help}</span>}</label>;
          })}
          {!kind.singleton && <label className="flex items-center gap-2 text-sm text-slate-700"><input type="checkbox" checked={draft.isActive} onChange={(e) => setDraft((d) => ({ ...d, isActive: e.target.checked }))} />Active</label>}
        </div>
        <div className="flex gap-2">
          <button type="submit" disabled={busy} className="friendly-admin-primary disabled:opacity-50">{busy ? "Saving…" : kind.singleton || editing ? "Save" : "Add"}</button>
          {editing && !kind.singleton && <button type="button" className="friendly-admin-secondary" onClick={() => { setEditing(null); setDraft(blank(kind)); }}>Cancel</button>}
        </div>
      </form>

      {!kind.singleton && <section className="friendly-admin-card !p-0">
        {rows === null ? <p className="p-4 text-sm text-slate-500">Loading…</p> : rows.length === 0 ? <p className="p-4 text-sm text-slate-500">Nothing added yet.</p> :
          <div className="overflow-x-auto"><table className="w-full min-w-[560px] text-left text-sm">
            <thead><tr className="border-b text-xs text-slate-500"><th className="px-4 py-2">{kind.nameLabel}</th>{kind.fields.map((f) => <th key={f.key} className="px-2 py-2">{f.label}</th>)}<th className="px-2 py-2">Status</th><th className="px-4 py-2" /></tr></thead>
            <tbody>{rows.map((r, i) => <tr key={r.id} className="border-b last:border-0">
              <td className="px-4 py-2 font-semibold">{r.name}</td>
              {kind.fields.map((f) => <td key={f.key} className="px-2 py-2 text-slate-600">{show(f, r.data?.[f.key])}</td>)}
              <td className="px-2 py-2"><button type="button" onClick={() => void act(r, "toggle")} className={"rounded-full px-2 py-0.5 text-xs " + (r.isActive ? "bg-emerald-50 text-emerald-800" : "bg-slate-100 text-slate-500")}>{r.isActive ? "Active" : "Inactive"}</button></td>
              <td className="whitespace-nowrap px-4 py-2 text-right text-xs">
                <button type="button" disabled={i === 0} onClick={() => void act(r, "up")} className="px-1 disabled:opacity-30" aria-label={"Move " + r.name + " up"}>↑</button>
                <button type="button" disabled={i === rows.length - 1} onClick={() => void act(r, "down")} className="px-1 disabled:opacity-30" aria-label={"Move " + r.name + " down"}>↓</button>
                <button type="button" onClick={() => { setEditing(r.id); setDraft({ name: r.name, data: { ...blank(kind).data, ...r.data }, isActive: r.isActive }); window.scrollTo({ top: 0, behavior: "smooth" }); }} className="ml-2 text-[#1a6fd4] hover:underline">Edit</button>
                <button type="button" onClick={() => void act(r, "delete")} className="ml-2 text-red-600 hover:underline">Remove</button>
              </td>
            </tr>)}</tbody>
          </table></div>}
      </section>}
    </div>
  );
}
