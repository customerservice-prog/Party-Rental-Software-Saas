import { NextResponse } from "next/server";
import { requireCurrentOrganization } from "@/lib/tenant";
import { requirePermission, authzErrorResponse } from "@/lib/authz";
import { tenantMutationOriginAllowed } from "@/lib/tenantMutationOrigin";
import { prisma } from "@/lib/prisma";

// Mark a website inquiry reviewed or new again. Customer managers only, for
// this company's inquiries only.
export async function PATCH(request: Request) {
  const organization = await requireCurrentOrganization();
  let user;
  try { user = await requirePermission(organization.id, "customers.manage"); } catch (err) { return authzErrorResponse(err); }
  if (!tenantMutationOriginAllowed(request, organization)) return NextResponse.json({ error: "Invalid request origin." }, { status: 403 });
  const body = (await request.json().catch(() => null)) as { id?: unknown; reviewed?: unknown } | null;
  if (!body || typeof body.id !== "string" || typeof body.reviewed !== "boolean") return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  const changed = await prisma.websiteInquiry.updateMany({ where: { id: body.id, organizationId: organization.id }, data: body.reviewed ? { status: "reviewed", reviewedAt: new Date(), reviewedBy: user.id } : { status: "new", reviewedAt: null, reviewedBy: null } });
  if (changed.count !== 1) return NextResponse.json({ error: "Inquiry not found." }, { status: 404 });
  await prisma.auditLog.create({ data: { organizationId: organization.id, performedBy: user.id, action: body.reviewed ? "inquiry.reviewed" : "inquiry.reopened", details: JSON.stringify({ inquiryId: body.id }) } });
  return NextResponse.json({ ok: true });
}
