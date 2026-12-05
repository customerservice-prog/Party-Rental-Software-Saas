import { NextResponse } from "next/server";
import { TENANT_RENTSKETCH_RELEASED } from "@/lib/rentsketchRelease";
import { getCurrentOrganization } from "@/lib/tenant";
import { requireOwnerSession, authzErrorResponse } from "@/lib/authz";
import { platformFeatureEnabled } from "@/lib/platformControl";
import { tenantMutationOriginAllowed } from "@/lib/tenantMutationOrigin";
import { prisma } from "@/lib/prisma";
import { RENTSKETCH_SETUP_FLAG, workspaceStatus, workspaceSetupReady, requestLockedWorkspace } from "@/lib/rentsketchSetup";

const headers = { "Cache-Control": "private, no-store" };
const reply = (body: object, status = 200) => NextResponse.json(body, { status, headers });

async function owner(request: Request, write: boolean) {
  const org = await getCurrentOrganization();
  if (!org || org.slug === "_platform_internal" || org.status === "suspended") return { response: reply({ error: "Sign in to your rental business." }, 401) } as const;
  let actor;
  try { actor = await requireOwnerSession(org.id); }
  catch (err) { const response = authzErrorResponse(err); response.headers.set("Cache-Control", headers["Cache-Control"]); return { response } as const; }
  const supportView = Boolean(actor.effectiveUserId);
  if (write && (supportView || !tenantMutationOriginAllowed(request, org))) return { response: reply({ error: "Only the business owner may request a workspace from an allowed origin." }, 403) } as const;
  return { org, actor, supportView } as const;
}

async function enabled(org: { id: string; planTier: string }) {
  // Missing flag or control-plane lookup failure must not grant access.
  return platformFeatureEnabled(RENTSKETCH_SETUP_FLAG, org.id, org.planTier, false).catch(() => false);
}

export async function GET(request: Request) {
  if (!TENANT_RENTSKETCH_RELEASED) return reply({ error: "Not found." }, 404);
  const a = await owner(request, false);
  if ("response" in a) return a.response;
  if (!(await enabled(a.org))) return reply({ state: "not_enabled", canCreate: false, supportView: a.supportView });
  const state = await workspaceStatus(a.org.id);
  return reply({ state, canCreate: !a.supportView && state === "missing" && workspaceSetupReady(a.org), supportView: a.supportView });
}

export async function POST(request: Request) {
  if (!TENANT_RENTSKETCH_RELEASED) return reply({ error: "Not found." }, 404);
  const a = await owner(request, true);
  if ("response" in a) return a.response;
  const body: unknown = await request.json().catch(() => null);
  if (!body || typeof body !== "object" || Array.isArray(body)
    || Object.keys(body).length !== 1 || (body as { confirm?: unknown }).confirm !== "CREATE_LOCKED_WORKSPACE") {
    return reply({ error: "Confirm creation of a locked workspace only." }, 400);
  }
  if (!(await enabled(a.org))) return reply({ state: "not_enabled", canCreate: false, error: "Setup has not been enabled for this business." }, 403);
  if (!workspaceSetupReady(a.org)) return reply({ state: "not_configured", canCreate: false, error: "Connection settings, business email or issued website address are incomplete." }, 503);
  // Record the real actor before contacting the provider. No secrets, bank,
  // payment information or customer records are included in the audit.
  await prisma.auditLog.create({ data: { organizationId: a.org.id, performedBy: a.actor.id, action: "marketplace.rentsketch.setup_requested", details: JSON.stringify({ lockedOnly: true }) } });
  const state = await requestLockedWorkspace(a.org);
  await prisma.auditLog.create({ data: { organizationId: a.org.id, performedBy: a.actor.id, action: "marketplace.rentsketch.setup_result", details: JSON.stringify({ state, lockedOnly: true }) } });
  return reply({ state, canCreate: false, ...(state === "unavailable" ? { error: "RentSketch could not verify the workspace. Refresh status before retrying." } : {}) }, state === "unavailable" ? 502 : 200);
}
