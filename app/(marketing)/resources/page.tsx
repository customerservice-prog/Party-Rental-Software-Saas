import Link from "next/link";
import { pageMetadata } from "@/lib/seo";

export const metadata = pageMetadata({
  title: "Resources for Party & Event Rental Businesses",
  description:
    "Practical guides on running a party and event rental business, from tracking orders to dispatching drivers and protecting revenue with deposits.",
  path: "/resources",
});

const articles = [
  {
    title: "How Order Status Tracking Keeps a Rental Business Organized",
    description:
      "A look at how moving orders through clear stages, from quote to return, cuts down on missed pickups and double-booked inventory.",
    href: "/resources/order-status-tracking",
  },
  {
    title: "How Driver Dispatch and Route Planning Works",
    description:
      "Why grouping deliveries into driver runs and giving drivers a simple checklist reduces the back-and-forth phone calls on event day.",
    href: "/resources/driver-dispatch-planning",
  },
  {
    title: "How Deposits and Coupons Protect Rental Revenue",
    description:
      "The case for collecting a deposit up front and using coupon codes deliberately, rather than discounting every order that asks.",
    href: "/resources/deposits-and-coupons",
  },
  {
    title: "Why Real-Time Availability Matters for Online Bookings",
    description:
      "How showing customers real inventory availability, instead of a static booking form, prevents double-booked equipment and phone-tag.",
    href: "/resources/online-booking-availability",
  },
  {
    title: "How Staff Roles Keep a Rental Business Secure Without Slowing Anyone Down",
    description:
      "Why giving office staff, warehouse staff, and drivers their own logins and permissions matters more as a rental business grows.",
    href: "/resources/staff-roles-and-permissions",
  },
  {
    title: "Why Best-Seller Reports Beat a Gut Feeling",
    description:
      "How seeing recent orders, best-selling items, and an activity log in one place turns rental business decisions into something based on data, not memory.",
    href: "/resources/reports-and-analytics",
  },
  {
    title: "Why One Shared Calendar Prevents Double-Booked Event Dates",
    description:
      "How a shared calendar of events, deliveries, and internal meetings keeps setup crews, office staff, and drivers from colliding on the same day.",
    href: "/resources/scheduling-and-calendar",
  },
    {
    title: "How Inventory Condition Tracking Prevents Bad Rental Days",
    description:
      "Why marking rental items by condition and status, not just counting them, keeps damaged or dirty equipment from ever reaching a customer's event.",
    href: "/resources/inventory-condition-tracking",
  },
  {
    title: "Why Task Lists and Message Templates Keep a Rental Team on the Same Page",
    description:
      "How a shared task list and reusable message templates cut down on the sticky notes, group texts, and repeated typing that slow down a rental business.",
    href: "/resources/task-management-and-communication",
  },
  {
    title: "How Tracking Payments and Balances Keeps a Rental Business Ahead of Cash Flow Surprises",
    description:
      "Why knowing the balance on every order, a collected-today total, and monthly payment trends matter more than a single revenue number.",
    href: "/resources/payments-and-balances",
  },
];

import Icon from "@/app/dashboard/components/Icon";
import {PublicHero,SectionHeading,FeatureIcon,FinalCall} from "../_components/PremiumPublic";
export default function ResourcesPage(){return <div className="premium-public event-interior event-page-resources" data-interior-design="event-v1"><PublicHero eyebrow="THE RENTAL BUSINESS RESOURCE CENTER" title={<>Better tools.<br/><em>Smarter rental decisions.</em></>} description="Practical guides for running a party and event rental company, plus free calculators to help plan rentals, deposits and balances." center><div className="pp-actions"><a href="#planning-tools" className="pp-btn pp-btn-primary">Explore free tools <Icon name="arrow"/></a><a href="#field-guides" className="pp-btn pp-btn-outline">Read guides <Icon name="arrow"/></a></div></PublicHero><section id="planning-tools" className="pp-section pp-soft"><div className="pp-wrap"><SectionHeading eyebrow="FREE PLANNING TOOLS" title="Plan your next rental order." body="These calculators provide general estimates. Your actual inventory, prices and contract terms determine the final quote."/><div className="pp-free-tools">{[{href:"/resources/inventory-calculator",icon:"box" as const,title:"Party Size & Inventory Calculator",body:"Estimate tables, chairs and linens from your guest count."},{href:"/resources/deposit-calculator",icon:"wallet" as const,title:"Rental Deposit & Balance Calculator",body:"Calculate the deposit and remaining balance from an order total."}].map(tool=><Link className="pp-feature-card" href={tool.href} key={tool.href}><FeatureIcon name={tool.icon}/><h3 className="mt-4">{tool.title}</h3><p>{tool.body}</p><span className="pp-inline-link">Open free calculator<Icon name="arrow"/></span></Link>)}</div></div></section><section id="field-guides" className="pp-section"><div className="pp-wrap"><SectionHeading eyebrow="FIELD GUIDES" title="Build a more organized rental business." body="Explore the practical details of taking orders, managing inventory, dispatching crews and tracking payments."/><div className="pp-feature-grid">{articles.map((article,i)=><Link className="pp-feature-card" href={article.href} key={article.href}><div className="pp-card-top"><FeatureIcon name="orders"/><span>GUIDE {String(i+1).padStart(2,"0")}</span></div><h3>{article.title}</h3><p>{article.description}</p><span className="pp-inline-link">Read guide<Icon name="arrow"/></span></Link>)}</div></div></section><FinalCall/></div>;}
