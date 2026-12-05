import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { supportViewer, ticketVisibilityWhere } from "@/lib/supportTenant";

// Unread support replies for the Help & Support badge.
export async function GET(request: Request) {
  const ctx = await supportViewer(request);
  if ("response" in ctx) return NextResponse.json({ unread: 0 }, { headers: { "Cache-Control": "private, no-store" } });
  const unread = await prisma.supportTicket.count({ where: { ...ticketVisibilityWhere(ctx.viewer), tenantUnread: true } });
  return NextResponse.json({ unread }, { headers: { "Cache-Control": "private, no-store" } });
}
