"use client";
import { useRouter } from "next/navigation";

// Friendly-style single filter dropdown ("Active - All") for the delivery calendar.
export default function DeliveryFilterSelect({ value, options }: { value: string; options: { value: string; label: string; href: string }[] }) {
  const router = useRouter();
  return (
    <select aria-label="Delivery calendar filter" value={value} onChange={e => { const next = options.find(o => o.value === e.target.value); if (next) router.push(next.href); }} className="friendly-admin-field min-w-[180px]">
      {options.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
    </select>
  );
}
