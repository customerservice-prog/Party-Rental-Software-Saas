import { NextResponse } from "next/server";
import { requireCurrentOrganization } from "@/lib/tenant";
import { requireOwnerSession, authzErrorResponse } from "@/lib/authz";
import { prisma } from "@/lib/prisma";
import { logActivity } from "@/lib/audit";
import { customerDirectorySearch, customerCsvCell as escapeCsv } from "@/lib/customerDirectory";
import { reportingDayRange, reportingDateKey } from "@/lib/reportingDates";

type CustomerExportRow = { firstName: string; lastName: string; email: string; phone: string | null; address: string | null; city: string | null; state: string | null; zip: string | null; leadSource: string; createdAt: Date; _count: { orders: number } };

export async function GET(request: Request) {
  try {
    const organization = await requireCurrentOrganization();
    const session = await requireOwnerSession(organization.id);

    const { searchParams } = new URL(request.url);
    const fromParam = searchParams.get("from");
    const toParam = searchParams.get("to");
    const dateFilter = reportingDayRange(fromParam, toParam, organization.timezone || "America/New_York");
    const dateWhere = (dateFilter.gte || dateFilter.lt) ? { createdAt: dateFilter } : {};

    const q=(searchParams.get("q")||"").trim().slice(0,200);
    const searchWhere=customerDirectorySearch(q,organization.id);
    const customers: CustomerExportRow[] = await prisma.customer.findMany({
      where: { organizationId: organization.id, ...dateWhere, ...searchWhere },
      orderBy: { createdAt: "desc" },
      include: { _count: { select: { orders: { where: { organizationId: organization.id } } } } },
    });

    const header = [
      "First Name",
      "Last Name",
      "Email",
      "Phone",
      "Address",
      "City",
      "State",
      "Zip",
      "Lead Source",
      "Orders",
      "Joined",
    ];

    const rows = customers.map((c) =>
      [
        escapeCsv(c.firstName),
        escapeCsv(c.lastName),
        escapeCsv(c.email),
        escapeCsv(c.phone),
        escapeCsv(c.address),
        escapeCsv(c.city),
        escapeCsv(c.state),
        escapeCsv(c.zip),
        escapeCsv(c.leadSource),
        String(c._count.orders),
        escapeCsv(reportingDateKey(c.createdAt, organization.timezone || "America/New_York")),
      ].join(",")
    );

    const csv = [header.join(","), ...rows].join("\n");

    await logActivity({
      organizationId: organization.id,
      performedBy: session.id,
      action: "Exported customers CSV",
      details: `${customers.length} customers`,
    });

    return new NextResponse(csv, {
      status: 200,
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": 'attachment; filename="customers.csv"',
      },
    });
  } catch (err) {
    return authzErrorResponse(err);
  }
}
