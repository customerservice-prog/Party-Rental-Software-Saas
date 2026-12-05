import type Stripe from "stripe";
import { getPlatformSetting } from "./platformControl";
import { stripeKeyMode } from "./stripeMode";
export { stripeKeyMode, type KeyMode } from "./stripeMode";

// Party Rental CRM Payments. One merchant account per rental company on
// Stripe Connect, created behind the scenes with:
//   - no Stripe dashboard (everything happens inside Party Rental CRM through
//     embedded components),
//   - Stripe-collected verification (SSN/EIN, owners, bank, documents and the
//     Stripe services agreement never touch our servers),
//   - Stripe-owned loss liability and underwriting (Stripe's rule: an account
//     without a dashboard cannot combine Stripe-run verification with
//     platform-owned losses), and
//   - Stripe fees paid by the merchant account; the platform earns its
//     approved transaction fee as a separate application fee.
// Rental payments are DIRECT charges on the merchant account, so rental money
// never enters the platform balance with subscription revenue.

export const PAYMENTS_BRAND = "Party Rental CRM Payments";
export const PAYMENTS_TERMS_VERSION = "2026-12-05";
export const FEE_SCHEDULE_SETTING = "payments_fee_schedule";
export const MAX_FEE_BASIS_POINTS = 300; // 3.00%
export const MAX_FEE_FIXED_CENTS = 100; // $1.00
export const EQUIPMENT_RENTAL_MCC = "7394";

export type FeeSchedule = { basisPoints: number; fixedCents: number; approvedBy: string; approvedAt: string; version: number };
export type MerchantStatus = "not_started" | "verification" | "review" | "restricted" | "active" | "rejected" | "paused";

export function validFeeSchedule(value: unknown): FeeSchedule | null {
  const v = value as Partial<FeeSchedule> | null;
  if (!v || typeof v !== "object") return null;
  const bp = v.basisPoints, fixed = v.fixedCents;
  if (!Number.isInteger(bp) || (bp as number) < 0 || (bp as number) > MAX_FEE_BASIS_POINTS) return null;
  if (!Number.isInteger(fixed) || (fixed as number) < 0 || (fixed as number) > MAX_FEE_FIXED_CENTS) return null;
  if (typeof v.approvedBy !== "string" || !v.approvedBy || typeof v.approvedAt !== "string" || !Number.isInteger(v.version)) return null;
  return { basisPoints: bp as number, fixedCents: fixed as number, approvedBy: v.approvedBy, approvedAt: v.approvedAt, version: v.version as number };
}

export async function approvedFeeSchedule(): Promise<FeeSchedule | null> {
  return validFeeSchedule(await getPlatformSetting<unknown>(FEE_SCHEDULE_SETTING, null).catch(() => null));
}

export function describeFee(bp: number, fixedCents: number) {
  const pct = (bp / 100).toFixed(bp % 10 === 0 ? 1 : 2).replace(/\.0$/, "") + "%";
  return fixedCents ? pct + " + " + (fixedCents < 100 ? fixedCents + "¢" : "$" + (fixedCents / 100).toFixed(2)) : pct;
}

// Never more than the charge; rounded to the cent.
export function applicationFeeCents(amountCents: number, bp: number, fixedCents: number) {
  if (!Number.isInteger(amountCents) || amountCents <= 0) return 0;
  const fee = Math.round((amountCents * bp) / 10000) + fixedCents;
  return Math.max(0, Math.min(amountCents, fee));
}

export function publishableKey(): string | null {
  const key = process.env.STRIPE_PUBLISHABLE_KEY || process.env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY || "";
  const mode = stripeKeyMode();
  if (!mode || !/^pk_(live|test)_[A-Za-z0-9]+$/.test(key)) return null;
  return key.startsWith("pk_" + mode + "_") ? key : null; // never mix live and test
}
export function paymentsPlatformReady() {
  return Boolean(stripeKeyMode() && publishableKey() && process.env.STRIPE_CONNECT_WEBHOOK_SECRET);
}

export type ProcessingProfile = { legalName: string; businessType: "company" | "individual" | "non_profit"; website: string | null; monthlyVolumeCents: number; averageTicketCents: number; maxTicketCents: number; onlinePercent: number; seasonal: boolean };

const dollars = (v: unknown, max: number) => { const n = Number(v); return Number.isFinite(n) && n >= 0 && n <= max ? Math.round(n * 100) : null; };
export function parseProcessingProfile(body: Record<string, unknown>): { profile?: ProcessingProfile; error?: string } {
  const legalName = typeof body.legalName === "string" ? body.legalName.trim().slice(0, 200) : "";
  if (legalName.length < 2) return { error: "Enter the business's legal name as registered with the IRS or your state." };
  const businessType = body.businessType === "individual" || body.businessType === "non_profit" ? body.businessType : body.businessType === "company" ? "company" : null;
  if (!businessType) return { error: "Choose the business type." };
  let website: string | null = typeof body.website === "string" ? body.website.trim().slice(0, 300) : "";
  if (website && !/^https?:\/\/[^\s]+\.[^\s]+$/i.test(website)) return { error: "Enter the website as a full address starting with https://, or leave it blank." };
  website = website || null;
  const monthly = dollars(body.monthlyVolume, 50_000_000), avg = dollars(body.averageTicket, 1_000_000), max = dollars(body.maxTicket, 5_000_000);
  if (monthly === null || avg === null || max === null || avg === 0 || max === 0) return { error: "Enter your expected monthly card volume, average sale and largest sale in dollars." };
  if (max < avg) return { error: "The largest sale cannot be smaller than the average sale." };
  const online = Number(body.onlinePercent);
  if (!Number.isInteger(online) || online < 0 || online > 100) return { error: "Enter the share of card payments taken online as a whole number from 0 to 100." };
  return { profile: { legalName, businessType, website, monthlyVolumeCents: monthly, averageTicketCents: avg, maxTicketCents: max, onlinePercent: online, seasonal: body.seasonal === true } };
}

export function merchantAccountCreateParams(org: { id: string; name: string; contactEmail: string | null; contactPhone?: string | null }, profile: ProcessingProfile, publicSiteUrl: string | null): Stripe.AccountCreateParams {
  return {
    country: "US",
    email: org.contactEmail || undefined,
    business_type: profile.businessType,
    controller: {
      stripe_dashboard: { type: "none" },
      requirement_collection: "stripe",
      losses: { payments: "stripe" },
      fees: { payer: "account" },
    },
    capabilities: { card_payments: { requested: true }, transfers: { requested: true } },
    business_profile: {
      name: org.name.slice(0, 100),
      mcc: EQUIPMENT_RENTAL_MCC,
      product_description: "Party and event equipment rentals (tents, tables, chairs, inflatables) booked through Party Rental CRM.",
      url: profile.website || publicSiteUrl || undefined,
      support_email: org.contactEmail || undefined,
    },
    metadata: { organizationId: org.id, platform: "party-rental-crm", termsVersion: PAYMENTS_TERMS_VERSION },
  };
}

// The embedded components a merchant sees inside Party Rental CRM.
export function accountSessionComponents(status: MerchantStatus): Stripe.AccountSessionCreateParams.Components {
  const onboarding = { account_onboarding: { enabled: true, features: { external_account_collection: true } }, notification_banner: { enabled: true, features: { external_account_collection: true } } };
  if (status === "not_started" || status === "rejected" || status === "paused") return {};
  return {
    ...onboarding,
    account_management: { enabled: true, features: { external_account_collection: true } },
    payments: { enabled: true, features: { refund_management: true, dispute_management: true, capture_payments: true } },
    payouts: { enabled: true, features: { instant_payouts: false, standard_payouts: true, edit_payout_schedule: true, external_account_collection: true } },
    documents: { enabled: true },
  };
}

// Derived from Stripe's own account state; never from anything the tenant types.
export function deriveMerchantStatus(account: { charges_enabled?: boolean; details_submitted?: boolean; requirements?: { disabled_reason?: string | null; currently_due?: string[] | null; past_due?: string[] | null; pending_verification?: string[] | null } | null } | null, paused: boolean): MerchantStatus {
  if (paused) return "paused";
  if (!account) return "not_started";
  const reason = account.requirements?.disabled_reason || "";
  if (/^rejected/.test(reason)) return "rejected";
  if (account.charges_enabled) return (account.requirements?.past_due?.length || 0) > 0 ? "restricted" : "active";
  if (!account.details_submitted) return "verification";
  if ((account.requirements?.pending_verification?.length || 0) > 0 || reason === "requirements.pending_verification" || reason === "under_review") return "review";
  return (account.requirements?.currently_due?.length || 0) > 0 || (account.requirements?.past_due?.length || 0) > 0 ? "restricted" : "review";
}

export function merchantSyncFields(account: Stripe.Account) {
  return {
    chargesEnabled: Boolean(account.charges_enabled),
    payoutsEnabled: Boolean(account.payouts_enabled),
    detailsSubmitted: Boolean(account.details_submitted),
    requirementsDue: account.requirements?.currently_due?.length || 0,
    requirementsPastDue: account.requirements?.past_due?.length || 0,
    disabledReason: account.requirements?.disabled_reason || null,
    lastSyncedAt: new Date(),
  };
}

export const STATUS_COPY: Record<MerchantStatus, string> = {
  not_started: "Not applied",
  verification: "Application in progress",
  review: "Under review",
  restricted: "Action needed",
  active: "Approved: accepting payments",
  rejected: "Not approved",
  paused: "Paused by Party Rental CRM",
};
