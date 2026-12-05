import { randomUUID } from "crypto";
import { prisma } from "./prisma";
import { afterStaffReply, afterTenantMessage, statusTimestamps, type SupportStatus } from "./support";
import type { PreparedAttachment } from "./supportAttachments";

const attachmentMeta = { id: true, messageId: true, fileName: true, contentType: true, size: true, createdAt: true } as const;

export async function createTicketWithMessage(input: {
  organizationId: string; createdByUserId: string | null; createdByName: string; openedByStaff: boolean;
  subject: string; category: string; area: string | null; priority: string; body: string;
  authorType: "tenant" | "staff"; authorUserId: string | null; authorName: string; attachments: PreparedAttachment[];
}) {
  const now = new Date(), ticketId = randomUUID(), messageId = randomUUID();
  return prisma.$transaction(async (tx) => {
    const ticket = await tx.supportTicket.create({ data: {
      id: ticketId, organizationId: input.organizationId, createdByUserId: input.createdByUserId, createdByName: input.createdByName,
      openedByStaff: input.openedByStaff, subject: input.subject, category: input.category, area: input.area, priority: input.priority,
      status: input.openedByStaff ? "pending" : "open", staffUnread: !input.openedByStaff, tenantUnread: input.openedByStaff,
      lastTenantMessageAt: input.openedByStaff ? null : now, lastStaffMessageAt: input.openedByStaff ? now : null,
      firstResponseAt: input.openedByStaff ? now : null,
    } });
    await tx.supportMessage.create({ data: { id: messageId, ticketId, authorType: input.authorType, authorUserId: input.authorUserId, authorName: input.authorName, body: input.body, internal: false, createdAt: now } });
    for (const a of input.attachments) await tx.supportAttachment.create({ data: { id: a.id, ticketId, messageId, fileName: a.fileName, contentType: a.contentType, size: a.size, data: a.data } });
    await tx.auditLog.create({ data: { organizationId: input.organizationId, performedBy: input.authorUserId || "unknown", action: input.openedByStaff ? "platform.support.ticket_opened_for_tenant" : "tenant.support.ticket_created", details: JSON.stringify({ ticketId, number: ticket.number, category: input.category, priority: input.priority }) } });
    return ticket;
  });
}

export async function addTenantMessage(ticketId: string, organizationId: string, author: { userId: string; name: string }, body: string, attachments: PreparedAttachment[]) {
  const now = new Date(), messageId = randomUUID();
  return prisma.$transaction(async (tx) => {
    const ticket = await tx.supportTicket.findFirst({ where: { id: ticketId, organizationId } });
    if (!ticket) return { error: "not_found" as const };
    const change = afterTenantMessage(ticket, now);
    if (!change) return { error: "closed" as const };
    await tx.supportMessage.create({ data: { id: messageId, ticketId, authorType: "tenant", authorUserId: author.userId, authorName: author.name, body, internal: false, createdAt: now } });
    for (const a of attachments) await tx.supportAttachment.create({ data: { id: a.id, ticketId, messageId, fileName: a.fileName, contentType: a.contentType, size: a.size, data: a.data } });
    await tx.supportTicket.update({ where: { id: ticketId }, data: { ...change, tenantUnread: false } });
    return { ok: true as const, reopened: ticket.status === "resolved" };
  });
}

export async function addStaffMessage(ticketId: string, author: { userId: string; name: string }, body: string, internal: boolean, nextStatus: SupportStatus | undefined, attachments: PreparedAttachment[]) {
  const now = new Date(), messageId = randomUUID();
  return prisma.$transaction(async (tx) => {
    const ticket = await tx.supportTicket.findUnique({ where: { id: ticketId } });
    if (!ticket) return { error: "not_found" as const };
    await tx.supportMessage.create({ data: { id: messageId, ticketId, authorType: "staff", authorUserId: author.userId, authorName: author.name, body, internal, createdAt: now } });
    for (const a of attachments) await tx.supportAttachment.create({ data: { id: a.id, ticketId, messageId, fileName: a.fileName, contentType: a.contentType, size: a.size, data: a.data } });
    const data = internal
      ? { staffUnread: false, ...(nextStatus ? { status: nextStatus, ...statusTimestamps(ticket, nextStatus, now) } : {}) }
      : { ...afterStaffReply(ticket, now, nextStatus), staffUnread: false };
    await tx.supportTicket.update({ where: { id: ticketId }, data });
    await tx.auditLog.create({ data: { organizationId: ticket.organizationId, performedBy: author.userId, action: internal ? "platform.support.internal_note" : "platform.support.replied", details: JSON.stringify({ ticketId, number: ticket.number, status: data.status || ticket.status }) } });
    return { ok: true as const };
  });
}

// Tenant-safe view: internal notes and their screenshots are never included.
export async function tenantTicketDetail(ticketId: string, organizationId: string) {
  const ticket = await prisma.supportTicket.findFirst({ where: { id: ticketId, organizationId } });
  if (!ticket) return null;
  const messages = await prisma.supportMessage.findMany({ where: { ticketId, internal: false }, orderBy: { createdAt: "asc" }, select: { id: true, authorType: true, authorName: true, body: true, createdAt: true } });
  const ids = messages.map((m) => m.id);
  const attachments = ids.length ? await prisma.supportAttachment.findMany({ where: { ticketId, messageId: { in: ids } }, select: attachmentMeta }) : [];
  return {
    ticket: {
      id: ticket.id, number: ticket.number, subject: ticket.subject, category: ticket.category, area: ticket.area, priority: ticket.priority,
      status: ticket.status, createdByName: ticket.createdByName, openedByStaff: ticket.openedByStaff, createdByUserId: ticket.createdByUserId, createdAt: ticket.createdAt, updatedAt: ticket.updatedAt,
      resolvedAt: ticket.resolvedAt, closedAt: ticket.closedAt, satisfaction: ticket.satisfaction, satisfactionComment: ticket.satisfactionComment, tenantUnread: ticket.tenantUnread,
    },
    messages: messages.map((m) => ({ ...m, authorName: m.authorType === "staff" ? m.authorName + " · Party Rental CRM Support" : m.authorName, attachments: attachments.filter((a) => a.messageId === m.id) })),
  };
}

export async function staffTicketDetail(ticketId: string) {
  const ticket = await prisma.supportTicket.findUnique({ where: { id: ticketId } });
  if (!ticket) return null;
  const [messages, attachments, organization, history, admins] = await Promise.all([
    prisma.supportMessage.findMany({ where: { ticketId }, orderBy: { createdAt: "asc" } }),
    prisma.supportAttachment.findMany({ where: { ticketId }, select: attachmentMeta }),
    prisma.organization.findFirst({ where: { id: ticket.organizationId }, select: {
      id: true, name: true, slug: true, status: true, planTier: true, trialEndsAt: true, createdAt: true, contactEmail: true, contactPhone: true, customDomain: true,
      website: { select: { publishedAt: true } }, subscription: { select: { status: true, planTier: true, billingInterval: true, currentPeriodEnd: true } },
      _count: { select: { users: true, items: true, customers: true, orders: true } },
      users: { where: { role: "owner", isActive: true }, select: { lastLoginAt: true, forcePasswordReset: true } },
    } }),
    prisma.supportTicket.findMany({ where: { organizationId: ticket.organizationId, id: { not: ticketId } }, orderBy: { createdAt: "desc" }, take: 10, select: { id: true, number: true, subject: true, status: true, createdAt: true } }),
    supportAssignees(),
  ]);
  return { ticket, messages: messages.map((m) => ({ ...m, attachments: attachments.filter((a) => a.messageId === m.id) })), organization, history, admins };
}

export async function supportAssignees() {
  return prisma.user.findMany({ where: { role: "platform_admin", isActive: true }, orderBy: { name: "asc" }, select: { id: true, name: true, username: true } });
}

export async function markStaffRead(ticketId: string) {
  await prisma.supportTicket.updateMany({ where: { id: ticketId, staffUnread: true }, data: { staffUnread: false } });
}

export async function markTenantRead(ticketId: string, organizationId: string) {
  await prisma.supportTicket.updateMany({ where: { id: ticketId, organizationId, tenantUnread: true }, data: { tenantUnread: false } });
}
