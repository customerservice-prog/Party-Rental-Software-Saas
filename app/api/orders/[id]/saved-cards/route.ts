import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { stripe } from "@/lib/stripe";
import { tenantPaymentAccount } from "@/lib/tenantPayments";
import { validPaymentMethodId } from "@/lib/virtualTerminal";
import { cardOrder, findMerchantCustomer, noStore, savedCardOwned, staffCardActor } from "@/lib/staffCardPayments";

// Remove a customer's saved card from the business's merchant account. Only a
// card Stripe confirms belongs to this order's customer can be removed.
export async function DELETE(request: NextRequest, { params: paramsPromise }: { params: Promise<{ id: string }> }) {
  const params = await paramsPromise;
  const actor = await staffCardActor(request);
  if ("response" in actor) return actor.response;
  const { organization, user } = actor;
  const paymentMethodId = request.nextUrl.searchParams.get("paymentMethodId");
  if (!validPaymentMethodId(paymentMethodId)) return NextResponse.json({ error: "Choose a saved card." }, { status: 400, headers: noStore });
  const order = await cardOrder(organization.id, params.id);
  if (!order) return NextResponse.json({ error: "Order not found" }, { status: 404, headers: noStore });
  const account = await tenantPaymentAccount(organization.id);
  if (!account.ok) return NextResponse.json({ error: "Card payments are temporarily unavailable." }, { status: 409, headers: noStore });
  const stripeCustomerId = await findMerchantCustomer(organization.id, order.customer.id, account.accountId);
  if (!stripeCustomerId || !(await savedCardOwned(account.accountId, stripeCustomerId, paymentMethodId))) return NextResponse.json({ error: "That saved card isn't available for this customer." }, { status: 404, headers: noStore });
  await stripe.paymentMethods.detach(paymentMethodId, {}, { stripeAccount: account.accountId });
  await prisma.auditLog.create({ data: { organizationId: organization.id, action: "payments.saved_card.removed", performedBy: user.id, details: JSON.stringify({ orderId: order.id, customerId: order.customer.id, paymentMethodId }) } });
  return NextResponse.json({ ok: true }, { headers: noStore });
}
