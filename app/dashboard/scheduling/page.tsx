import {readTenantPageAccess,allowsTenantPage} from "@/lib/authz";
import TenantPageDenied from "../components/TenantPageDenied";
import Link from "next/link";
import { requireCurrentOrganization } from "@/lib/tenant";
import { prisma } from "@/lib/prisma";
import SchedulingCalendar from "./SchedulingCalendar";
import {dashboardDates} from "@/lib/dashboardDates";
import {reportingDayStart} from "@/lib/reportingDates";
import {tenantToolVisible} from "@/lib/tenantNavigation";

function serializeOrder(order: any,timezone:string) {
  return {
    id: order.id,
    orderNumber: order.orderNumber,
    status: order.status,
    deliveryType: order.deliveryType,
    eventDate: order.eventDate.toISOString(),
    eventEndDate: order.eventEndDate ? order.eventEndDate.toISOString() : null,
    createdAt: order.createdAt.toISOString(),
    createdDay: dashboardDates(order.createdAt,timezone).today.toISOString().slice(0,10),
    customerName: order.customer.firstName + " " + order.customer.lastName,
    customerId: order.customerId,
    customerEmail: order.customer.email || null,
    customerPhone: order.customer.phone || null,
    subtotal: order.subtotal,
    deliveryFee: order.deliveryFee,
    taxAmount: order.taxAmount,
    totalAmount: order.totalAmount,
    amountPaid: order.amountPaid,
    deliveryAddress: order.deliveryAddress || null,
    internalNotes: order.internalNotes || null,
    items: order.items.map((line: any) => ({ name: line.item.name, quantity: line.quantity, price: line.price })),
    contractSigned: Boolean(order.contract && order.contract.signedAt),
  };
}

export default async function SchedulingPage({
  searchParams: searchParamsPromise,
}: {
  searchParams: Promise<{ year?: string; month?: string; date?: string }>;
}) {
  const searchParams = await searchParamsPromise;

  const organization = await requireCurrentOrganization();
  const access=await readTenantPageAccess(organization.id);
  if(!access||!allowsTenantPage(access,"orders.view"))return <TenantPageDenied/>;
  const canBook=tenantToolVisible("/dashboard/orders/new",access);
  const dates=dashboardDates(new Date(),organization.timezone,searchParams);
  const {year,month,monthStart:start,monthEnd:end}=dates;
  const createdStart=reportingDayStart(start.toISOString().slice(0,10),organization.timezone)||start;
  const createdEnd=reportingDayStart(end.toISOString().slice(0,10),organization.timezone)||end;

  const [businessHours, closedDates, ordersByEventDate, ordersByCreatedAt] = await Promise.all([
    prisma.businessHours.findMany({
      where: { organizationId: organization.id },
    }),
    prisma.closedDate.findMany({
      where: { organizationId: organization.id, date: { gte: start, lt: end } },
    }),
    prisma.order.findMany({
      where: {
        organizationId: organization.id,
        eventDate: { lt: end },
        OR: [
          { eventEndDate: { gte: start } },
          { eventEndDate: null, eventDate: { gte: start } },
        ],
      },
      include: { customer: true, contract: true, items: { include: { item: true } } },
      orderBy: { eventDate: "asc" },
    }),
    prisma.order.findMany({
      where: { organizationId: organization.id, createdAt: { gte: createdStart, lt: createdEnd } },
      include: { customer: true, contract: true, items: { include: { item: true } } },
      orderBy: { createdAt: "asc" },
    }),
  ]);

  return (
    <div className="friendly-admin-page is-wide tenant-scheduling-page">
      <div className="friendly-admin-head">
        <div>
          <h1>Scheduling</h1>
        </div>
        <div className="friendly-admin-actions">
          {canBook&&<Link href="/dashboard/orders/new" className="friendly-admin-primary">+ BOOK</Link>}
        </div>
      </div>

      <SchedulingCalendar
        year={year}
        todayKey={dates.today.toISOString().slice(0,10)}
        canBook={canBook}
        initialSelectedDay={typeof searchParams.date==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(searchParams.date)?searchParams.date:null}
        month={month}
        businessHours={businessHours}
        closedDates={closedDates.map((d) => d.date.toISOString())}
        ordersByEventDate={ordersByEventDate.map(order=>serializeOrder(order,organization.timezone))}
        ordersByCreatedAt={ordersByCreatedAt.map(order=>serializeOrder(order,organization.timezone))}
      />
    </div>
  );
}
