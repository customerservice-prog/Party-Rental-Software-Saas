import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { supportStaff, noStore } from "@/lib/supportAdmin";
import { UNANSWERED_AFTER_MS } from "@/lib/support";

// Counts for the Support Center navigation badge.
export async function GET(request: Request) {
  const ctx = await supportStaff(request);
  if ("response" in ctx) return ctx.response;
  const cutoff = new Date(Date.now() - UNANSWERED_AFTER_MS);
  const [newReplies, urgent, waiting] = await Promise.all([
    prisma.supportTicket.count({ where: { staffUnread: true, status: { not: "closed" } } }),
    prisma.supportTicket.count({ where: { priority: "urgent", status: { in: ["open", "pending"] } } }),
    prisma.supportTicket.count({ where: { status: "open", OR: [{ lastTenantMessageAt: { lte: cutoff } }, { lastTenantMessageAt: null, createdAt: { lte: cutoff } }] } }),
  ]);
  return NextResponse.json({ newReplies, urgent, waiting }, { headers: noStore });
}
