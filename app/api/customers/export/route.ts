import { NextResponse } from "next/server";
import { requireCurrentOrganization } from "@/lib/tenant";
import { requireOwnerSession, authzErrorResponse } from "@/lib/authz";
import { prisma } from "@/lib/prisma";
import { logActivity } from "@/lib/audit";

type CustomerExportRow = { firstName: string; lastName: string; email: string; phone: string | null; address: string | null; city: string | null; state: string | null; zip: string | null; leadSource: string; createdAt: Date; _count: { orders: number } };

function escapeCsv(value: string | null | undefined): string {
  const raw = value == null ? "" : String(value);
  // Prevent spreadsheet formulas in imported customer-controlled text.
  const str = /^[\s]*[=+@-]/.test(raw)||/^[\t\r\n]/.test(raw) ? "'"+raw : raw;
  if (/[",\n]/.test(str)) {
    return '"' + str.replace(/"/g, '""') + '"';
  }
  return str;
}

export async function GET(request: Request) {
  try {
    const organization = await requireCurrentOrganization();
    const session = await requireOwnerSession(organization.id);

    const { searchParams } = new URL(request.url);
    const fromParam = searchParams.get("from");
    const toParam = searchParams.get("to");
    const dateFilter: { gte?: Date; lte?: Date } = {};
    if (fromParam) {
      const fromDate = new Date(fromParam);
      if (!isNaN(fromDate.getTime())) dateFilter.gte = fromDate;
    }
    if (toParam) {
      const toDate = new Date(toParam);
      if (!isNaN(toDate.getTime())) {
        toDate.setUTCHours(23, 59, 59, 999);
        dateFilter.lte = toDate;
      }
    }
    const dateWhere = (dateFilter.gte || dateFilter.lte) ? { createdAt: dateFilter } : {};

    const q=(searchParams.get("q")||"").trim().slice(0,200);
    const searchWhere=q?{AND:q.split(/\s+/).slice(0,8).map(word=>({OR:[{firstName:{contains:word,mode:"insensitive" as const}},{lastName:{contains:word,mode:"insensitive" as const}},{email:{contains:word,mode:"insensitive" as const}},{phone:{contains:word,mode:"insensitive" as const}}]}))}:{};
    const customers: CustomerExportRow[] = await prisma.customer.findMany({
      where: { organizationId: organization.id, ...dateWhere, ...searchWhere },
      orderBy: { createdAt: "desc" },
      include: { _count: { select: { orders: true } } },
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
        escapeCsv(new Date(c.createdAt).toISOString().slice(0, 10)),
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
