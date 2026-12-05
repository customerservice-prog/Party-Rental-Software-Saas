import {readTenantPageAccess,allowsTenantPage} from "@/lib/authz";
import TenantPageDenied from "../../../components/TenantPageDenied";
import Link from "next/link";
import {notFound} from "next/navigation";
import {requireCurrentOrganization} from "@/lib/tenant";
import {prisma} from "@/lib/prisma";
import CustomerRelationships from "./CustomerRelationships";
export default async function CustomerRelationshipsPage({params: paramsPromise}:{params:Promise<{id:string}>}){
  const params = await paramsPromise;
const org=await requireCurrentOrganization();if(!allowsTenantPage(await readTenantPageAccess(org.id),"customers.view"))return <TenantPageDenied/>;const customer=await prisma.customer.findFirst({where:{id:params.id,organizationId:org.id},include:{orders:{orderBy:{createdAt:"desc"},take:50}}});if(!customer)notFound();return <div className="friendly-admin-page"><div><Link href={`/dashboard/customers/${customer.id}`} className="text-xs font-semibold text-[#1a6fd4]">← {customer.firstName} {customer.lastName}</Link><div className="mt-2 text-xs font-semibold text-[#1a6fd4]">Customer CRM</div><h1 className="mt-1 text-2xl font-bold text-dark">Contacts, credits & rain checks</h1><p className="mt-1 text-sm text-slate-500">Secondary contacts, alternate phone/email/address records and customer credit history.</p></div><CustomerRelationships customerId={customer.id} orders={customer.orders.map(o=>({id:o.id,orderNumber:o.orderNumber,eventDate:o.eventDate.toISOString(),totalAmount:o.totalAmount}))}/></div>}
