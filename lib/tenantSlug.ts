// Tenant subdomains live under the platform's own domain, so names that look
// like platform services (admin, billing, login, support…) are reserved: a
// tenant must never be able to pose as Party Rental CRM itself.
export const TENANT_SLUG_MAX = 48;
export const RESERVED_TENANT_SLUGS = new Set([
  "www", "app", "api", "admin", "administrator", "root", "platform", "control", "console", "dashboard", "portal",
  "login", "signin", "sign-in", "logout", "signup", "sign-up", "register", "auth", "oauth", "sso", "account", "accounts", "password", "reset", "verify", "secure", "security",
  "billing", "pay", "payment", "payments", "invoice", "invoices", "checkout", "stripe", "subscribe", "subscription",
  "support", "help", "helpdesk", "contact", "status", "docs", "documentation", "blog", "news", "about", "legal", "terms", "privacy",
  "mail", "email", "smtp", "imap", "pop", "mx", "webmail", "ftp", "ns", "ns1", "ns2", "dns", "cdn", "static", "assets", "media", "images", "files", "uploads",
  "dev", "test", "testing", "staging", "stage", "preview", "demo", "sandbox", "beta", "internal", "localhost",
  "partyrentalcrm", "party-rental-crm", "prcrm", "official", "team", "staff", "employee", "employees", "driver", "drivers",
]);

export function tenantSlugProblem(slug: string): string | null {
  if (slug.length < 3 || slug.length > TENANT_SLUG_MAX) return "Use 3 to " + TENANT_SLUG_MAX + " characters.";
  if (!/^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?$/.test(slug)) return "Use lowercase letters, numbers and single dashes, starting and ending with a letter or number.";
  if (slug.includes("--")) return "Do not use two dashes in a row.";
  if (RESERVED_TENANT_SLUGS.has(slug)) return "That address is reserved. Please choose another.";
  return null;
}
