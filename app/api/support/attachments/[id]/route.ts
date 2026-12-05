import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { supportViewer, ticketVisibilityWhere } from "@/lib/supportTenant";
import { attachmentResponse } from "@/lib/supportAttachments";

// Screenshots are served only to tenant users who can see the ticket, and
// never for internal staff notes.
export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const ctx = await supportViewer(request);
  if ("response" in ctx) return ctx.response;
  const { id } = await params;
  const row = await prisma.supportAttachment.findUnique({ where: { id } });
  const missing = NextResponse.json({ error: "Not found." }, { status: 404 });
  if (!row) return missing;
  const [ticket, message] = await Promise.all([
    prisma.supportTicket.findFirst({ where: { id: row.ticketId, ...ticketVisibilityWhere(ctx.viewer) }, select: { id: true } }),
    prisma.supportMessage.findFirst({ where: { id: row.messageId, ticketId: row.ticketId, internal: false }, select: { id: true } }),
  ]);
  if (!ticket || !message) return missing;
  return attachmentResponse(row);
}
