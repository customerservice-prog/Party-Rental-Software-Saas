import { NextResponse } from "next/server";
import { requireCurrentOrganization } from "@/lib/tenant";
import { requirePermission, authzErrorResponse } from "@/lib/authz";
import { prisma } from "@/lib/prisma";
import { logActivity } from "@/lib/audit";

function escapeCsv(value: string | null | undefined): string {
  const raw = value == null ? "" : String(value);
  // Lead sources may originate from customer imports. Keep them literal in spreadsheets.
  const str = /^\s*[=+@-]/.test(raw) || /^[\t\r\n]/.test(raw) ? "'" + raw : raw;
  if (/[",\r\n]/.test(str)) {
    return '"' + str.replace(/"/g, '""') + '"';
  }
  return str;
}

function money(n: number): string {
  return (n ?? 0).toFixed(2);
}

export async function GET(request: Request) {
  try {
    const organization = await requireCurrentOrganization();
    const session = await requirePermission(organization.id, "reports.view");

    const { searchParams } = new URL(request.url);
    const fromParam = searchParams.get("from") || "";
    const toParam = searchParams.get("to") || "";
    const dateFilter: { gte?: Date; lte?: Date } = {};
    const fromDate = fromParam ? new Date(fromParam) : null;
    if (fromDate && !isNaN(fromDate.getTime())) dateFilter.gte = fromDate;
    const toDate = toParam ? new Date(toParam) : null;
    if (toDate && !isNaN(toDate.getTime())) {
      toDate.setHours(23, 59, 59, 999);
      dateFilter.lte = toDate;
    }
    const dateWhere =
      dateFilter.gte !== undefined || dateFilter.lte !== undefined
        ? { createdAt: dateFilter }
        : {};

    const [orderStats, orderCount, statusGroups, leadSourceGroups] =
      await Promise.all([
        prisma.order.aggregate({
          where: { organizationId: organization.id, ...dateWhere },
          _sum: { totalAmount: true, amountPaid: true },
        }),
        prisma.order.count({
          where: { organizationId: organization.id, ...dateWhere },
        }),
        prisma.order.groupBy({
          by: ["status"],
          where: { organizationId: organization.id, ...dateWhere },
          _count: { _all: true },
        }),
        prisma.customer.groupBy({
          by: ["leadSource"],
          where: { organizationId: organization.id },
          _count: { _all: true },
        }),
      ]);

    const totalRevenue = orderStats._sum.totalAmount || 0;
    const totalCollected = orderStats._sum.amountPaid || 0;
    const outstanding = totalRevenue - totalCollected;

    const lines: string[] = [];
    lines.push("Metric,Value");
    lines.push("Total Orders," + orderCount);
    lines.push("Total Revenue," + money(totalRevenue));
    lines.push("Total Collected," + money(totalCollected));
    lines.push("Outstanding Balance," + money(outstanding));

    lines.push("");
    lines.push("Orders by Status,Count");
    for (const g of statusGroups) {
      lines.push(escapeCsv(g.status) + "," + g._count._all);
    }

    lines.push("");
    lines.push("Leads by Source,Count");
    for (const g of leadSourceGroups) {
      lines.push(escapeCsv(g.leadSource) + "," + g._count._all);
    }

    const csv = lines.join("\n");

    await logActivity({
      organizationId: organization.id,
      performedBy: session.id,
      action: "Exported reports CSV",
      details: `${orderCount} orders summarized`,
    });

    return new NextResponse(csv, {
      status: 200,
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": 'attachment; filename="reports-summary.csv"',
      },
    });
  } catch (err) {
    return authzErrorResponse(err);
  }
}
