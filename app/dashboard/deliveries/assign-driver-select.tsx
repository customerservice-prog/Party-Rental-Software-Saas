"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

type Driver = { id: string; name: string };
export default function AssignDriverSelect({ orderId, drivers, currentDriverId, leg = "delivery" }: {
  orderId: string; drivers: Driver[]; currentDriverId: string | null; leg?: "delivery" | "collection";
}) {
  const router = useRouter();
  const [saving, setSaving] = useState(false);
  const [pending, setPending] = useState<string | null>(null);
  const [error, setError] = useState("");
  const label = leg === "collection" ? "Pickup driver" : "Delivery driver";
  const value = pending ?? currentDriverId ?? "";

  async function handleChange(next: string) {
    setSaving(true);
    setPending(next);
    setError("");
    try {
      const response = await fetch(`/api/orders/${orderId}/assign-driver`, {
        method: "PATCH", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ driverId: next || null, leg }),
      });
      if (!response.ok) {
        const result = await response.json().catch(() => ({}));
        throw new Error(result.error || "Assignment was not saved.");
      }
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Assignment was not saved.");
    } finally {
      setPending(null);
      setSaving(false);
    }
  }

  return <div className="flex min-w-0 flex-col gap-1">
    <label className="flex flex-wrap items-center gap-2 text-xs font-semibold text-slate-600">
      {label}
      <select aria-label={label} value={value} onChange={e => handleChange(e.target.value)} disabled={saving} className="rounded-md border-gray-300 text-sm">
        <option value="">Unassigned</option>
        {currentDriverId && !drivers.some(driver => driver.id === currentDriverId) && <option value={currentDriverId}>Previously assigned (inactive)</option>}
        {drivers.map(driver => <option key={driver.id} value={driver.id}>{driver.name}</option>)}
      </select>
    </label>
    {error && <span role="alert" className="text-xs text-red-700">{error}</span>}
  </div>;
}
