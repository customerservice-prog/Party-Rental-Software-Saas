import type { Prisma } from "@prisma/client";
import { reportingDayRange, reportingDateKey, nextReportDay } from "./reportingDates";

export const ORDER_REVIEW_REPORTS = [
  {key:"open-quotes",title:"Quotes & Incomplete Orders",description:"Saved quotes, incomplete orders and pending bookings."},
  {key:"aged-quotes",title:"Quotes 14+ Days Old",description:"Open quotes and incomplete bookings created at least 14 days ago; review before contacting the customer."},
  {key:"canceled",title:"Canceled Orders",description:"Orders currently marked canceled or cancelled."},
  {key:"signed",title:"Signed Contract Orders",description:"Booked orders with a signed rental contract belonging to this company."},
  {key:"unsigned",title:"Unsigned Contract Orders",description:"Booked orders without a verified signed rental contract belonging to this company."},
] as const;

export type OrderReviewKind = (typeof ORDER_REVIEW_REPORTS)[number]["key"];
export const REVIEW_PAGE_SIZE=50;
export const REVIEW_EXPORT_LIMIT=5000;
const BOOKED = ["active","confirmed","completed"];
const OPEN = ["quote","incomplete","pending"];
type Input={kind?:unknown;from?:unknown;to?:unknown;page?:unknown};
type Filters={kind:OrderReviewKind;from:string;to:string;page:number};
type Parsed={ok:true;filters:Filters}|{ok:false;error:string};
export function parseOrderReview(input:Input):Parsed{
  const kind=input.kind===undefined||input.kind===null?"open-quotes":input.kind;
  if(typeof kind!=="string"||!ORDER_REVIEW_REPORTS.some(report=>report.key===kind))return {ok:false,error:"Choose a valid report."};
  const from=input.from??"",to=input.to??"";
  if(typeof from!=="string"||typeof to!=="string"||(from!==""&&!nextReportDay(from))||(to!==""&&!nextReportDay(to))||(from&&to&&from>to))return {ok:false,error:"Choose a valid date range."};
  const pageRaw=input.page??"1";
  if(typeof pageRaw!=="string"||!/^\d{1,6}$/.test(pageRaw)||Number(pageRaw)<1)return {ok:false,error:"Choose a valid page."};
  return {ok:true,filters:{kind:kind as OrderReviewKind,from,to,page:Number(pageRaw)}};
}

export function orderReviewWhere(organizationId:string,timezone:string,filters:Filters,now:Date=new Date()):Prisma.OrderWhereInput{
  const range=reportingDayRange(filters.from,filters.to,timezone);
  const where:Prisma.OrderWhereInput={organizationId,...(Object.keys(range).length?{createdAt:range}:{})};
  switch(filters.kind){
    case "open-quotes":return {...where,status:{in:OPEN}};
    case "aged-quotes":return {...where,status:{in:OPEN},AND:[{createdAt:{lte:new Date(+now-14*86400000)}}]};
    case "canceled":return {...where,status:{in:["canceled","cancelled"]}};
    case "signed":return {...where,status:{in:BOOKED},contract:{is:{organizationId,signedAt:{not:null}}}};
    case "unsigned":return {...where,status:{in:BOOKED},OR:[
      {contract:{is:null}},
      {contract:{is:{organizationId,signedAt:null}}},
      {contract:{is:{organizationId:{not:organizationId}}}},
    ]};
  }
}
export const orderReviewSelect={id:true,orderNumber:true,status:true,eventDate:true,createdAt:true,deliveryType:true,totalAmount:true,amountPaid:true} satisfies Prisma.OrderSelect;
export type OrderReviewRow=Prisma.OrderGetPayload<{select:typeof orderReviewSelect}>;
export const orderReviewOrderBy:Prisma.OrderOrderByWithRelationInput[]=[{createdAt:"desc"},{id:"asc"}];

function textCell(raw:string){
  // Treat imported, user-controlled text as literal spreadsheet data.
  const value=/^\s*[=+@-]/.test(raw)||/^[\t\r\n]/.test(raw)?"'"+raw:raw;
  return '"'+value.replaceAll('"','""')+'"';
}
export function orderReviewCsv(rows:readonly OrderReviewRow[],timezone:string){
  return ["Order number,Status,Event date,Created date (local),Fulfillment,Order value,Recorded paid",...rows.map(row=>[
    textCell(row.orderNumber),textCell(row.status),textCell(row.eventDate.toISOString().slice(0,10)),
    textCell(reportingDateKey(row.createdAt,timezone)),textCell(row.deliveryType),
    row.totalAmount.toFixed(2),row.amountPaid.toFixed(2),
  ].join(","))].join("\r\n");
}
export function orderReviewQuery(filters:Filters,page?:number){
  const query=new URLSearchParams({kind:filters.kind});
  if(filters.from)query.set("from",filters.from);
  if(filters.to)query.set("to",filters.to);
  if(page!==undefined)query.set("page",String(page));
  return query.toString();
}
