import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requirePlatformAdmin } from "@/lib/admin";
import { isAdminRequestOriginAllowed } from "@/lib/adminRequest";
import { doNotRentMatchFields, normalizeAddress, normalizeEmail, normalizePhone } from "@/lib/doNotRent";

// "Why can't this customer book?" Checks the details the customer used against
// the tenant's Do Not Rent list with the same matching checkout uses. POST keeps
// the details out of URLs and logs; the audit records only which fields matched.
// Reasons are not returned: the tenant reviews them on their Do Not Rent page.
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await requirePlatformAdmin("support");
  if (!isAdminRequestOriginAllowed(request)) return NextResponse.json({ error: "Invalid request origin." }, { status: 403 });
  const { id } = await params;
  const body = await request.json().catch(() => null) as Record<string, unknown> | null;
  const field = (k: string, n: number) => (typeof body?.[k] === "string" ? (body[k] as string).trim().slice(0, n) : "");
  const input = { email: field("email", 320), phone: field("phone", 50), address: field("address", 500) };
  if (!normalizeEmail(input.email) && !normalizePhone(input.phone) && !normalizeAddress(input.address)) return NextResponse.json({ error: "Enter the customer's email, phone or address." }, { status: 400 });
  const org = await prisma.organization.findFirst({ where: { id, slug: { not: "_platform_internal" } }, select: { id: true } });
  if (!org) return NextResponse.json({ error: "Tenant not found." }, { status: 404 });
  const rows = await prisma.doNotRentRestriction.findMany({ where: { organizationId: id }, select: { id: true, email: true, phone: true, address: true, isActive: true, createdAt: true, reason: true }, orderBy: { createdAt: "asc" }, take: 20000 });
  const matches = rows.map((r) => ({ r, fields: doNotRentMatchFields(r, input) })).filter((m) => m.fields.length);
  const active = matches.filter((m) => m.r.isActive), inactive = matches.filter((m) => !m.r.isActive);
  const since = new Date(Date.now() - 30 * 86400000);
  const recentAttempts = active.length ? await prisma.blockedBookingAttempt.count({ where: { organizationId: id, restrictionId: { in: active.map((m) => m.r.id) }, createdAt: { gte: since } } }) : 0;
  const result = {
    blocked: active.length > 0,
    active: active.map((m) => ({ fields: m.fields, createdAt: m.r.createdAt, hasReason: Boolean(m.r.reason && m.r.reason.trim()) })),
    inactiveMatches: inactive.length,
    recentAttempts,
    checked: { email: Boolean(normalizeEmail(input.email)), phone: Boolean(normalizePhone(input.phone)), address: Boolean(normalizeAddress(input.address)) },
  };
  await prisma.auditLog.create({ data: { organizationId: id, performedBy: (session.user as { id: string }).id, action: "platform.tenant.diagnostics_do_not_rent_check", details: JSON.stringify({ checked: result.checked, blocked: result.blocked, matchedFields: [...new Set(active.flatMap((m) => m.fields))], inactiveMatches: inactive.length }) } });
  return NextResponse.json(result, { headers: { "Cache-Control": "private, no-store" } });
}
