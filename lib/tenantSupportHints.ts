// Read-only troubleshooting hints based on the current tenant's saved records.
// A missing integration or an unpublished draft is not itself a system outage.
type SupportAccount = {
  status: string;
  users: { role: string; isActive: boolean; forcePasswordReset: boolean }[];
  website: { publishedAt: string | null } | null;
  emailConfigured: boolean;
  smsConfigured: boolean;
  _count: { items: number };
};
type SupportHealth = { failedMessages: number; blockedAttempts: number };
export type SupportHint = { id: string; title: string; detail: string; action: string; target: "account" | "users" | "onboarding" | "notes" };
export function getSupportHints(account: SupportAccount, health: SupportHealth): SupportHint[] {
  const hints: SupportHint[] = [];
  if (account.status === "suspended") hints.push({
    id: "suspended", title: "Tenant account suspended",
    detail: "Review the account status and reason before considering reactivation. Do not bypass suspension.",
    action: "Review account", target: "account",
  });
  const owners = account.users.filter(user => user.role === "owner");
  if (!owners.some(user => user.isActive && !user.forcePasswordReset)) hints.push({
    id: "owner-access", title: "No owner available for support view",
    detail: owners.some(user => user.isActive && user.forcePasswordReset)
      ? "An active owner has a required password change. Ask them to complete their own sign-in or review the existing account recovery controls."
      : "No active owner can be viewed. Review the tenant's owner and employee accounts before changing access.",
    action: "Review tenant users", target: "users",
  });
  if (account._count.items === 0) hints.push({
    id: "inventory", title: "No rental inventory recorded",
    detail: "Verify the tenant's actual catalog with the business before adding products. Do not create guessed inventory.",
    action: "Review setup", target: "onboarding",
  });
  if (!account.website?.publishedAt) hints.push({
    id: "storefront", title: "No published website version recorded",
    detail: "This may be intentional. Review the tenant's draft and publication settings; the storefront visibility policy is separate.",
    action: "Review setup", target: "onboarding",
  });
  if (health.failedMessages > 0) hints.push({
    id: "messages", title: "Recorded message failures",
    detail: `${health.failedMessages} failed message record(s). Review the tenant's communication history and provider configuration before any retry; this count does not prove a current outage.`,
    action: "Review setup", target: "onboarding",
  });
  else if (!account.emailConfigured || !account.smsConfigured) hints.push({
    id: "communications", title: "Optional communications setup incomplete",
    detail: "One or more provider configurations are missing. Configure only channels the tenant authorizes; do not send a live test automatically.",
    action: "Review setup", target: "onboarding",
  });
  if (health.blockedAttempts > 0) hints.push({
    id: "blocked-bookings", title: "Recorded restricted booking attempts",
    detail: `${health.blockedAttempts} Do Not Rent match(es). Review the reason with the business; do not remove or bypass its rental restrictions to complete a booking.`,
    action: "Record support findings", target: "notes",
  });
  return hints;
}
