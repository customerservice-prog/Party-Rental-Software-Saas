import Link from "next/link";
import Icon,{type IconName} from "@/app/dashboard/components/Icon";
import {TRIAL_DAYS} from "@/lib/plans";

export function PublicActions({secondary="/demo",secondaryLabel="Explore the product",primary="/signup",primaryLabel="Start free trial"}:{secondary?:string;secondaryLabel?:string;primary?:string;primaryLabel?:string}){
 return <div className="pp-actions"><Link href={primary} className="pp-btn pp-btn-primary">{primaryLabel}<Icon name="arrow"/></Link><Link href={secondary} className="pp-btn pp-btn-outline">{secondaryLabel}<Icon name="arrow"/></Link></div>;
}
export function PublicHero({eyebrow,title,description,children,center=false}:{eyebrow:string;title:React.ReactNode;description:string;children?:React.ReactNode;center?:boolean}){
 return <section className={"pp-hero "+(center?"pp-hero-center":"")}><div className="pp-orbit" aria-hidden="true"/><div className="pp-wrap pp-hero-inner"><div className="pp-kicker"><span/> {eyebrow}</div><h1>{title}</h1><p className="pp-lead">{description}</p>{children}</div></section>;
}
export function SectionHeading({eyebrow,title,body,center=false}:{eyebrow:string;title:string;body?:string;center?:boolean}){
 return <header className={"pp-section-heading "+(center?"pp-centered":"")}><p className="pp-label">{eyebrow}</p><h2>{title}</h2>{body&&<p className="pp-muted">{body}</p>}</header>;
}
export function FeatureIcon({name}:{name:IconName}){return <span className="pp-icon"><Icon name={name}/></span>}
export function CheckList({items}:{items:string[]}){return <ul className="pp-checks">{items.map(s=><li key={s}><Icon name="check"/><span>{s}</span></li>)}</ul>}
export function FinalCall({title="Your next event starts here.",body="Bring your rentals, customers, calendar and team together in a workspace you can explore at your own pace."}:{title?:string;body?:string}){
 return <section className="pp-final"><div className="pp-wrap"><p className="pp-kicker"><span/> BUILT FOR YOUR RENTAL BUSINESS</p><h2>{title}</h2><p>{body}</p><PublicActions secondary="/contact" secondaryLabel="Talk to us"/><small>{TRIAL_DAYS}-day free trial · No card required</small></div></section>;
}
export function RentalArt({kind}:{kind:"inflatable"|"tent"|"table"}){
 // Original vector equipment illustrations, not customer photos.
 return <svg viewBox="0 0 360 210" fill="none" role="img" aria-label={kind==="tent"?"Illustration of an event tent":kind==="inflatable"?"Illustration of an inflatable rental":"Illustration of tables and chairs"}>
 <defs><linearGradient id={"base-"+kind} x1="0" y1="0" x2="360" y2="210" gradientUnits="userSpaceOnUse"><stop stopColor="#f4f0e7"/><stop offset="1" stopColor="#e3ebf7"/></linearGradient><linearGradient id={"roof-"+kind} x1="110" y1="35" x2="260" y2="175" gradientUnits="userSpaceOnUse"><stop stopColor="#fff"/><stop offset="1" stopColor="#c9d8e2"/></linearGradient></defs>
 <rect width="360" height="210" rx="18" fill={"url(#base-"+kind+")"}/><circle cx="302" cy="47" r="28" fill="#fff" fillOpacity=".7"/><path d="M0 170C85 150 160 177 240 158C293 145 327 159 360 151V210H0Z" fill="#d7e1e9"/><ellipse cx="180" cy="177" rx="128" ry="18" fill="#304765" fillOpacity=".13"/>
 {kind==="tent"?<><path d="M55 100 182 32 310 100 182 124Z" fill={"url(#roof-"+kind+")"} stroke="#779b9d" strokeWidth="2"/><path d="M182 32 137 111M182 32 229 112" stroke="#b5c7cb" strokeWidth="2"/><path d="M55 100 182 124 310 100V114L182 137 55 114Z" fill="#eef4f2" stroke="#8aaba9" strokeWidth="2"/><path d="M61 112V172M182 137V179M304 111V169" stroke="#68898c" strokeWidth="4"/><path d="M78 121 38 178M287 120 328 176" stroke="#779a94" strokeWidth="2"/><path d="M86 160H161M202 160H278" stroke="#fdfaf4" strokeWidth="8" strokeLinecap="round"/></>:kind==="inflatable"?<><rect x="65" y="106" width="230" height="68" rx="15" fill="#176a72" stroke="#0c525e" strokeWidth="2"/><rect x="84" y="119" width="192" height="44" rx="7" fill="#f9c777"/><rect x="76" y="54" width="42" height="89" rx="10" fill="#247d89"/><rect x="242" y="54" width="42" height="89" rx="10" fill="#247d89"/><path d="m68 62 29-34 29 34Z" fill="#f4ad4e"/><path d="m234 62 29-34 29 34Z" fill="#f4ad4e"/><path d="M112 77Q180 18 248 77V112H112Z" fill="#59c9a7" stroke="#278f7f" strokeWidth="2"/><path d="M140 112V91Q180 55 220 91V112" fill="#185760"/><path d="M146 150H214L234 187H126Z" fill="#f4ad4e" stroke="#d79447" strokeWidth="2"/></>:<>{[82,180,278].map((x,i)=><g key={x}><path d={"M"+(x-27)+" 82V145m54-63v63"} stroke="#758e94" strokeWidth="4"/><ellipse cx={x} cy="78" rx="42" ry="18" fill="#fff" stroke="#9cb4ba" strokeWidth="2"/><path d={"M"+(x-39)+" 82v34q39 18 78 0V82"} fill={"url(#roof-"+kind+")"}/><ellipse cx={x} cy="78" rx="42" ry="18" fill="#fff"/>{[x-33,x+33].map(cx=><g key={cx}><rect x={cx-9} y={133+i%2*7} width="18" height="23" rx="4" fill="#f5f4ea" stroke="#849b9f"/><path d={"M"+(cx-7)+" "+(155+i%2*7)+"v22m14-22v22"} stroke="#82969c" strokeWidth="3"/></g>)}</g>)}</>}
 </svg>;
}
export const RENTAL_SEGMENTS=[
 {kind:"inflatable" as const,slug:"bounce-house-rental",name:"Inflatables & bounce houses",description:"Fast-paced weekend bookings, equipment condition and same-day delivery planning.",points:["Live inventory quantities","Condition and availability","Organized pickup & delivery"]},
 {kind:"tent" as const,slug:"tent-event-rental",name:"Tents & special events",description:"Multi-item quotes, packages, schedules and warehouse preparation for bigger setups.",points:["Quotes and rental packages","Shared event calendar","Packing and driver tools"]},
 {kind:"table" as const,slug:"party-supply-rental",name:"Tables, chairs & linens",description:"Keep high-volume catalogs organized and make it easier for customers to book online.",points:["Category-based storefront","Quantity tracking","Bulk pricing and reports"]},
];
export function IndustryCards({showcase=false}:{showcase?:boolean}={}){return <div className="pp-industry-grid">{RENTAL_SEGMENTS.map(segment=><Link className="pp-industry-card" key={segment.slug} href={"/solutions/"+segment.slug}>{showcase?<EquipmentShowcase kind={segment.kind}/>:<RentalArt kind={segment.kind}/>}<div className="pp-industry-body"><h3>{segment.name}</h3><p>{segment.description}</p><CheckList items={segment.points}/><span className="pp-inline-link">Explore this solution<Icon name="arrow"/></span></div></Link>)}</div>}

/** Catalog media illustrates equipment types, not a live tenant's inventory. */
export function EquipmentShowcase({kind}:{kind:"tent"|"inflatable"|"table"}){
 const labels={tent:"TENT & EVENT RENTALS",inflatable:"INFLATABLE RENTALS",table:"FURNITURE & PARTY SUPPLIES"};
 return <div className={"event-equipment-media equipment-"+kind}><div className="event-equipment-photo">{kind==="tent"?<img src="/catalog-media/tents-20-x-40-pole-tent.webp" alt="Example pole event tent" width={480} height={320} loading="lazy"/>:kind==="table"?<div className="event-equipment-duo"><img src="/catalog-media/tables-60-round-table.webp" alt="Example round banquet table" width={300} height={240} loading="lazy"/><img src="/catalog-media/chairs-gold-chiavari-chair.webp" alt="Example gold Chiavari chair" width={200} height={240} loading="lazy"/></div>:<RentalArt kind="inflatable"/>}</div><div className="event-equipment-caption"><span>{labels[kind]}</span><small>{kind==="inflatable"?"Illustrative equipment":"Example catalog media"}</small></div></div>;
}
export function ShowcaseSignals({items}:{items:{icon:IconName;title:string;detail:string;href?:string}[]}){
 return <div className="event-signals">{items.map(item=><div className="event-signal" key={item.title}><span className="event-signal-icon"><Icon name={item.icon}/></span><div><b>{item.title}</b><small>{item.detail}</small></div>{item.href&&<Link href={item.href} aria-label={"Explore "+item.title}><Icon name="arrow"/></Link>}</div>)}</div>;
}
