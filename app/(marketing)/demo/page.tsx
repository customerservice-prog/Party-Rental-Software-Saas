import type {Metadata} from "next";
import {pageMetadata} from "@/lib/seo";
import ProductTour from "../_components/ProductTour";
import {PublicHero,PublicActions,FinalCall} from "../_components/PremiumPublic";
export const metadata:Metadata=pageMetadata({title:"Watch the Product Tour",description:"See bookings, inventory, payments, delivery planning and the rental website in a one-minute animated walkthrough. No signup required.",path:"/demo"});
export default function DemoPage(){return <div className="premium-public"><PublicHero eyebrow="SEE THE WORKSPACE IN ACTION" title={<>Meet your new<br/><em>rental command center.</em></>} description="Watch the one-minute illustrated workflow or jump to any chapter. The tour uses fictional bookings, so you can explore without creating an account." center><PublicActions secondary="/features" secondaryLabel="Browse features"/></PublicHero><section className="pp-demo-section"><div className="pp-wrap"><div className="pp-tour-frame"><ProductTour/></div></div></section><FinalCall title="Try it with your own business."/></div>}
