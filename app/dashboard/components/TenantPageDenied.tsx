import Link from "next/link";
export default function TenantPageDenied(){
 return <section className="mx-auto max-w-2xl space-y-4 rounded-xl border border-slate-200 bg-white p-6 sm:p-8" data-testid="tenant-page-denied"><p className="text-xs font-bold uppercase tracking-widest text-green-800">Rental workspace</p><h1 className="text-2xl font-bold text-slate-900">Access restricted</h1><p className="text-sm leading-6 text-slate-600">This page is not available with your current account permissions. Ask your company owner to review your role. No private records from this page have been loaded.</p><Link href="/dashboard" className="inline-flex rounded-lg bg-green-800 px-4 py-3 text-sm font-bold text-white">Return to your workspace →</Link></section>;
}
