import Link from "next/link";
import {notFound} from "next/navigation";
import {requirePlatformAdmin,getPlatformAdminAccess} from "@/lib/admin";
import {prisma} from "@/lib/prisma";
import {tenantFlagState} from "@/lib/tenantFlagTarget";
import TenantAccountNav from "@/app/admin/_components/TenantAccountNav";
import TenantFeatureControls from "./TenantFeatureControls";
export const dynamic="force-dynamic";
export default async function TenantFeaturePage({params}:{params:Promise<{id:string}>}){
 const session=await requirePlatformAdmin("platform"),role=await getPlatformAdminAccess((session.user as {id:string}).id),{id}=await params;
 const org=await prisma.organization.findFirst({where:{id,slug:{not:"_platform_internal"}},select:{id:true,name:true,planTier:true}});
 if(!org)notFound();
 const flags=await prisma.$queryRawUnsafe<{key:string;label:string;description:string|null;enabledGlobally:boolean;planTiers:unknown;organizationIds:unknown}[]>(`SELECT "key","label","description","enabledGlobally","planTiers","organizationIds" FROM "PlatformFeatureFlag" ORDER BY "label" ASC`);
 return <div className="space-y-5"><section className="platform-account-hero"><div><p className="console-eyebrow">Tenant feature access</p><h1>{org.name}</h1><p className="mt-2 text-sm text-slate-600">Manage direct feature assignments for this company. Its recorded plan is {org.planTier}.</p></div><Link href="/admin/feature-flags" className="rounded-lg border bg-white px-4 py-3 text-sm font-semibold">Global feature manager →</Link></section>{role&&<TenantAccountNav id={id} role={role} active="features"/>}<TenantFeatureControls organizationId={id} flags={flags.map(f=>({key:f.key,label:f.label,description:f.description,...tenantFlagState(f,id,org.planTier)}))}/></div>;
}
