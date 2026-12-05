import type Stripe from "stripe";
import { stripe } from "./stripe";
import { prisma } from "./prisma";
import { applicationFeeCents, stripeKeyMode } from "./merchantPayments";

// Rental payments belong to the rental company. A charge is only ever created
// as a DIRECT charge on the tenant's own Party Rental CRM Payments merchant
// account, after Stripe reports it can accept cards and only while Party
// Rental CRM has not paused it. Otherwise no Stripe session is created at all,
// so a customer's rental money can never settle in Party Rental CRM's own
// account (which only holds platform subscription revenue and earned fees).

export const NOT_ACCEPTING_CARDS = "This rental company is not accepting online card payments yet. Please contact them directly to book or pay.";

export type TenantPaymentAccount =
  | { ok: true; accountId: string; feeBasisPoints: number; feeFixedCents: number }
  | { ok: false; reason: "not_connected" | "invalid_account" | "onboarding_incomplete" | "provider_unavailable" | "paused" | "fee_not_accepted" };

export function validConnectedAccountId(value: string | null | undefined): value is string {
  return typeof value === "string" && /^acct_[A-Za-z0-9]+$/.test(value);
}

type MerchantRow = { stripeAccountId: string | null; pausedAt: Date | null; feeBasisPoints: number | null; feeFixedCents: number | null; termsAcceptedAt: Date | null } | null;
type AccountReader = (id: string) => Promise<Pick<Stripe.Account, "id" | "charges_enabled">>;
const readAccount: AccountReader = (id) => stripe.accounts.retrieve(id, {}, { timeout: 8000, maxNetworkRetries: 1 });
const readMerchant = (organizationId: string): Promise<MerchantRow> => prisma.merchantAccount.findUnique({ where: { organizationId }, select: { stripeAccountId: true, pausedAt: true, feeBasisPoints: true, feeFixedCents: true, termsAcceptedAt: true } });

export async function tenantPaymentAccount(organizationId: string, deps: { read?: AccountReader; merchant?: (id: string) => Promise<MerchantRow> } = {}): Promise<TenantPaymentAccount> {
  const merchant = await (deps.merchant || readMerchant)(organizationId).catch(() => null);
  if (!merchant?.stripeAccountId) return { ok: false, reason: "not_connected" };
  if (!validConnectedAccountId(merchant.stripeAccountId)) return { ok: false, reason: "invalid_account" };
  if (merchant.pausedAt) return { ok: false, reason: "paused" };
  if (!merchant.termsAcceptedAt || merchant.feeBasisPoints === null || merchant.feeFixedCents === null) return { ok: false, reason: "fee_not_accepted" };
  if (!stripeKeyMode()) return { ok: false, reason: "provider_unavailable" };
  try {
    const account = await (deps.read || readAccount)(merchant.stripeAccountId);
    if (account.id !== merchant.stripeAccountId) return { ok: false, reason: "invalid_account" };
    if (!account.charges_enabled) return { ok: false, reason: "onboarding_incomplete" };
    return { ok: true, accountId: merchant.stripeAccountId, feeBasisPoints: merchant.feeBasisPoints, feeFixedCents: merchant.feeFixedCents };
  } catch {
    return { ok: false, reason: "provider_unavailable" };
  }
}

// Direct charge on the merchant account: the rental company is the merchant
// of record (its name on the card statement), Stripe fees come from its
// account, and the platform's accepted transaction fee is the application fee.
export function tenantDirectCharge(account: { accountId: string; feeBasisPoints: number; feeFixedCents: number }, amountCents: number, metadata: Record<string, string>) {
  if (!validConnectedAccountId(account.accountId)) throw new Error("A merchant account is required for rental payments.");
  const fee = applicationFeeCents(amountCents, account.feeBasisPoints, account.feeFixedCents);
  const paymentIntentData: Stripe.Checkout.SessionCreateParams.PaymentIntentData = { ...(fee > 0 ? { application_fee_amount: fee } : {}), metadata: { ...metadata, applicationFeeCents: String(fee) } };
  return { paymentIntentData, applicationFeeCents: fee, requestOptions: { stripeAccount: account.accountId } as Stripe.RequestOptions };
}
