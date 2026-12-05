import { tenantSlugProblem } from "./tenantSlug";

// A deliberately locked, non-billing integration. Only the service-to-service
// API is used; provider IDs, embed keys and provider errors never leave this module.
export type WorkspaceState = "not_configured" | "missing" | "provisioned" | "active" | "canceled" | "unavailable";
export const RENTSKETCH_SETUP_FLAG = "rentsketch_locked_setup";
export const RENTSKETCH_DEMO = "https://rentsketch.com/demo/";
type Organization = { id: string; slug: string; name: string; contactEmail?: string | null };
type Env = Record<string, string | undefined>;
type Config = { origin: string; key: string };

function configuration(env: Env): Config | null {
  try {
    const u = new URL(env.RENTSKETCH_API_URL || "");
    const key = env.RENTSKETCH_PROVISION_KEY || "";
    if (!["https://rentsketch.com", "https://www.rentsketch.com"].includes(u.origin)
      || u.username || u.password || u.pathname !== "/" || u.search || u.hash
      || key.length < 32 || key.length > 512 || /\s/.test(key)) return null;
    return { origin: u.origin, key };
  } catch { return null; }
}

export function tenantPlannerOrigin(slug: string, env: Env = process.env): string | null {
  // Do not grant access to unverified custom domains, preview hosts, or the
  // shared platform origin. The first phase supports issued tenant subdomains.
  if (env.NEXT_PUBLIC_ROOT_DOMAIN !== "partyrentalcrm.com"
    || tenantSlugProblem(slug)) return null;
  return "https://" + slug + ".partyrentalcrm.com";
}

function validOrgId(id: string) { return typeof id === "string" && id.length > 0 && id.length <= 200 && id.trim() === id; }

export function workspaceSetupReady(org: Organization, env: Env = process.env): boolean {
  const email = org.contactEmail?.trim() || "";
  return Boolean(configuration(env) && validOrgId(org.id) && tenantPlannerOrigin(org.slug, env)
    && org.name.trim().length > 0 && email.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email));
}

function validatedState(body: unknown, organizationId: string): WorkspaceState {
  if (!body || typeof body !== "object") return "unavailable";
  const { ok, tenant } = body as { ok?: unknown; tenant?: Record<string, unknown> };
  if (ok !== true || !tenant || tenant.externalCrmOrgId !== organizationId
    || tenant.billingSource !== "party_rental_crm" || tenant.subscriptionPlan !== "pro") return "unavailable";
  const state = tenant.subscriptionStatus;
  return state === "provisioned" || state === "active" || state === "canceled" ? state : "unavailable";
}

export async function workspaceStatus(organizationId: string, env: Env = process.env, request: typeof fetch = fetch): Promise<WorkspaceState> {
  const config = configuration(env);
  if (!config) return "not_configured";
  if (!validOrgId(organizationId)) return "unavailable";
  try {
    const response = await request(config.origin + "/api/internal/crm/status/" + encodeURIComponent(organizationId), {
      method: "GET", headers: { "x-party-rental-crm-key": config.key },
      redirect: "error", cache: "no-store", signal: AbortSignal.timeout(8000),
    });
    if (response.status === 404) {
      const missing = await response.json().catch(() => null);
      return missing?.error === "RentSketch tenant not found." ? "missing" : "unavailable";
    }
    if (!response.ok) return "unavailable";
    return validatedState(await response.json(), organizationId);
  } catch { return "unavailable"; }
}

export async function requestLockedWorkspace(org: Organization, env: Env = process.env, request: typeof fetch = fetch): Promise<WorkspaceState> {
  const config = configuration(env);
  const website = tenantPlannerOrigin(org.slug, env);
  if (!config || !website || !workspaceSetupReady(org, env)) return "not_configured";
  // Never reprovision, reactivate, or modify an existing workspace. Provider
  // provisioning is itself idempotent by external CRM organization ID.
  const previous = await workspaceStatus(org.id, env, request);
  if (previous !== "missing") return previous;
  try {
    const response = await request(config.origin + "/api/internal/crm/provision", {
      method: "POST", headers: { "Content-Type": "application/json", "x-party-rental-crm-key": config.key },
      redirect: "error", cache: "no-store", signal: AbortSignal.timeout(8000),
      body: JSON.stringify({ organizationId: org.id, tenantSlug: org.slug, businessName: org.name.trim().slice(0, 120),
        contactEmail: org.contactEmail!.trim(), website, allowedOrigins: [website], plan: "pro" }),
    });
    if (!response.ok) return "unavailable";
    return validatedState(await response.json(), org.id);
  } catch { return "unavailable"; }
}
