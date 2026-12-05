import { NextResponse } from "next/server";
import { prisma } from "./prisma";
import { stripe } from "./stripe";
import { requireCurrentOrganization } from "./tenant";
import { requirePermission, authzErrorResponse } from "./authz";
import { tenantMutationOriginAllowed } from "./tenantMutationOrigin";
import { CARD_ATTEMPT_ACTION, CARD_ATTEMPTS_PER_HOUR } from "./virtualTerminal";

// Who may move a customer's money by card: signed-in owners and staff whose
// role grants payments.charge, from this tenant's own pages. Platform support
// can never charge or remove a card while viewing a tenant.
export async function staffCardActor(request: Request) {
  const organization = await requireCurrentOrganization();
  let user;
  try { user = await requirePermission(organization.id, "payments.charge"); } catch (err) { return { response: authzErrorResponse(err) } as const; }
  if (user.effectiveUserId) return { response: NextResponse.json({ error: "Cards can't be charged or removed from a support view. The business must do this itself." }, { status: 403 }) } as const;
  if (!tenantMutationOriginAllowed(request, organization)) return { response: NextResponse.json({ error: "Invalid request origin." }, { status: 403 }) } as const;
  return { organization, user } as const;
}

export const noStore = { "Cache-Control": "private, no-store" };

export function cardOrder(organizationId: string, orderId: string) {
  return prisma.order.findFirst({ where: { id: orderId, organizationId }, select: { id: true, orderNumber: true, status: true, totalAmount: true, amountPaid: true, customer: { select: { id: true, firstName: true, lastName: true, email: true, phone: true } } } });
}

export const chargeableStatus = (status: string) => !["cancelled", "canceled", "void", "voided"].includes(status.toLowerCase());

type Tx = Parameters<Parameters<typeof prisma.$transaction>[0]>[0];

// Card attempts are rate limited per business and per user so a stolen staff
// login can't be used to test stolen cards. Every attempt is audited.
export async function claimCardAttempt(organizationId: string, userId: string, details: Record<string, unknown>) {
  return prisma.$transaction(async (tx: Tx) => {
    await tx.$executeRawUnsafe(`SELECT pg_advisory_xact_lock(hashtext($1))`, `card-attempts:${organizationId}`);
    const since = new Date(Date.now() - 60 * 60 * 1000);
    const [all, mine] = await Promise.all([
      tx.auditLog.count({ where: { organizationId, action: CARD_ATTEMPT_ACTION, createdAt: { gte: since } } }),
      tx.auditLog.count({ where: { organizationId, action: CARD_ATTEMPT_ACTION, performedBy: userId, createdAt: { gte: since } } }),
    ]);
    if (all >= CARD_ATTEMPTS_PER_HOUR.organization || mine >= CARD_ATTEMPTS_PER_HOUR.user) return false;
    await tx.auditLog.create({ data: { organizationId, action: CARD_ATTEMPT_ACTION, performedBy: userId, details: JSON.stringify(details) } });
    return true;
  });
}

export async function findMerchantCustomer(organizationId: string, customerId: string, stripeAccountId: string) {
  const row = await prisma.merchantCustomer.findUnique({ where: { organizationId_customerId_stripeAccountId: { organizationId, customerId, stripeAccountId } }, select: { stripeCustomerId: true } });
  return row?.stripeCustomerId || null;
}

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// The customer's payment profile lives on the rental company's merchant
// account, so saved cards can only ever be charged by that business.
export async function ensureMerchantCustomer(organizationId: string, stripeAccountId: string, customer: { id: string; firstName: string; lastName: string; email: string; phone: string | null }) {
  const existing = await findMerchantCustomer(organizationId, customer.id, stripeAccountId);
  if (existing) return existing;
  const name = [customer.firstName, customer.lastName].filter(Boolean).join(" ").trim().slice(0, 200);
  const email = customer.email && EMAIL.test(customer.email.trim()) ? customer.email.trim().slice(0, 254) : undefined;
  const created = await stripe.customers.create(
    { ...(name ? { name } : {}), ...(email ? { email } : {}), ...(customer.phone ? { phone: customer.phone.slice(0, 40) } : {}), metadata: { organizationId, customerId: customer.id } },
    { stripeAccount: stripeAccountId, idempotencyKey: "prcrm-customer-" + organizationId + "-" + customer.id + "-" + stripeAccountId },
  );
  await prisma.merchantCustomer.upsert({
    where: { organizationId_customerId_stripeAccountId: { organizationId, customerId: customer.id, stripeAccountId } },
    create: { organizationId, customerId: customer.id, stripeAccountId, stripeCustomerId: created.id },
    update: {},
  });
  return (await findMerchantCustomer(organizationId, customer.id, stripeAccountId)) || created.id;
}

// A saved card may only be used or removed when Stripe confirms it is attached
// to this customer's profile on this merchant account.
export async function savedCardOwned(stripeAccountId: string, stripeCustomerId: string, paymentMethodId: string) {
  try {
    const pm = await stripe.paymentMethods.retrieve(paymentMethodId, {}, { stripeAccount: stripeAccountId });
    const owner = typeof pm.customer === "string" ? pm.customer : pm.customer?.id || null;
    return owner === stripeCustomerId && pm.type === "card";
  } catch {
    return false;
  }
}

export async function listSavedCards(stripeAccountId: string, stripeCustomerId: string) {
  const list = await stripe.customers.listPaymentMethods(stripeCustomerId, { type: "card", limit: 10 }, { stripeAccount: stripeAccountId, timeout: 8000, maxNetworkRetries: 1 });
  return list.data;
}
