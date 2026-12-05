import { NextResponse } from "next/server";
import { prisma } from "./prisma";
import { requireCurrentOrganization } from "./tenant";
import { requireStaffSession, authzErrorResponse } from "./authz";
import { tenantMutationOriginAllowed } from "./tenantMutationOrigin";

export type SupportViewer = { organizationId: string; userId: string; role: string; name: string; supportView: boolean };

// Resolves the signed-in tenant user for Help & Support. Tenant scope comes
// only from the authenticated session / sanitized host routing.
export async function supportViewer(request: Request, opts: { write?: boolean } = {}): Promise<{ viewer: SupportViewer } | { response: Response }> {
  const organization = await requireCurrentOrganization().catch(() => null);
  if (!organization) return { response: NextResponse.json({ error: "Sign in to your business account." }, { status: 401 }) };
  let user;
  try { user = await requireStaffSession(organization.id); } catch (err) { return { response: authzErrorResponse(err) }; }
  const effective = (user as { effectiveUserId?: string }).effectiveUserId;
  const supportView = Boolean(effective);
  if (opts.write) {
    if (supportView) return { response: NextResponse.json({ error: "Support requests cannot be sent from a platform support view. Reply from the Support Center instead." }, { status: 403 }) };
    if (!tenantMutationOriginAllowed(request, organization)) return { response: NextResponse.json({ error: "Invalid request origin." }, { status: 403 }) };
  }
  const userId = effective || user.id;
  const record = await prisma.user.findFirst({ where: { id: userId, organizationId: organization.id }, select: { name: true } });
  return { viewer: { organizationId: organization.id, userId, role: user.role, name: record?.name || "Team member", supportView } };
}

export function ticketVisibilityWhere(viewer: SupportViewer) {
  return viewer.role === "owner" ? { organizationId: viewer.organizationId } : { organizationId: viewer.organizationId, createdByUserId: viewer.userId };
}
