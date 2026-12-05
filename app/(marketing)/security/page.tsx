import type { Metadata } from "next";
import { pageMetadata } from "@/lib/seo";

export const metadata: Metadata = pageMetadata({
  title: "Security",
  description:
    "How tenant data isolation, authentication, and account access work on the platform.",
  path: "/security",
});

import {PublicHero,SectionHeading,FeatureIcon,PublicActions,ShowcaseSignals} from "../_components/PremiumPublic";
import type {IconName} from "@/app/dashboard/components/Icon";
const details:{icon:IconName;title:string;body:string}[]=[
 {icon:"shield",title:"Separate business workspaces",body:"Business records are scoped to an organization. Tenant access checks are designed to prevent other rental companies from reading or changing your records."},
 {icon:"users",title:"Individual account access",body:"Staff authenticate using their business login. Passwords are hashed, and failed sign-in attempts are throttled."},
 {icon:"settings",title:"Roles and permissions",body:"Business owners can manage staff access. Platform administrative access is separate from ordinary tenant accounts; support access is scoped and audited."},
 {icon:"box",title:"Managed infrastructure",body:"The application runs on managed hosting with PostgreSQL. Production backup arrangements should be reviewed separately from the isolated restore tests used during development."},
 {icon:"orders",title:"Account lifecycle controls",body:"Administrative workflows support account suspension, export and reviewed data deletion. These actions are separate from ordinary tenant operations."},
 {icon:"check",title:"Transparent claims",body:"We are an early-stage platform. We do not claim SOC 2, PCI or HIPAA certification, or an unverified uptime guarantee."}
];
export default function SecurityPage(){return <div className="premium-public event-interior event-page-security" data-interior-design="event-v1"><PublicHero eyebrow="YOUR BUSINESS DATA MATTERS" title={<>Separate accounts.<br/><em>Clear access controls.</em></>} description="Understand how business workspaces, authentication and permissions are designed to work. We describe the actual architecture rather than claiming unverified certifications." center><ShowcaseSignals items={[{icon:"shield",title:"Tenant-scoped records",detail:"Business-specific workspaces"},{icon:"users",title:"Separate logins",detail:"Individual staff access"},{icon:"settings",title:"Access controls",detail:"Permissions checked on the server"}]}/></PublicHero><section className="pp-section"><div className="pp-wrap"><SectionHeading eyebrow="THE ARCHITECTURE" title="Security is part of the workflow." body="Access control is enforced on the server as well as in the interface."/><div className="pp-feature-grid">{details.map(item=><article className="pp-feature-card" key={item.title}><FeatureIcon name={item.icon}/><h3 className="mt-4">{item.title}</h3><p>{item.body}</p></article>)}</div></div></section><section className="pp-section pp-soft"><div className="pp-wrap pp-coach-layout"><SectionHeading eyebrow="QUESTIONS BEFORE YOU SIGN UP?" title="Let's talk about your requirements." body="If your company has specific account-access, data-handling or infrastructure requirements, share them with us before adopting the software."/><div className="pp-coach-card"><h3>Discuss your business needs</h3><p>Do not include passwords, payment card details or customer records in a support inquiry.</p><PublicActions primary="/contact?topic=support" primaryLabel="Ask a question" secondary="/features" secondaryLabel="Review features"/></div></div></section></div>;}
