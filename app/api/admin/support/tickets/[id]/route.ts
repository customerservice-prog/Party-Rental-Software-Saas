import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { supportStaff, noStore } from "@/lib/supportAdmin";
import { cleanText, isSupportCategory, isSupportPriority, isSupportStatus, statusTimestamps, SUPPORT_LIMITS } from "@/lib/support";
import { AttachmentError, prepareAttachments } from "@/lib/supportAttachments";
import { addStaffMessage, markStaffRead, staffTicketDetail } from "@/lib/supportStore";
import { tenantControlState, type TenantControlRecord } from "@/lib/tenantControlCenter";

const notFound = () => NextResponse.json({ error: "Ticket not found." }, { status: 404 });

export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const ctx = await supportStaff(request);
  if ("response" in ctx) return ctx.response;
  const { id } = await params;
  const detail = await staffTicketDetail(id);
  if (!detail) return notFound();
  await markStaffRead(id);
  const state = detail.organization ? tenantControlState(detail.organization as TenantControlRecord) : null;
  return NextResponse.json({ ...detail, tenantState: state, me: ctx.staff.id }, { headers: noStore });
}

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const ctx = await supportStaff(request, { write: true });
  if ("response" in ctx) return ctx.response;
  const { id } = await params;
  const body = await request.json().catch(() => null) as Record<string, unknown> | null;
  if (!body) return NextResponse.json({ error: "Invalid update." }, { status: 400 });
  const ticket = await prisma.supportTicket.findUnique({ where: { id } });
  if (!ticket) return notFound();
  const data: Record<string, unknown> = {}, now = new Date();
  if (body.status !== undefined) {
    if (!isSupportStatus(body.status)) return NextResponse.json({ error: "Invalid status." }, { status: 400 });
    data.status = body.status;
    Object.assign(data, statusTimestamps(ticket, body.status, now));
    if ((ticket.status === "resolved" || ticket.status === "closed") && (body.status === "open" || body.status === "pending")) data.reopenCount = ticket.reopenCount + 1;
  }
  if (body.priority !== undefined) { if (!isSupportPriority(body.priority)) return NextResponse.json({ error: "Invalid priority." }, { status: 400 }); data.priority = body.priority; }
  if (body.category !== undefined) { if (!isSupportCategory(body.category)) return NextResponse.json({ error: "Invalid category." }, { status: 400 }); data.category = body.category; }
  if (body.assignedToUserId !== undefined) {
    if (body.assignedToUserId === null || body.assignedToUserId === "") data.assignedToUserId = null;
    else {
      const admin = await prisma.user.findFirst({ where: { id: String(body.assignedToUserId), role: "platform_admin", isActive: true }, select: { id: true } });
      if (!admin) return NextResponse.json({ error: "Choose an active platform team member." }, { status: 400 });
      data.assignedToUserId = admin.id;
    }
  }
  if (!Object.keys(data).length) return NextResponse.json({ error: "Nothing to update." }, { status: 400 });
  await prisma.$transaction([
    prisma.supportTicket.update({ where: { id }, data }),
    prisma.auditLog.create({ data: { organizationId: ticket.organizationId, performedBy: ctx.staff.id, action: "platform.support.ticket_updated", details: JSON.stringify({ ticketId: id, number: ticket.number, changes: Object.keys(data).filter((k) => !k.endsWith("At")), status: data.status, priority: data.priority, assignedToUserId: data.assignedToUserId }) } }),
  ]);
  return NextResponse.json({ success: true }, { headers: noStore });
}

// Reply to the tenant or add an internal note (multipart: body, internal, status, files).
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const ctx = await supportStaff(request, { write: true });
  if ("response" in ctx) return ctx.response;
  const { id } = await params;
  const form = await request.formData().catch(() => null);
  const body = cleanText(form?.get("body"), SUPPORT_LIMITS.body);
  if (!body) return NextResponse.json({ error: "Write a message before sending." }, { status: 400 });
  const internal = form?.get("internal") === "true", status = form?.get("status");
  if (status && !isSupportStatus(status)) return NextResponse.json({ error: "Invalid status." }, { status: 400 });
  let attachments;
  try { attachments = await prepareAttachments(form?.getAll("files") || []); } catch (err) {
    if (err instanceof AttachmentError) return NextResponse.json({ error: err.message }, { status: 400 });
    throw err;
  }
  const result = await addStaffMessage(id, { userId: ctx.staff.id, name: ctx.staff.name }, body, internal, isSupportStatus(status) ? status : undefined, attachments);
  if ("error" in result) return notFound();
  return NextResponse.json({ success: true }, { headers: noStore });
}
