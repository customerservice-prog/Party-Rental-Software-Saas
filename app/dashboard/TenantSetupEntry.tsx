import Link from "next/link";
import {getServerSession} from "next-auth";
import {authOptions} from "@/lib/auth";
import {resolveTenantViewer} from "@/lib/tenantViewer";

export default async function TenantSetupEntry({organizationId,emptyCatalog}:{organizationId:string;emptyCatalog:boolean}){
 const session=await getServerSession(authOptions);
 const viewer=await resolveTenantViewer(session?.user as any);
 if(!viewer||viewer.organizationId!==organizationId||viewer.role!=="owner"||viewer.support)return null;
 return <section className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-green-200 bg-[#f2f7f0] p-4">
   <div><p className="text-xs font-bold uppercase tracking-wide text-green-800">Getting started</p><h2 className="mt-1 text-base font-bold text-slate-900">Business Setup Center</h2><p className="mt-1 text-sm text-slate-600">{emptyCatalog?"Add your real inventory, then follow the setup checklist.":"Review your setup, website and rental rules in one place."}</p></div>
   <Link href="/dashboard/launch" className="rounded-lg bg-[#245c3c] px-4 py-3 text-sm font-bold text-white hover:bg-green-900">Open setup center →</Link>
 </section>;
}
