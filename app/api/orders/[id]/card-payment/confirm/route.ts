import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { stripe } from "@/lib/stripe";
import { tenantPaymentAccount } from "@/lib/tenantPayments";
import { recordIntentPayment } from "@/lib/paymentsWebhook";
import { intentBelongsTo, validPaymentIntentId } from "@/lib/virtualTerminal";
import { cardOrder, noStore, staffCardActor } from "@/lib/staffCardPayments";

const CANCELLABLE = ["requires_payment_method", "requires_confirmation", "requires_action"];

// After Stripe.js confirms a card, record it on the order straight away (the
// webhook records it too; whichever is second does nothing). Staff can also
// abandon a card entry they started. Only this tenant's own payment for this
// order is ever read, recorded or cancelled.
export async function POST(request: NextRequest, { params: paramsPromise }: { params: Promise<{ id: string }> }) {
  const params = await paramsPromise;
  const actor = await staffCardActor(request);
  if ("response" in actor) return actor.response;
  const { organization, user } = actor;
  const body = await request.json().catch(() => null) as { paymentIntentId?: unknown; action?: unknown } | null;
  if (!body || !validPaymentIntentId(body.paymentIntentId)) return NextResponse.json({ error: "Invalid request." }, { status: 400, headers: noStore });
  const order = await cardOrder(organization.id, params.id);
  if (!order) return NextResponse.json({ error: "Order not found" }, { status: 404, headers: noStore });
  const account = await tenantPaymentAccount(organization.id);
  if (!account.ok) return NextResponse.json({ error: "Card payments are temporarily unavailable. The payment will appear on the order once it is confirmed." }, { status: 409, headers: noStore });
  let intent;
  try { intent = await stripe.paymentIntents.retrieve(body.paymentIntentId, {}, { stripeAccount: account.accountId }); }
  catch { return NextResponse.json({ error: "Payment not found." }, { status: 404, headers: noStore }); }
  if (!intentBelongsTo(intent, organization.id, order.id)) return NextResponse.json({ error: "Payment not found." }, { status: 404, headers: noStore });

  if (body.action === "cancel") {
    if (CANCELLABLE.includes(intent.status)) {
      await stripe.paymentIntents.cancel(intent.id, {}, { stripeAccount: account.accountId });
      await prisma.auditLog.create({ data: { organizationId: organization.id, action: "payments.card.cancelled", performedBy: user.id, details: JSON.stringify({ orderId: order.id, paymentIntentId: intent.id }) } });
      return NextResponse.json({ status: "canceled" }, { headers: noStore });
    }
    return NextResponse.json({ status: intent.status }, { headers: noStore });
  }
  if (intent.status === "succeeded") {
    await recordIntentPayment(organization.id, account.accountId, intent, intent.livemode);
    await prisma.auditLog.create({ data: { organizationId: organization.id, action: "payments.virtual_terminal.charged", performedBy: user.id, details: JSON.stringify({ orderId: order.id, paymentIntentId: intent.id, amountCents: intent.amount_received }) } });
  }
  return NextResponse.json({ status: intent.status }, { headers: noStore });
}
