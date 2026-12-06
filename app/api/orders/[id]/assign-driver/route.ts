import { NextRequest, NextResponse } from "next/server";
import { requireCurrentOrganization } from "@/lib/tenant";
import { requirePermission, authzErrorResponse } from "@/lib/authz";
import { prisma } from "@/lib/prisma";

export async function PATCH(request: NextRequest, { params: paramsPromise }: { params: Promise<{ id: string }> }) {
  const { id } = await paramsPromise;
  const organization = await requireCurrentOrganization();
  let actor;
  try { actor = await requirePermission(organization.id, "drivers.manage"); }
  catch (err) { return authzErrorResponse(err); }
  const body = await request.json().catch(() => null);
  if (!body || (body.driverId !== null && (typeof body.driverId !== "string" || !body.driverId.trim())) ||
      (body.leg !== undefined && body.leg !== "delivery" && body.leg !== "collection")) {
    return NextResponse.json({ error: "Choose a valid driver or Unassigned and a valid job type." }, { status: 400 });
  }
  const leg = body.leg === "collection" ? "collection" : "delivery";
  const driverId: string | null = body.driverId;
  const scope = { id, organizationId: organization.id };
  const outcome = await prisma.$transaction(async tx => {
    const order = await tx.order.findFirst({ where: scope, select: { deliveryType: true, deliveryDriverId: true, pickupDriverId: true } });
    if (!order) return { status: 404, error: "Order not found." };
    if (order.deliveryType === "pickup") return { status: 400, error: "Customer counter orders do not need an event driver." };
    if (driverId && !await tx.driver.findFirst({ where: { id: driverId, organizationId: organization.id, isActive: true }, select: { id: true } })) {
      return { status: 404, error: "Driver not found." };
    }
    const previous = leg === "collection" ? order.pickupDriverId : order.deliveryDriverId;
    if (previous === driverId) return { status: 200 };
    const match = leg === "collection" ? { pickupDriverId: previous } : { deliveryDriverId: previous };
    const data = leg === "collection" ? { pickupDriverId: driverId } : { deliveryDriverId: driverId };
    const changed = await tx.order.updateMany({ where: { ...scope, ...match, deliveryType: order.deliveryType }, data });
    if (!changed.count) return { status: 409, error: "Assignment changed. Refresh and try again." };
    await tx.auditLog.create({ data: { organizationId: organization.id, performedBy: actor.id, action: "order.driver.assigned",
      details: JSON.stringify({ orderId: id, leg, previousDriverId: previous, driverId }) } });
    return { status: 200 };
  });
  if ("error" in outcome) return NextResponse.json({ error: outcome.error }, { status: outcome.status });
  return NextResponse.json({ ok: true });
}
