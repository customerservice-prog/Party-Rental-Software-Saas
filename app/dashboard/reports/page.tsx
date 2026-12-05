import Link from "next/link";
import {requireCurrentOrganization} from "@/lib/tenant";
import {prisma} from "@/lib/prisma";
import {requirePermission,readTenantPageAccess,allowsTenantPage} from "@/lib/authz";
import {dashboardDates} from "@/lib/dashboardDates";
import {reportingDayStart} from "@/lib/reportingDates";
import {tenantToolVisible} from "@/lib/tenantNavigation";
import ReportLibrary,{type TenantReportLink} from "./ReportLibrary";
import ReportSearch from "./ReportSearch";
import {ReportHistory,RecentReports} from "./RecentReports";

const money=(value:number)=>new Intl.NumberFormat("en-US",{style:"currency",currency:"USD"}).format(value);

export default async function ReportsPage(){
  const organization=await requireCurrentOrganization();
  const actor=await requirePermission(organization.id,"reports.view");
  const historyScope=[organization.id,actor.id,actor.effectiveUserId||actor.id].map(encodeURIComponent).join(":");

  const access=await readTenantPageAccess(organization.id);
  const canOrders=allowsTenantPage(access,"orders.view"),canCustomers=allowsTenantPage(access,"customers.view");
  const now=new Date(),dates=dashboardDates(now,organization.timezone);
  const monthKey=dates.monthStart.toISOString().slice(0,10);
  const startOfMonth=reportingDayStart(monthKey,organization.timezone)||dates.monthStart,sevenDays=dates.weekEnd;
  const bookedStatuses=["active","confirmed","completed"];
  const [monthOrders,monthPayments,allOpen,newCustomers,upcoming7,inventoryCount,statusGroups,fulfillmentGroups]=await Promise.all([
    prisma.order.aggregate({where:{organizationId:organization.id,createdAt:{gte:startOfMonth,lte:now},status:{in:bookedStatuses}},_sum:{totalAmount:true},_count:{_all:true}}),
    prisma.payment.groupBy({by:["type"],where:{organizationId:organization.id,createdAt:{gte:startOfMonth,lte:now},type:{in:["payment","refund"]}},_sum:{amount:true}}),
    prisma.order.findMany({where:{organizationId:organization.id,status:{in:bookedStatuses},amountPaid:{lt:prisma.order.fields.totalAmount}},select:{id:true,totalAmount:true,amountPaid:true,orderNumber:true,eventDate:true,customer:{select:{firstName:true,lastName:true}}}}),
    prisma.customer.count({where:{organizationId:organization.id,createdAt:{gte:startOfMonth,lte:now}}}),
    prisma.order.count({where:{organizationId:organization.id,eventDate:{gte:dates.today,lt:sevenDays},status:{in:["active","confirmed"]}}}),
    prisma.item.count({where:{organizationId:organization.id}}),
    prisma.order.groupBy({by:["status"],where:{organizationId:organization.id},_count:{_all:true},orderBy:{status:"asc"}}),
    prisma.order.groupBy({by:["deliveryType"],where:{organizationId:organization.id,status:{in:bookedStatuses}},_count:{_all:true},orderBy:{deliveryType:"asc"}}),
  ]);

  const balances=allOpen.map(order=>({...order,balance:Math.max(0,order.totalAmount-order.amountPaid)})).filter(order=>order.balance>0.009).sort((a,b)=>b.balance-a.balance||a.orderNumber.localeCompare(b.orderNumber));
  const outstanding=balances.reduce((sum,order)=>sum+order.balance,0),outstandingCount=balances.length;
  const netReceived=monthPayments.reduce((sum,row)=>sum+(row.type==="refund"?-1:1)*(row._sum.amount||0),0);
  const from=monthKey,to=dates.today.toISOString().slice(0,10);

  const quick:TenantReportLink[]=[
    {title:"Outstanding Balances",description:"Open balances still owed on active orders.",category:"Sales & Revenue",href:"/dashboard/reports/overview?tab=payments#receivables",icon:"💰"},
    {title:"Sales Overview",description:"Booked sales, collection and monthly trend.",category:"Sales & Revenue",href:"/dashboard/reports/overview?tab=sales",icon:"📈"},
    {title:"Payments",description:"Recent payments, methods, tips and refunds.",category:"Payments & Accounting",href:"/dashboard/reports/overview?tab=payments",icon:"💳"},
    {title:"Orders",description:"Open the complete order directory.",category:"Orders & Bookings",href:"/dashboard/orders",icon:"📦"},
    {title:"Inventory Usage",description:"Inventory activity and item performance.",category:"Inventory",href:"/dashboard/reports/overview?tab=inventory",icon:"🧰"},
    {title:"Customers",description:"Customer directory and relationship history.",category:"Customers",href:"/dashboard/customers",icon:"👥"},
    {title:"Tax Report",description:"Tax totals for the selected reporting period.",category:"Payments & Accounting",href:"/dashboard/reports/overview?tab=tax",icon:"🧾"},
  ];

  const library:TenantReportLink[]=[
    ...quick,
    {title:"Month to Date",description:"This month’s sales and collections through today.",category:"Sales & Revenue",href:`/dashboard/reports/overview?tab=sales&from=${from}&to=${to}`},
    {title:"Cost of Goods",description:"Acquisition cost, invested inventory value and return.",category:"Inventory",href:"/dashboard/reports/overview?tab=cogs"},
    {title:"Inventory Catalog",description:"Current rental items, pricing, quantity and condition.",category:"Inventory",href:"/dashboard/inventory"},
    {title:"Packages",description:"Rental packages and their included inventory.",category:"Inventory",href:"/dashboard/inventory/packages"},
    {title:"Delivery vs Pickup",description:"Use the delivery calendar to compare fulfillment method.",category:"Orders & Bookings",href:"/dashboard/deliveries"},
    {title:"Delivery Schedule",description:"Calendar-first delivery and pickup schedule.",category:"Orders & Bookings",href:"/dashboard/deliveries"},
    {title:"Packing List",description:"Printable warehouse packing list for fulfillment.",category:"Orders & Bookings",href:"/dashboard/deliveries/packing-list"},
    {title:"Driver Dispatch",description:"Assigned driver runs, stops and unassigned work.",category:"Orders & Bookings",href:"/dashboard/dispatch"},
    {title:"Returns & Damage",description:"Return reconciliation, damage and exceptions.",category:"Inventory",href:"/dashboard/returns"},
    {title:"Warehouse Status",description:"Warehouse scanning and fulfillment status.",category:"Inventory",href:"/dashboard/warehouse"},
    {title:"Do Not Rent",description:"Active customer/address restrictions and blocked attempts.",category:"Customers",href:"/dashboard/do-not-rent"},
    {title:"Customer Activity",description:"Review customers and order relationship history.",category:"Customers",href:"/dashboard/customers"},
    {title:"Credits & Rainchecks",description:"Issued, active, redeemed and expired customer rain-check value.",category:"Payments & Accounting",href:"/dashboard/rainchecks"},
    {title:"Business Analytics",description:"Revenue, customer, inventory and trend analytics.",category:"Sales & Revenue",href:"/dashboard/analytics"},
    {title:"Marketing Performance",description:"Marketing activity and customer outreach workspace.",category:"Marketing",href:"/dashboard/marketing"},
    {title:"Activity Log",description:"Administrative changes recorded for this rental business.",category:"System",href:"/dashboard/activity"},
  ];

  const allowed=(report:TenantReportLink)=>access&&tenantToolVisible(report.href,access);
  const visibleQuick=quick.filter(allowed),visibleLibrary=library.filter(allowed);
  return <ReportHistory key={historyScope} scope={historyScope} reports={visibleLibrary}><div className="friendly-admin-page is-wide">
    <div className="friendly-admin-head reports-parity-head"><div><h1>Reports</h1><p>Find, run and export detailed business reports.</p></div><div className="friendly-admin-actions"><Link href="/dashboard/reports/overview" className="friendly-admin-primary">Detailed Report Dashboard</Link></div></div>

    <ReportSearch reports={visibleLibrary}/>

    <section className="mb-8 grid grid-cols-2 gap-3 md:grid-cols-5">
      <div className="friendly-admin-kpi"><small>Booked sales this month</small><strong>{money(monthOrders._sum.totalAmount||0)}</strong></div>
      <div className="friendly-admin-kpi"><small>Payments less refunds this month</small><strong>{money(netReceived)}</strong></div>
      <div className="friendly-admin-kpi"><small>Outstanding balances</small><strong>{money(outstanding)}</strong><span className="mt-1 block text-[9px] text-slate-400">{outstandingCount} orders</span></div>
      <div className="friendly-admin-kpi"><small>Upcoming 7 days</small><strong>{upcoming7}</strong></div>
      <div className="friendly-admin-kpi"><small>New customers this month</small><strong>{newCustomers}</strong><span className="mt-1 block text-[9px] text-slate-400">{inventoryCount} inventory items</span></div>
    </section>

    <section className="mb-7">
      <h2 className="mb-3 text-base font-bold text-slate-900">Quick Reports</h2>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {visibleQuick.map(report=><Link key={report.title} href={report.href} data-report-title={report.title} className="friendly-admin-card !mb-0 flex min-h-[110px] flex-col justify-between !p-4 hover:border-green-700">
          <div className="flex items-center justify-between"><span className="text-xl">{report.icon}</span><span className="text-slate-300">→</span></div>
          <div><div className="text-sm font-semibold text-slate-900">{report.title}</div><div className="mt-1 line-clamp-1 text-xs text-slate-500">{report.description}</div></div>
        </Link>)}
      </div>
    </section>

    <div className="mb-8 grid min-w-0 gap-4 lg:grid-cols-2">
      <section className="friendly-admin-card !mb-0"><h2 className="mb-3 text-sm font-bold">Order Summary</h2><div className="grid grid-cols-2 gap-x-4 gap-y-2 text-sm">{statusGroups.map(row=><div key={row.status} className="flex min-w-0 items-center justify-between gap-2"><span className="capitalize text-slate-500 break-words">{row.status.replaceAll("_"," ")}</span><b>{row._count._all}</b></div>)}</div>{!statusGroups.length&&<p className="text-sm text-slate-500">No orders yet.</p>}<div className="mt-3 flex flex-wrap gap-4 border-t pt-3 text-xs text-slate-500">{fulfillmentGroups.map(row=><span key={row.deliveryType} className="capitalize">{row.deliveryType==="pickup"?"Customer pickup":row.deliveryType}: <b>{row._count._all}</b></span>)}</div>{canOrders&&<Link href="/dashboard/orders" className="mt-3 inline-block text-xs font-bold text-green-800 hover:underline">View all orders →</Link>}</section>
      <section className="friendly-admin-card !mb-0"><div className="mb-3 flex flex-wrap items-center justify-between gap-2"><h2 className="text-sm font-bold">Outstanding Balances</h2><span className="text-xs text-slate-500">{outstandingCount} orders · {money(outstanding)}</span></div>{canOrders?<div className="divide-y">{balances.slice(0,5).map(order=><div key={order.id} className="flex items-center justify-between gap-3 py-2"><div className="min-w-0 break-words"><Link href={"/dashboard/orders/"+order.id} className="text-sm font-semibold text-[#1a6fd4] hover:underline">#{order.orderNumber}{canCustomers?" · "+order.customer.firstName+" "+order.customer.lastName:""}</Link><div className="text-xs text-slate-500">{order.eventDate.toLocaleDateString("en-US",{timeZone:"UTC"})}</div></div><b className="shrink-0 text-sm text-amber-700">{money(order.balance)}</b></div>)}{!balances.length&&<p className="py-3 text-sm text-slate-500">No outstanding booked balances.</p>}</div>:<p className="py-3 text-sm text-slate-500">Individual orders require order-view permission.</p>}{canOrders&&<Link href="/dashboard/reports/overview?tab=payments#receivables" className="mt-3 inline-block text-xs font-bold text-green-800 hover:underline">View all {outstandingCount} balances →</Link>}</section>
    </div>
    <RecentReports/>
    <section>
      <h2 className="mb-3 text-base font-bold text-slate-900">Report Library</h2>
      <ReportLibrary reports={visibleLibrary} showSearch={false}/>
    </section>
  </div></ReportHistory>;
}
