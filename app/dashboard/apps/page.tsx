import { redirect } from "next/navigation";
import { TENANT_RENTSKETCH_RELEASED } from "@/lib/rentsketchRelease";
import { getCurrentOrganization } from "@/lib/tenant";
import { requireOwnerSession, AuthzError } from "@/lib/authz";
import RentSketchMarketplace from "./RentSketchMarketplace";

export const dynamic = "force-dynamic";

export default async function AppsPage() {
  if (!TENANT_RENTSKETCH_RELEASED) redirect("/dashboard");
  const org = await getCurrentOrganization();
  if (!org) redirect("/login");
  if (org.slug === "_platform_internal" || org.status === "suspended") redirect("/dashboard");
  try { await requireOwnerSession(org.id); }
  catch (error) { if (error instanceof AuthzError) redirect("/dashboard"); throw error; }
  return <RentSketchMarketplace />;
}
