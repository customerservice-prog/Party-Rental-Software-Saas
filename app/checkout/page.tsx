import { storefrontHref } from "@/lib/storefrontPaths";
import { getStorefrontBasePath } from "@/lib/storefrontScope";
import { Suspense } from "react";
import { redirect } from "next/navigation";
import { requireCurrentOrganization } from "@/lib/tenant";
import { storefrontHiddenFromPublic } from "@/lib/storefrontVisibility";
import StorefrontUnpublished from "@/app/StorefrontUnpublished";
import { prisma } from "@/lib/prisma";
import CheckoutClient from "./CheckoutClient";

export default async function CheckoutPage({searchParams: searchParamsPromise}:{searchParams:Promise<{resumeOrderId?:string}>}){
  const searchParams = await searchParamsPromise;

  const organization=await requireCurrentOrganization();
  if (await storefrontHiddenFromPublic(organization)) return <StorefrontUnpublished name={organization.name}/>;
  const basePath = await getStorefrontBasePath(organization.slug);
  if(searchParams.resumeOrderId){
    const pending=await prisma.order.findFirst({where:{id:searchParams.resumeOrderId,organizationId:organization.id,status:"pending"},include:{items:{select:{itemId:true}}}});
    if(pending){
      if(pending.items.length>1) redirect(storefrontHref(basePath,"/cart"));
      if(pending.items[0]?.itemId) redirect(storefrontHref(basePath,`/checkout?itemId=${encodeURIComponent(pending.items[0].itemId)}`));
    }
    redirect(storefrontHref(basePath,"/book"));
  }
  return <Suspense fallback={<main className="mx-auto max-w-xl px-5 py-20 text-center text-slate-500">Loading your reservation…</main>}><CheckoutClient basePath={basePath} organizationId={organization.id}/></Suspense>;
}
