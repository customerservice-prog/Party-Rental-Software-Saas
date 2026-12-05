import Link from "next/link";
import {redirect} from "next/navigation";
import { getTenantContextSession } from "@/lib/sessions";
import {getCurrentOrganization} from "@/lib/tenant";
import {resolveTenantViewer} from "@/lib/tenantViewer";
import {prisma} from "@/lib/prisma";
import {validateSections} from "@/lib/websiteSections";
import {DOMAIN_REQUEST_PREFIX} from "@/lib/tenantDomainRequest";
import DomainSetupCard from "./DomainSetupCard";

function validSections(value:string|null|undefined){
 if(!value)return false;
 try{return validateSections(JSON.parse(value)).some(section=>section.visible)}catch{return false}
}
function filled(...values:(string|null|undefined)[]){return values.every(v=>Boolean(v?.trim()))}

export default async function BusinessLaunchPage(){
 const session=await getTenantContextSession();
 if(!session)redirect("/login");
 const [organization,viewer]=await Promise.all([getCurrentOrganization(),resolveTenantViewer(session.user as any)]);
 if(!organization||!viewer||viewer.role!=="owner"||viewer.organizationId!==organization.id||viewer.forcePasswordReset||viewer.organization.status==="suspended")redirect("/dashboard");
 const organizationId=organization.id;
 const [categoryCount,itemCount,rule,hours,website,staffCount,orderCount,domainRequest]=await Promise.all([
  prisma.category.count({where:{organizationId,displayToCustomer:true}}),
  prisma.item.count({where:{organizationId,displayToCustomer:true,quantity:{gt:0},status:"available",category:{organizationId,displayToCustomer:true}}}),
  prisma.depositRule.findFirst({where:{organizationId},orderBy:{createdAt:"desc"},select:{type:true,amount:true,isActive:true}}),
  prisma.businessHours.count({where:{organizationId}}),
  prisma.website.findUnique({where:{organizationId},select:{draftSections:true,publishedSections:true,publishedAt:true}}),
  prisma.user.count({where:{organizationId,role:"staff",isActive:true}}),
  prisma.order.count({where:{organizationId,status:{in:["quote","pending","confirmed","active","completed"]}}}),
  prisma.supportTicket.findFirst({where:{organizationId,category:"website",subject:{startsWith:DOMAIN_REQUEST_PREFIX}},orderBy:{createdAt:"desc"},select:{number:true,subject:true,status:true}}),
 ]);
 const steps=[
  {id:"profile",title:"Business contact details",description:"Add the company name, email, phone and complete business address.",done:filled(organization.name,organization.contactEmail,organization.contactPhone,organization.address,organization.city,organization.state,organization.zip),href:"/dashboard/settings/business#company-info",action:"Edit company info"},
  {id:"branding",title:"Company branding",description:"Save your own logo and primary color. Your brand should not be copied from another tenant.",done:filled(organization.logoUrl,organization.primaryColor),href:"/dashboard/settings/business#company-info",action:"Edit branding"},
  {id:"category",title:"Rental categories",description:"Create at least one customer-visible category for your own rentals.",done:categoryCount>0,href:"/dashboard/categories",action:"Manage categories"},
  {id:"inventory",title:"Available rental inventory",description:"Add at least one available, customer-visible item with a positive quantity in a visible category; verify prices separately.",done:itemCount>0,href:"/dashboard/inventory",action:"Manage inventory"},
  {id:"deposit",title:"Deposit rule saved",description:"Save your booking deposit choice, and review delivery fees and sales tax. This does not validate your tax rates.",done:Boolean(rule&&Number.isFinite(rule.amount)&&rule.amount>=0&&(rule.type!=="percentage"||rule.amount<=100)),href:"/dashboard/settings/business#order-pricing",action:"Set rental pricing"},
  {id:"terms",title:"Custom rental agreement",description:"Review and save the rental agreement appropriate for your company.",done:filled(organization.contractTerms),href:"/dashboard/settings/business#company-info",action:"Review agreement"},
  {id:"hours",title:"Business hours recorded",description:"Set all seven days, including closed days; review actual delivery and pickup availability.",done:hours===7,href:"/dashboard/settings/business#business-hours",action:"Set business hours"},
  {id:"draft",title:"Website draft exists",description:"Use the visual editor to customize your own draft, including images, text and booking links.",done:validSections(website?.draftSections),href:"/dashboard/website",action:"Edit website"},
  {id:"published",title:"Homepage published",description:"Publish only after reviewing the content. This checks the stored homepage snapshot, not external site availability.",done:Boolean(website?.publishedAt&&validSections(website.publishedSections)),href:"/dashboard/website",action:"Review & publish"},
 ];
 const completed=steps.filter(step=>step.done).length;
 const next=steps.find(step=>!step.done);
 const publicHref=(process.env.PUBLIC_BASE_URL||"").replace(/\/$/,"")+"/t/"+encodeURIComponent(organization.slug);
 return <div className="mx-auto max-w-6xl space-y-5 px-4 py-5 sm:px-6">
  <header className="rounded-2xl border border-green-200 bg-gradient-to-br from-[#e5f2e4] to-white p-5 sm:p-8">
   <Link href="/dashboard" className="text-sm font-bold text-green-800">← Home</Link>
   <p className="mt-4 text-xs font-bold uppercase tracking-widest text-green-800">Your company's setup</p>
   <h1 className="mt-1 break-words text-3xl font-black text-slate-900">Business Setup Center</h1>
   <p className="mt-2 break-words text-sm text-slate-700">Set up {organization.name} one step at a time. Your progress updates from actual saved records, not a manually checked box.</p>
   <div className="mt-6 flex flex-wrap items-center justify-between gap-2"><strong data-testid="setup-count">{completed} of {steps.length} saved setup checks</strong><span className="text-sm text-slate-600">{Math.round(completed/steps.length*100)}%</span></div>
   <progress aria-label="Saved setup checks" value={completed} max={steps.length} className="mt-2 h-3 w-full accent-green-700"/>
   {next?<Link data-coach="launch-next" href={next.href} className="mt-4 inline-block rounded-lg bg-green-800 px-4 py-3 text-sm font-bold text-white">Next: {next.action} →</Link>:<p className="mt-4 text-sm font-semibold">All saved-record checks are satisfied. Complete the manual launch checks below before taking live bookings.</p>}
  </header>
  <section aria-label="Launch stages" className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">{[["1","Company","Business info & branding"],["2","Inventory","Your stock & prices"],["3","Payments","Merchant verification"],["4","Documents","Rental policies"],["5","Website","Design & domain"],["6","Go live","Review & publish"]].map(([n,title,detail])=><div key={n} className="min-w-0 rounded-xl border border-slate-200 bg-white p-3 shadow-sm"><div className="grid h-7 w-7 place-items-center rounded-full bg-green-100 text-xs font-black text-green-900">{n}</div><h2 className="mt-2 text-sm font-bold text-slate-900">{title}</h2><p className="mt-1 text-xs leading-5 text-slate-600">{detail}</p></div>)}</section>
  <div className="grid gap-4 lg:grid-cols-[1.4fr_1fr]">
   <section data-coach="launch-checklist" className="overflow-hidden rounded-xl border bg-white">
    <h2 className="border-b p-5 text-lg font-bold">Your setup checklist</h2>
    {steps.map((step,index)=><article key={step.id} data-testid={"setup-"+step.id} className="border-b p-4 last:border-b-0">
     <div className="flex flex-wrap items-start justify-between gap-2"><h3 className="font-bold">{index+1}. {step.title}</h3><span className={"rounded-full px-2 py-1 text-xs font-semibold "+(step.done?"bg-green-100 text-green-900":"bg-amber-50 text-amber-900")}>{step.done?"Saved":"Needs attention"}</span></div>
     <p className="mt-2 text-sm leading-relaxed text-slate-600">{step.description}</p>
     <Link href={step.href} className="mt-2 inline-block text-sm font-bold text-green-800 underline underline-offset-4">{step.action}</Link>
    </article>)}
   </section>
   <aside className="min-w-0 space-y-4">
    <DomainSetupCard slug={organization.slug} customDomain={organization.customDomain} initialRequest={domainRequest} canRequest={!viewer.support} published={Boolean(website?.publishedAt)}/>
    <section className="rounded-xl border bg-white p-5">
     <h2 className="text-lg font-bold">Before you take live bookings</h2>
     <p className="mt-2 text-sm text-slate-600">These are manual checks, not counted in the saved-record score.</p>
     <ul className="mt-4 space-y-3 text-sm text-slate-700">
      <li>Check every price, inventory count, delivery fee, tax rate and agreement.</li>
      <li>Preview your own storefront on desktop and mobile; test customer navigation and checkout without charging a real customer.</li>
      <li>Verify your payment provider in its approved test environment before taking deposits. {organization.stripeAccountId?"An account ID is saved; live processing is not verified.":"No connected account ID is saved."}</li>
      <li>Verify all required emails and reminders using approved test recipients.</li>
      <li>Confirm crew access, loading, delivery, pickup and return workflows.</li>
     </ul>
     <div className="mt-4 flex flex-wrap gap-2"><Link href={publicHref} target="_blank" rel="noopener noreferrer" className="rounded-lg border px-3 py-2 text-sm font-bold">Open public homepage ↗</Link><Link href="/dashboard/settings/business#payments" className="rounded-lg border px-3 py-2 text-sm font-bold">Payment settings</Link></div>
    </section>
    <section className="rounded-xl border bg-white p-5">
     <h2 className="text-lg font-bold">Learn with real tools</h2>
     <p className="mt-2 text-sm text-slate-600">{staffCount} active staff accounts · {orderCount} quote or booking records. Neither proves training or checkout testing is complete.</p>
     <div className="mt-3 grid gap-3 text-sm font-bold text-green-800">
      <Link href="/dashboard/staff">Staff accounts →</Link><Link href="/dashboard/orders/new">Create a quote or booking →</Link><Link href="/dashboard/scheduling">Review the calendar →</Link><Link href="/dashboard/deliveries">Delivery tools →</Link>
     </div>
     <p className="mt-4 text-xs text-slate-600">Open Coach in the lower-right corner for step-by-step training on any page.</p>
    </section>
   </aside>
  </div>
 </div>;
}
