import { ORDER_STATUSES, orderSearchWhere, orderStatusWhere } from "@/lib/orderFilters";
import { NextResponse } from "next/server";
import { requireCurrentOrganization } from "@/lib/tenant";
import { requirePermission, authzErrorResponse } from "@/lib/authz";
import { prisma } from "@/lib/prisma";
import { logActivity } from "@/lib/audit";

function escapeCsv(value: string | null | undefined): string {
  const raw = value == null ? "" : String(value);
  // Prevent spreadsheet formulas in imported customer-controlled text.
  const str = /^[\s]*[=+@-]/.test(raw)||/^[\t\r\n]/.test(raw) ? "'"+raw : raw;
  if (/[",\n]/.test(str)) {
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
    const session = await requirePermission(organization.id,"orders.export");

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

    const statusParam = searchParams.get("status") || "";
    const validStatuses: readonly string[] = ORDER_STATUSES;
    const unpaid = searchParams.get("balance") === "unpaid";
    const statusWhere = validStatuses.includes(statusParam) ? orderStatusWhere(statusParam) : unpaid ? {status:{in:["active","confirmed","completed"]}} : {};

    const orders = await prisma.order.findMany({
      where: { organizationId: organization.id, ...dateWhere, ...statusWhere, ...orderSearchWhere((searchParams.get("q") || "").slice(0,200)), ...(unpaid ? {amountPaid:{lt:prisma.order.fields.totalAmount}} : {}) },
      orderBy: { createdAt: "desc" },
      include: { customer: true },
    });

    const header = [
      "Order Number",
      "Customer",
      "Email",
      "Status",
      "Source",
      "Event Date",
      "Delivery Type",
      "Subtotal",
      "Tax",
      "Delivery Fee",
      "Total",
      "Amount Paid",
      "Balance Due",
      "Created",
    ];

    const rows = orders.map((o) =>
      [
        escapeCsv(o.orderNumber),
        escapeCsv(
          o.customer ? `${o.customer.firstName} ${o.customer.lastName}` : ""
        ),
        escapeCsv(o.customer ? o.customer.email : ""),
        escapeCsv(o.status),
        escapeCsv(o.source),
        escapeCsv(new Date(o.eventDate).toISOString().slice(0, 10)),
        escapeCsv(o.deliveryType),
        money(o.subtotal),
        money(o.taxAmount),
        money(o.deliveryFee),
        money(o.totalAmount),
        money(o.amountPaid),
        money((o.totalAmount ?? 0) - (o.amountPaid ?? 0)),
        escapeCsv(new Date(o.createdAt).toISOString().slice(0, 10)),
      ].join(",")
    );

    const csv = [header.join(","), ...rows].join("\n");

    await logActivity({
      organizationId: organization.id,
      performedBy: session.id,
      action: "Exported orders CSV",
      details: `${orders.length} orders`,
    });

    return new NextResponse(csv, {
      status: 200,
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": 'attachment; filename="orders.csv"',
      },
    });
  } catch (err) {
    return authzErrorResponse(err);
  }
}
