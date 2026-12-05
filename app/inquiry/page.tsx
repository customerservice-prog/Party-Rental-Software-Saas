import { requireCurrentOrganization } from "@/lib/tenant";
import { storefrontHiddenFromPublic } from "@/lib/storefrontVisibility";
import { getStorefrontBasePath } from "@/lib/storefrontScope";
import StorefrontUnpublished from "@/app/StorefrontUnpublished";
import StorefrontNav from "../StorefrontNav";
import StorefrontFooter from "../StorefrontFooter";
import InquiryForm from "./InquiryForm";

export const dynamic = "force-dynamic";

// "Ask a Question" on a rental company's website. Questions go only to that
// company's Website Inquiries inbox.
export default async function InquiryPage() {
  const organization = await requireCurrentOrganization();
  if (await storefrontHiddenFromPublic(organization)) return <StorefrontUnpublished name={organization.name} />;
  const basePath = await getStorefrontBasePath(organization.slug);
  const accent = organization.primaryColor || "#4f46e5";
  return (
    <div className="flex min-h-screen flex-col bg-gray-50">
      <StorefrontNav organizationId={organization.id} activeSlug="inquiry" />
      <main className="mx-auto w-full max-w-2xl flex-1 px-4 py-10">
        <h1 className="text-3xl font-black text-slate-900">Ask a question</h1>
        <p className="mt-2 text-slate-600">Planning an event or not sure what you need? Send {organization.name} a question and they&apos;ll get back to you.{organization.contactPhone ? " Prefer to talk? Call " + organization.contactPhone + "." : ""}</p>
        <InquiryForm basePath={basePath} accent={accent} />
      </main>
      <StorefrontFooter organizationId={organization.id} />
    </div>
  );
}
