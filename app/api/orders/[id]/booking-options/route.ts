import { NextResponse } from "next/server";
import { getCurrentOrganization } from "@/lib/tenant";
import { requirePermission, authzErrorResponse } from "@/lib/authz";
import { tenantMutationOriginAllowed } from "@/lib/tenantMutationOrigin";
import { prisma } from "@/lib/prisma";
import { resolveBookingDetails } from "@/lib/orderBookingOptions";

const reply = (body: object, status = 200) => NextResponse.json(body, { status, headers: { "Cache-Control": "private, no-store" } });
export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const org = await getCurrentOrganization();
  if (!org || org.status === "suspended" || org.slug === "_platform_internal") return reply({ error: "Sign in to your rental business." }, 401);
  let actor;
  try { actor = await requirePermission(org.id, "orders.manage"); } catch (error) { return authzErrorResponse(error); }
  if (!tenantMutationOriginAllowed(request, org)) return reply({ error: "Invalid request origin." }, 403);
  const body = await request.json().catch(() => null);
  if (!body || typeof body !== "object" || Array.isArray(body) || !Object.keys(body).length || Object.keys(body).some(key => key !== "referenceId" && key !== "setupSurfaceId")) return reply({ error: "Choose booking details to update." }, 400);
  const { id } = await params;
  const result = await prisma.$transaction(async tx => {
    const current = await tx.order.findFirst({ where: { id, organizationId: org.id }, select: { id: true } });
    if (!current) return { status: 404, body: { error: "Order not found." } };
    const resolved = await resolveBookingDetails(tx, org.id, body);
    if (!resolved.ok || !Object.keys(resolved.data).length) return { status: 400, body: { error: "Choose current booking details from this rental business." } };
    const changed = await tx.order.updateMany({ where: { id, organizationId: org.id }, data: resolved.data });
    if (changed.count !== 1) return { status: 404, body: { error: "Order not found." } };
    await tx.auditLog.create({ data: { organizationId: org.id, performedBy: actor.id, action: "order.booking_details.updated", details: JSON.stringify({ orderId: id, fields: Object.keys(resolved.data) }) } });
    return { status: 200, body: { ok: true } };
  }, { isolationLevel: "Serializable" });
  return reply(result.body, result.status);
}
