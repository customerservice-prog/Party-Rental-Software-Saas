import type { SupportHint } from "./tenantSupportHints";

export type TenantMilestone = readonly [string, boolean];
export type HelperLink = { label: string; href: string };
export type HelperStep = { title: string; detail: string; recorded: boolean; optional: boolean; link: HelperLink };

const descriptions: Record<string, { detail: string; optional: boolean; target: string }> = {
  Inventory: { detail: "Review the rental company's real products and quantities before taking orders.", optional: false, target: "#support-onboarding" },
  Storefront: { detail: "Review the saved website draft. Only publish once the tenant approves it.", optional: false, target: "#support-onboarding" },
  "First order": { detail: "Review the tenant's booking workflow. An existing order record does not prove payment or fulfillment.", optional: false, target: "#support-onboarding" },
  Stripe: { detail: "Optional: review payment configuration. A connected account is not proof of successful live payments.", optional: true, target: "#support-onboarding" },
  Email: { detail: "Optional: review the tenant's authorized email configuration before sending anything.", optional: true, target: "#support-onboarding" },
  SMS: { detail: "Optional: review the tenant's authorized SMS configuration and consent before sending anything.", optional: true, target: "#support-onboarding" },
  "Custom domain": { detail: "Optional: review the saved domain. Do not change DNS without authorization.", optional: true, target: "account" },
};

export function buildTenantHelper(id: string, milestones: readonly TenantMilestone[], hints: readonly SupportHint[], expired: boolean) {
  const account = "/admin/organizations/" + encodeURIComponent(id);
  const diagnostics = account + "/diagnostics";
  function target(hint: SupportHint) {
    return hint.target === "account" ? account : "#support-" + hint.target;
  }
  const steps: HelperStep[] = milestones.map(([title, recorded]) => {
    const entry = descriptions[title] ?? { detail: "Review the saved setup record.", optional: true, target: "#support-onboarding" };
    return { title, detail: entry.detail, recorded, optional: entry.optional, link: { label: "Review", href: entry.target === "account" ? account : entry.target } };
  });
  const issues = hints.map(hint => ({ id: hint.id, title: hint.title, detail: hint.detail, link: { label: hint.action, href: target(hint) } }));
  const completed = steps.filter(step => step.recorded).length;
  const total = steps.length;
  const coreRemaining = steps.filter(step => !step.optional && !step.recorded);
  const accessIssue = issues.find(issue => issue.id === "suspended" || issue.id === "owner-access");
  const recordedIssue = issues.find(issue => issue.id === "messages" || issue.id === "blocked-bookings");
  const next = accessIssue ?? (expired ? {
    title: "Reopen tenant support",
    detail: "Your previous support session ended. Request a new audited session through the existing access controls.",
    link: { label: "Review access", href: "#support-access" },
  } : undefined) ?? recordedIssue ?? (coreRemaining.length ? {
    title: coreRemaining[0].title,
    detail: coreRemaining[0].detail,
    link: coreRemaining[0].link,
  } : {
    title: "Review tenant diagnostics",
    detail: "Inspect the available diagnostics and confirm actual workflows. Optional setup may remain incomplete; this checklist is not a launch certification.",
    link: { label: "Open diagnostics", href: diagnostics },
  });
  return { steps, issues, completed, total, next, links: [
    { label: "Account & plan", href: account },
    { label: "Tenant diagnostics", href: diagnostics },
    { label: "Tenant users", href: "#support-users" },
    { label: "Support notes", href: "#support-notes" },
  ] };
}
