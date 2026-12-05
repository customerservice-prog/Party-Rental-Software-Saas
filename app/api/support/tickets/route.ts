import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { supportViewer, ticketVisibilityWhere } from "@/lib/supportTenant";
import { cleanText, isSupportArea, isSupportCategory, isSupportPriority, SUPPORT_LIMITS } from "@/lib/support";
import { AttachmentError, prepareAttachments } from "@/lib/supportAttachments";
import { createTicketWithMessage } from "@/lib/supportStore";

const noStore = { "Cache-Control": "private, no-store" };

export async function GET(request: Request) {
  const ctx = await supportViewer(request);
  if ("response" in ctx) return ctx.response;
  const tickets = await prisma.supportTicket.findMany({
    where: ticketVisibilityWhere(ctx.viewer), orderBy: { updatedAt: "desc" }, take: 100,
    select: { id: true, number: true, subject: true, category: true, area: true, priority: true, status: true, createdByName: true, openedByStaff: true, createdAt: true, updatedAt: true, tenantUnread: true, satisfaction: true },
  });
  return NextResponse.json({ tickets, viewer: { role: ctx.viewer.role, supportView: ctx.viewer.supportView } }, { headers: noStore });
}

export async function POST(request: Request) {
  const ctx = await supportViewer(request, { write: true });
  if ("response" in ctx) return ctx.response;
  const form = await request.formData().catch(() => null);
  if (!form) return NextResponse.json({ error: "Send the request form again." }, { status: 400 });
  const subject = cleanText(form.get("subject"), SUPPORT_LIMITS.subject), body = cleanText(form.get("body"), SUPPORT_LIMITS.body);
  const category = form.get("category"), area = form.get("area"), priority = form.get("priority") || "normal";
  if (!subject || !body) return NextResponse.json({ error: "Add a short title and describe the problem." }, { status: 400 });
  if (!isSupportCategory(category)) return NextResponse.json({ error: "Choose what the problem is about." }, { status: 400 });
  if (!isSupportPriority(priority)) return NextResponse.json({ error: "Choose how urgent this is." }, { status: 400 });
  const recent = await prisma.supportTicket.count({ where: { organizationId: ctx.viewer.organizationId, openedByStaff: false, createdAt: { gte: new Date(Date.now() - 3600000) } } });
  if (recent >= SUPPORT_LIMITS.ticketsPerHourPerTenant) return NextResponse.json({ error: "You have sent several requests in the last hour. Add details to an existing request instead." }, { status: 429 });
  let attachments;
  try { attachments = await prepareAttachments(form.getAll("files")); } catch (err) {
    if (err instanceof AttachmentError) return NextResponse.json({ error: err.message }, { status: 400 });
    throw err;
  }
  const ticket = await createTicketWithMessage({
    organizationId: ctx.viewer.organizationId, createdByUserId: ctx.viewer.userId, createdByName: ctx.viewer.name, openedByStaff: false,
    subject, category, area: isSupportArea(area) ? String(area) : null, priority, body,
    authorType: "tenant", authorUserId: ctx.viewer.userId, authorName: ctx.viewer.name, attachments,
  });
  return NextResponse.json({ ticket: { id: ticket.id, number: ticket.number } }, { status: 201, headers: noStore });
}
