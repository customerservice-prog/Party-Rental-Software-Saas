import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requirePlatformAdmin } from "@/lib/admin";
import { explainAvailability, loadAvailabilityFacts } from "@/lib/itemAvailabilityExplain";

const noStore = { "Cache-Control": "private, no-store" };
const DATE = /^\d{4}-\d{2}-\d{2}$/;

// Read-only: "why is this item unavailable on this date?" for one tenant.
// Without itemId it lists the tenant's items for the picker.
export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await requirePlatformAdmin("support");
  const { id } = await params;
  const p = new URL(request.url).searchParams;
  const itemId = (p.get("itemId") || "").slice(0, 100);
  if (!itemId) {
    const org = await prisma.organization.findFirst({ where: { id, slug: { not: "_platform_internal" } }, select: { id: true } });
    if (!org) return NextResponse.json({ error: "Tenant not found." }, { status: 404 });
    const items = await prisma.item.findMany({ where: { organizationId: id }, select: { id: true, name: true, quantity: true, status: true }, orderBy: { name: "asc" }, take: 1000 });
    return NextResponse.json({ items }, { headers: noStore });
  }
  const startRaw = p.get("start") || "", endRaw = p.get("end") || "";
  if (!DATE.test(startRaw) || (endRaw && !DATE.test(endRaw))) return NextResponse.json({ error: "Choose a valid date." }, { status: 400 });
  const start = new Date(startRaw), end = endRaw ? new Date(endRaw) : null;
  if (Number.isNaN(start.getTime()) || (end && (Number.isNaN(end.getTime()) || end < start))) return NextResponse.json({ error: "The end date cannot be before the start date." }, { status: 400 });
  const quantity = Math.min(1000, Math.max(1, Math.floor(Number(p.get("quantity")) || 1)));
  const loaded = await loadAvailabilityFacts(id, itemId, start, end, quantity);
  if (!loaded) return NextResponse.json({ error: "Item not found for this tenant." }, { status: 404 });
  const explanation = explainAvailability(loaded.facts);
  await prisma.auditLog.create({ data: { organizationId: id, performedBy: (session.user as { id: string }).id, action: "platform.tenant.diagnostics_item_check", details: JSON.stringify({ itemId, start: startRaw, end: endRaw || null, quantity, available: explanation.available, bookableOnline: explanation.bookableOnline }) } });
  return NextResponse.json({ ...explanation, item: loaded.facts.item, orders: loaded.facts.orders.slice(0, 50), components: loaded.facts.components }, { headers: noStore });
}
