"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";

export default function ReviewButton({ id, reviewed }: { id: string; reviewed: boolean }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false), [error, setError] = useState("");
  async function toggle() {
    setBusy(true); setError("");
    const r = await fetch("/api/inquiries", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id, reviewed: !reviewed }) });
    setBusy(false);
    if (!r.ok) { const b = await r.json().catch(() => ({})); setError(b.error || "Couldn't update."); return; }
    router.refresh();
  }
  return <span className="flex items-center gap-2">{error && <span role="alert" className="text-xs text-red-600">{error}</span>}
    <button type="button" disabled={busy} onClick={() => void toggle()} className={(reviewed ? "friendly-admin-secondary" : "friendly-admin-primary") + " !px-3 !py-1 text-xs disabled:opacity-50"}>{reviewed ? "Mark new" : "Mark reviewed"}</button></span>;
}
