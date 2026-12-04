import { storefrontHref } from "@/lib/storefrontPaths";
import { getStorefrontBasePath } from "@/lib/storefrontScope";
import Link from "next/link";
import { requireCurrentOrganization } from "@/lib/tenant";
import { prisma } from "@/lib/prisma";
import ClearCartOnSuccess from "./ClearCartOnSuccess";

export default async function CheckoutSuccessPage({searchParams: searchParamsPromise}:{searchParams:Promise<{orderId?:string}>}){
  const searchParams = await searchParamsPromise;

  const organization=await requireCurrentOrganization();
  const basePath = await getStorefrontBasePath(organization.slug);
  const order=searchParams.orderId?await prisma.order.findFirst({where:{id:searchParams.orderId,organizationId:organization.id},include:{customer:true,items:{include:{item:true}}}}):null;
  const balance=order?Math.max(0,order.totalAmount-order.amountPaid):0;
  const purchasedItemIds=order?Array.from(new Set(order.items.map(line=>line.itemId))):[];
  return <div className="min-h-screen bg-slate-50 px-5 py-12"><ClearCartOnSuccess organizationId={organization.id} itemIds={purchasedItemIds}/><div className="mx-auto max-w-2xl overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-xl"><div className="bg-emerald-50 px-6 py-8 text-center sm:px-10"><div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-emerald-600 text-2xl font-black text-white">✓</div><h1 className="mt-4 text-3xl font-black tracking-tight text-slate-950">Reservation received</h1><p className="mt-2 text-sm text-slate-600">Thank you{order?.customer?`, ${order.customer.firstName}`:""}. Your order is in the system and your rental company can now manage it from their operations dashboard.</p></div>{order&&<div className="p-6 sm:p-8"><div className="grid gap-3 sm:grid-cols-3"><div className="rounded-xl bg-slate-50 p-4"><div className="text-[10px] font-black uppercase tracking-wide text-slate-400">Order</div><div className="mt-1 font-black">#{order.orderNumber}</div></div><div className="rounded-xl bg-slate-50 p-4"><div className="text-[10px] font-black uppercase tracking-wide text-slate-400">Event</div><div className="mt-1 font-black">{order.eventDate.toLocaleDateString()}</div></div><div className="rounded-xl bg-slate-50 p-4"><div className="text-[10px] font-black uppercase tracking-wide text-slate-400">Balance</div><div className="mt-1 font-black">${balance.toFixed(2)}</div></div></div><div className="mt-6"><h2 className="text-sm font-black">Reserved rentals</h2><div className="mt-2 divide-y divide-slate-100 rounded-xl border border-slate-200">{order.items.map(line=><div key={line.id} className="flex justify-between px-4 py-3 text-sm"><span>{line.item.name}</span><b>× {line.quantity}</b></div>)}</div></div><div className="mt-6 flex flex-col gap-2 sm:flex-row"><Link href={storefrontHref(basePath,"/")} className="flex-1 rounded-xl bg-slate-950 px-4 py-3 text-center text-sm font-black text-white">Return home</Link><Link href={storefrontHref(basePath,"/order-status")} className="flex-1 rounded-xl border border-slate-200 px-4 py-3 text-center text-sm font-black text-slate-700">Track order</Link></div></div>}</div></div>;
}
