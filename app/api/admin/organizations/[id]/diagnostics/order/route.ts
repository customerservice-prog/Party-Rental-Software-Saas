import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requirePlatformAdmin } from "@/lib/admin";
import { explainOrder, loadOrderFacts } from "@/lib/orderLookup";

// Read-only "what happened with this order?" for one tenant. Contact details
// are masked; message bodies and payment references are never returned.
export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await requirePlatformAdmin("support");
  const { id } = await params;
  const orderNumber = (new URL(request.url).searchParams.get("order") || "").trim().slice(0, 60);
  if (!/^[A-Za-z0-9_-]{3,60}$/.test(orderNumber)) return NextResponse.json({ error: "Enter the order number, for example ORD-ABC123." }, { status: 400 });
  const facts = await loadOrderFacts(id, orderNumber);
  if (!facts) return NextResponse.json({ error: "No order with that number for this tenant." }, { status: 404 });
  const steps = explainOrder(facts);
  await prisma.auditLog.create({ data: { organizationId: id, performedBy: (session.user as { id: string }).id, action: "platform.tenant.diagnostics_order_check", details: JSON.stringify({ orderNumber: facts.order.orderNumber, problems: steps.filter((s) => s.state === "problem").map((s) => s.key) }) } });
  return NextResponse.json({
    orderNumber: facts.order.orderNumber,
    steps,
    payments: facts.payments.map((p) => ({ amount: p.amount, type: p.type, method: p.method, createdAt: p.createdAt })),
    messages: facts.messages,
    customer: { email: facts.customer.emailMasked, phone: facts.customer.phoneMasked },
  }, { headers: { "Cache-Control": "private, no-store" } });
}
