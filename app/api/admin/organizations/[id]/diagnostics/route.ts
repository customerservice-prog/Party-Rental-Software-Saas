import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requirePlatformAdmin } from "@/lib/admin";
import { diagnosticSummary, runTenantDiagnostics } from "@/lib/tenantDiagnostics";

// Read-only troubleshooting for one tenant. Checks real records; secrets are
// checked for presence only and never returned.
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await requirePlatformAdmin("support");
  const { id } = await params;
  const report = await runTenantDiagnostics(id);
  if (!report.tenant) return NextResponse.json({ error: "Tenant not found." }, { status: 404 });
  const summary = diagnosticSummary(report.results);
  await prisma.auditLog.create({ data: { organizationId: id, performedBy: (session.user as { id: string }).id, action: "platform.tenant.diagnostics_run", details: JSON.stringify(summary) } });
  return NextResponse.json({ ...report, summary }, { headers: { "Cache-Control": "private, no-store" } });
}
