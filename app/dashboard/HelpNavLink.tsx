"use client";
import Link from "next/link";
import { useEffect, useState } from "react";

// Help & Support entry in the tenant header, with a dot for unread replies.
export default function HelpNavLink({ className, onClick }: { className?: string; onClick?: () => void }) {
  const [unread, setUnread] = useState(0);
  useEffect(() => {
    let stop = false;
    const load = () => fetch("/api/support/summary", { cache: "no-store" }).then((r) => r.ok ? r.json() : null).then((b) => { if (!stop && b) setUnread(Number(b.unread) || 0); }).catch(() => {});
    void load();
    const timer = setInterval(load, 120000);
    return () => { stop = true; clearInterval(timer); };
  }, []);
  return <Link href="/dashboard/help" onClick={onClick} className={className} aria-label={unread ? "Help & Support, " + unread + " new replies" : "Help & Support"}>
    Help & Support{unread > 0 && <span className="ml-1.5 inline-flex min-w-5 items-center justify-center rounded-full bg-[#f5c518] px-1.5 text-[11px] font-bold text-[#1a3a1a]">{unread}</span>}
  </Link>;
}
