import { NextResponse } from "next/server";
import { requireCurrentOrganization } from "./tenant";
import { requireOwnerSession, authzErrorResponse } from "./authz";
import { tenantMutationOriginAllowed } from "./tenantMutationOrigin";

// Party Rental CRM Payments is the business owner's merchant account. Only the
// owner may apply, verify or manage it. Platform support can see status in
// Merchant Services but never acts as the merchant from a support view.
export async function merchantOwner(request: Request, options: { write?: boolean } = {}) {
  const organization = await requireCurrentOrganization();
  let session;
  try { session = await requireOwnerSession(organization.id); } catch (err) { return { response: authzErrorResponse(err) } as const; }
  const supportView = Boolean(session.effectiveUserId);
  if (options.write) {
    if (supportView) return { response: NextResponse.json({ error: "Only the business owner can do this in the Payments Center. Use Merchant Services in the platform console." }, { status: 403 }) } as const;
    if (!tenantMutationOriginAllowed(request, organization)) return { response: NextResponse.json({ error: "Invalid request origin." }, { status: 403 }) } as const;
  }
  return { organization, session, supportView } as const;
}

export const noStore = { "Cache-Control": "private, no-store" };
