import { redirect } from "next/navigation";
import { getTenantContextSession } from "@/lib/sessions";
import { getCurrentOrganization } from "@/lib/tenant";
import { resolveTenantViewer } from "@/lib/tenantViewer";
import PaymentsCenter from "./PaymentsCenter";

export const dynamic = "force-dynamic";

// Party Rental CRM Payments Center: the business owner's merchant account,
// fully inside Party Rental CRM (no Stripe dashboard or API keys).
export default async function PaymentsPage() {
  const session = await getTenantContextSession();
  if (!session) redirect("/login");
  const [organization, viewer] = await Promise.all([getCurrentOrganization(), resolveTenantViewer(session.user as never)]);
  if (!organization || !viewer || viewer.role !== "owner" || viewer.organizationId !== organization.id || viewer.forcePasswordReset || viewer.organization.status === "suspended") redirect("/dashboard");
  return <PaymentsCenter />;
}
