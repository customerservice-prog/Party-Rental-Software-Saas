import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requirePlatformAdmin } from "@/lib/admin";
import { isAdminRequestOriginAllowed } from "@/lib/adminRequest";
import { explainDeliveryQuote } from "@/lib/deliveryExplain";

// Read-only delivery quote check. POST keeps the customer's address out of
// URLs and server logs; only the ZIP code is recorded in the audit log.
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await requirePlatformAdmin("support");
  if (!isAdminRequestOriginAllowed(request)) return NextResponse.json({ error: "Invalid request origin." }, { status: 403 });
  const { id } = await params;
  const body = await request.json().catch(() => null) as { address?: unknown } | null;
  const address = typeof body?.address === "string" ? body.address.trim().slice(0, 500) : "";
  if (!address) return NextResponse.json({ error: "Enter the delivery address the customer used." }, { status: 400 });
  const org = await prisma.organization.findFirst({ where: { id, slug: { not: "_platform_internal" } }, select: { id: true, deliveryPolicy: true, flatDeliveryFee: true } });
  if (!org) return NextResponse.json({ error: "Tenant not found." }, { status: 404 });
  const result = explainDeliveryQuote(org.deliveryPolicy, org.flatDeliveryFee, address);
  await prisma.auditLog.create({ data: { organizationId: id, performedBy: (session.user as { id: string }).id, action: "platform.tenant.diagnostics_delivery_check", details: JSON.stringify({ zip: result.zip, allowed: result.quote.allowed, fee: result.quote.fee, area: result.quote.area }) } });
  return NextResponse.json(result, { headers: { "Cache-Control": "private, no-store" } });
}
