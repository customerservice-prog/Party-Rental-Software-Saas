import { requirePlatformAdmin, getPlatformAdminAccess } from "@/lib/admin";
import TenantAccountNav from "@/app/admin/_components/TenantAccountNav";
import DiagnosticsWorkspace from "./DiagnosticsWorkspace";

export default async function TenantDiagnosticsPage({ params: paramsPromise }: { params: Promise<{ id: string }> }) {
  const session = await requirePlatformAdmin("support"), role = await getPlatformAdminAccess((session.user as { id: string }).id);
  const params = await paramsPromise;
  if (!role) return null;
  return <div className="space-y-5"><TenantAccountNav id={params.id} role={role} active="diagnostics" /><DiagnosticsWorkspace organizationId={params.id} /></div>;
}
