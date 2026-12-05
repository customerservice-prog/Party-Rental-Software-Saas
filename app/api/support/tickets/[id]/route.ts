import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { supportViewer, ticketVisibilityWhere } from "@/lib/supportTenant";
import { cleanText, SUPPORT_LIMITS, tenantCanSeeTicket } from "@/lib/support";
import { AttachmentError, prepareAttachments } from "@/lib/supportAttachments";
import { addTenantMessage, markTenantRead, tenantTicketDetail } from "@/lib/supportStore";

const noStore = { "Cache-Control": "private, no-store" };
const notFound = () => NextResponse.json({ error: "This support request is not available." }, { status: 404 });

async function visibleTicket(id: string, viewer: Parameters<typeof ticketVisibilityWhere>[0]) {
  return prisma.supportTicket.findFirst({ where: { id, ...ticketVisibilityWhere(viewer) } });
}

export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const ctx = await supportViewer(request);
  if ("response" in ctx) return ctx.response;
  const { id } = await params;
  const detail = await tenantTicketDetail(id, ctx.viewer.organizationId);
  if (!detail || !tenantCanSeeTicket(ctx.viewer, detail.ticket)) return notFound();
  if (!ctx.viewer.supportView) await markTenantRead(id, ctx.viewer.organizationId);
  return NextResponse.json(detail, { headers: noStore });
}

// Reply to support (multipart form: body, files).
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const ctx = await supportViewer(request, { write: true });
  if ("response" in ctx) return ctx.response;
  const { id } = await params;
  if (!(await visibleTicket(id, ctx.viewer))) return notFound();
  const form = await request.formData().catch(() => null);
  const body = cleanText(form?.get("body"), SUPPORT_LIMITS.body);
  if (!body) return NextResponse.json({ error: "Write a message before sending." }, { status: 400 });
  let attachments;
  try { attachments = await prepareAttachments(form?.getAll("files") || []); } catch (err) {
    if (err instanceof AttachmentError) return NextResponse.json({ error: err.message }, { status: 400 });
    throw err;
  }
  const result = await addTenantMessage(id, ctx.viewer.organizationId, { userId: ctx.viewer.userId, name: ctx.viewer.name }, body, attachments);
  if ("error" in result) return result.error === "closed" ? NextResponse.json({ error: "This request is closed. Start a new request and mention this one." }, { status: 409 }) : notFound();
  return NextResponse.json({ success: true, reopened: result.reopened }, { headers: noStore });
}

// Tenant actions: mark resolved, reopen a resolved request, or rate support.
export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const ctx = await supportViewer(request, { write: true });
  if ("response" in ctx) return ctx.response;
  const { id } = await params;
  const ticket = await visibleTicket(id, ctx.viewer);
  if (!ticket) return notFound();
  const body = await request.json().catch(() => null) as { action?: string; satisfaction?: number; comment?: string } | null;
  const now = new Date();
  if (body?.action === "resolve") {
    if (ticket.status === "closed" || ticket.status === "resolved") return NextResponse.json({ error: "This request is already resolved." }, { status: 409 });
    await prisma.supportTicket.update({ where: { id }, data: { status: "resolved", resolvedAt: now } });
  } else if (body?.action === "reopen") {
    if (ticket.status !== "resolved") return NextResponse.json({ error: ticket.status === "closed" ? "Closed requests cannot be reopened. Start a new request instead." : "This request is still open." }, { status: 409 });
    await prisma.supportTicket.update({ where: { id }, data: { status: "open", resolvedAt: null, reopenCount: { increment: 1 }, staffUnread: true, lastTenantMessageAt: now } });
  } else if (body?.action === "rate") {
    const score = Number(body.satisfaction);
    if (!["resolved", "closed"].includes(ticket.status)) return NextResponse.json({ error: "You can rate support once the request is resolved." }, { status: 409 });
    if (!Number.isInteger(score) || score < 1 || score > 5) return NextResponse.json({ error: "Choose a rating from 1 to 5." }, { status: 400 });
    await prisma.supportTicket.update({ where: { id }, data: { satisfaction: score, satisfactionComment: cleanText(body.comment, 1000) || null } });
  } else {
    return NextResponse.json({ error: "Unknown action." }, { status: 400 });
  }
  await prisma.auditLog.create({ data: { organizationId: ctx.viewer.organizationId, performedBy: ctx.viewer.userId, action: "tenant.support.ticket_" + body.action, details: JSON.stringify({ ticketId: id, number: ticket.number }) } });
  return NextResponse.json({ success: true }, { headers: noStore });
}
