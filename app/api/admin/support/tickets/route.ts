import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { supportStaff, noStore } from "@/lib/supportAdmin";
import { cleanText, isSupportCategory, isSupportPriority, isSupportStatus, isUnanswered, supportMetrics, SUPPORT_LIMITS } from "@/lib/support";
import { AttachmentError, prepareAttachments } from "@/lib/supportAttachments";
import { createTicketWithMessage, supportAssignees } from "@/lib/supportStore";

const PAGE = 50;

export async function GET(request: Request) {
  const ctx = await supportStaff(request);
  if ("response" in ctx) return ctx.response;
  const p = new URL(request.url).searchParams;
  const status = p.get("status") || "active", priority = p.get("priority") || "", category = p.get("category") || "", assignee = p.get("assignee") || "";
  const q = cleanText(p.get("q"), 100), page = Math.max(1, Math.min(200, Math.floor(Number(p.get("page")) || 1)));
  const where: Record<string, unknown> = {};
  if (status === "active") where.status = { in: ["open", "pending"] };
  else if (isSupportStatus(status)) where.status = status;
  if (isSupportPriority(priority)) where.priority = priority;
  if (isSupportCategory(category)) where.category = category;
  if (assignee === "me") where.assignedToUserId = ctx.staff.id;
  else if (assignee === "unassigned") where.assignedToUserId = null;
  else if (assignee) where.assignedToUserId = assignee;
  if (p.get("unread") === "1") where.staffUnread = true;
  if (q) {
    const number = Number(q.replace(/^#/, ""));
    const orgs = await prisma.organization.findMany({ where: { OR: [{ name: { contains: q, mode: "insensitive" } }, { slug: { contains: q.toLowerCase() } }] }, select: { id: true }, take: 50 });
    where.OR = [{ subject: { contains: q, mode: "insensitive" } }, { createdByName: { contains: q, mode: "insensitive" } }, ...(Number.isInteger(number) && number > 0 ? [{ number }] : []), ...(orgs.length ? [{ organizationId: { in: orgs.map((o) => o.id) } }] : [])];
  }
  const [rows, total, metricRows, admins] = await Promise.all([
    prisma.supportTicket.findMany({ where, orderBy: [{ staffUnread: "desc" }, { updatedAt: "desc" }], skip: (page - 1) * PAGE, take: PAGE }),
    prisma.supportTicket.count({ where }),
    prisma.supportTicket.findMany({ orderBy: { createdAt: "desc" }, take: 5000, select: { status: true, priority: true, category: true, assignedToUserId: true, staffUnread: true, createdAt: true, firstResponseAt: true, resolvedAt: true, lastTenantMessageAt: true, lastStaffMessageAt: true, satisfaction: true, reopenCount: true, openedByStaff: true } }),
    supportAssignees(),
  ]);
  const orgs = await prisma.organization.findMany({ where: { id: { in: [...new Set(rows.map((r) => r.organizationId))] } }, select: { id: true, name: true, slug: true, status: true, planTier: true } });
  const now = Date.now();
  return NextResponse.json({
    rows: rows.map((r) => ({ ...r, organization: orgs.find((o) => o.id === r.organizationId) || null, unanswered: isUnanswered(r, now) })),
    total, page, pageSize: PAGE, metrics: supportMetrics(metricRows, now), admins, me: ctx.staff.id,
  }, { headers: noStore });
}

// Open a ticket on a tenant's behalf (e.g. after a phone call).
export async function POST(request: Request) {
  const ctx = await supportStaff(request, { write: true });
  if ("response" in ctx) return ctx.response;
  const form = await request.formData().catch(() => null);
  if (!form) return NextResponse.json({ error: "Send the form again." }, { status: 400 });
  const organizationId = cleanText(form.get("organizationId"), 100), subject = cleanText(form.get("subject"), SUPPORT_LIMITS.subject), body = cleanText(form.get("body"), SUPPORT_LIMITS.body);
  const category = form.get("category"), priority = form.get("priority") || "normal";
  const org = organizationId ? await prisma.organization.findFirst({ where: { id: organizationId, slug: { not: "_platform_internal" } }, select: { id: true, name: true } }) : null;
  if (!org) return NextResponse.json({ error: "Choose the tenant this request is for." }, { status: 400 });
  if (!subject || !body) return NextResponse.json({ error: "Add a title and the first message." }, { status: 400 });
  if (!isSupportCategory(category) || !isSupportPriority(priority)) return NextResponse.json({ error: "Choose a category and priority." }, { status: 400 });
  let attachments;
  try { attachments = await prepareAttachments(form.getAll("files")); } catch (err) {
    if (err instanceof AttachmentError) return NextResponse.json({ error: err.message }, { status: 400 });
    throw err;
  }
  const ticket = await createTicketWithMessage({ organizationId: org.id, createdByUserId: null, createdByName: org.name, openedByStaff: true, subject, category, area: null, priority, body, authorType: "staff", authorUserId: ctx.staff.id, authorName: ctx.staff.name, attachments });
  await prisma.supportTicket.update({ where: { id: ticket.id }, data: { assignedToUserId: ctx.staff.id } });
  return NextResponse.json({ ticket: { id: ticket.id, number: ticket.number } }, { status: 201, headers: noStore });
}
