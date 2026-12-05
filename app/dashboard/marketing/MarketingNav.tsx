import Link from "next/link";
const tabs=[
 ["overview","Overview","/dashboard/marketing"],["automations","Automatic marketing","/dashboard/marketing/automations"],["campaigns","Campaign library","/dashboard/marketing/campaigns"],["audiences","Audiences","/dashboard/marketing/audiences"],["performance","Performance","/dashboard/marketing/performance"],["history","Send history","/dashboard/marketing/history"],["first-send","First send","/dashboard/marketing/first-send"],["review-queue","Review queue","/dashboard/marketing/review-queue"],["calendar","Seasonal calendar","/dashboard/marketing/calendar"],["settings","Settings","/dashboard/marketing/settings"]
] as const;
export default function MarketingNav({active="overview"}:{active?:string}){return <nav aria-label="Marketing sections" className="marketing-parity-tabs">{tabs.map(([key,label,href])=><Link key={key} href={href} aria-current={key===active?"page":undefined} className={key===active?"is-active":""}>{label}</Link>)}</nav>}
