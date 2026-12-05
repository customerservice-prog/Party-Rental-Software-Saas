import Link from "next/link";
import { redirect } from "next/navigation";
import { requireCurrentOrganization } from "@/lib/tenant";
import { readTenantPageAccess } from "@/lib/authz";
import { prisma } from "@/lib/prisma";
import ReviewButton from "./ReviewButton";

export const dynamic = "force-dynamic";
const PAGE = 50;

// Questions visitors sent from this company's website (Friendly's
// "Planning inquiries"). Only this company's inquiries are ever shown.
export default async function InquiriesPage({ searchParams }: { searchParams: Promise<{ filter?: string; page?: string }> }) {
  const organization = await requireCurrentOrganization();
  const access = await readTenantPageAccess(organization.id);
  if (!access || (!access.owner && !access.permissions.includes("customers.view"))) redirect("/dashboard");
  const canManage = access.owner || access.permissions.includes("customers.manage");
  const q = await searchParams;
  const filter = q.filter === "new" || q.filter === "reviewed" ? q.filter : "all";
  const pageNum = Math.min(Math.max(1, Number.parseInt(q.page || "1", 10) || 1), 10000);
  const where = { organizationId: organization.id, ...(filter === "all" ? {} : { status: filter }) };
  const [rows, total, newCount] = await Promise.all([
    prisma.websiteInquiry.findMany({ where, orderBy: { createdAt: "desc" }, skip: (pageNum - 1) * PAGE, take: PAGE }),
    prisma.websiteInquiry.count({ where }),
    prisma.websiteInquiry.count({ where: { organizationId: organization.id, status: "new" } }),
  ]);
  const pages = Math.max(1, Math.ceil(total / PAGE));
  const tab = (id: string, label: string) => <Link href={"/dashboard/inquiries?filter=" + id} className={"rounded-full border px-3 py-1 text-xs font-semibold " + (filter === id ? "border-[#1f6b35] bg-[#1f6b35] text-white" : "border-slate-200 bg-white text-slate-700")}>{label}</Link>;

  return <div className="friendly-admin-page" data-testid="website-inquiries">
    <div className="friendly-admin-head"><div><h1>Website Inquiries</h1><p>Questions visitors sent from your website&apos;s Ask a Question page. Reply by phone or email, then mark them reviewed.</p></div>
      <span className="rounded-full border border-amber-200 bg-amber-50 px-3 py-1 text-sm font-semibold text-amber-900">{newCount} new</span></div>
    <div className="mb-4 flex flex-wrap gap-2">{tab("all", "All")}{tab("new", "New")}{tab("reviewed", "Reviewed")}</div>
    {rows.length === 0 ? <section className="friendly-admin-card"><p className="text-sm text-slate-600">No inquiries {filter === "all" ? "yet" : "here"}. Visitors can reach you from the <strong>Ask a Question</strong> link on your website.</p></section> :
      <div className="space-y-3">{rows.map((r) => <article key={r.id} className={"friendly-admin-card " + (r.status === "new" ? "border-l-4 !border-l-amber-400" : "")}>
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div><h2 className="text-base font-bold text-slate-900">{r.name}</h2>
            <p className="text-xs text-slate-600"><a className="text-[#1a6fd4] hover:underline" href={"mailto:" + r.email}>{r.email}</a>{r.phone ? <> · <a className="text-[#1a6fd4] hover:underline" href={"tel:" + r.phone.replace(/[^0-9+]/g, "")}>{r.phone}</a></> : null}{r.eventDate ? " · Event " + r.eventDate : ""}</p></div>
          <div className="flex items-center gap-2"><span className="text-xs text-slate-500">{r.createdAt.toLocaleString("en-US", { dateStyle: "medium", timeStyle: "short" })}</span>{canManage && <ReviewButton id={r.id} reviewed={r.status === "reviewed"} />}</div>
        </div>
        <p className="mt-2 whitespace-pre-wrap text-sm text-slate-800">{r.message}</p>
      </article>)}</div>}
    {pages > 1 && <nav className="mt-4 flex gap-2 text-sm">{pageNum > 1 && <Link className="friendly-admin-secondary" href={`/dashboard/inquiries?filter=${filter}&page=${pageNum - 1}`}>Previous</Link>}<span className="px-2 py-1 text-slate-500">Page {pageNum} of {pages}</span>{pageNum < pages && <Link className="friendly-admin-secondary" href={`/dashboard/inquiries?filter=${filter}&page=${pageNum + 1}`}>Next</Link>}</nav>}
  </div>;
}
