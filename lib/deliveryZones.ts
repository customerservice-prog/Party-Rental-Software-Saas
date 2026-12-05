// An explicit, opt-in ZIP pricing policy. No distance or geographic
// accuracy is inferred from a postal code. Addresses still need review.
export type DeliveryZone={name:string;zipCodes:string[];feeCents:number};
export type DeliveryPolicy={enabled:boolean;outside:"flat"|"contact";zones:DeliveryZone[]};
export const DEFAULT_DELIVERY_POLICY:DeliveryPolicy={enabled:false,outside:"flat",zones:[]};
export function parseDeliveryPolicy(input:unknown):DeliveryPolicy|null{
 if(input===null||input===undefined)return DEFAULT_DELIVERY_POLICY;
 if(typeof input!=="object"||Array.isArray(input))return null;
 const value=input as Record<string,unknown>;
 if(typeof value.enabled!=="boolean"||!["flat","contact"].includes(String(value.outside))||!Array.isArray(value.zones)||value.zones.length>50)return null;
 const zones:DeliveryZone[]=[];const seen=new Set<string>();
 for(const raw of value.zones){
  if(!raw||typeof raw!=="object")return null;
  const z=raw as Record<string,unknown>;
  if(typeof z.name!=="string"||!z.name.trim()||z.name.length>100||typeof z.feeCents!=="number"||!Number.isInteger(z.feeCents)||z.feeCents<0||z.feeCents>10_000_000||!Array.isArray(z.zipCodes)||!z.zipCodes.length||z.zipCodes.length>100)return null;
  const zipCodes:string[]=[];
  for(const zip of z.zipCodes){if(typeof zip!=="string"||!/^\d{5}$/.test(zip)||seen.has(zip))return null;seen.add(zip);zipCodes.push(zip);}
  if(seen.size>1000)return null;
  zones.push({name:z.name.trim(),zipCodes,feeCents:z.feeCents});
 }
 if(value.enabled&&zones.length===0)return null;
 return {enabled:value.enabled,outside:value.outside as DeliveryPolicy["outside"],zones};
}
export function extractDeliveryZip(address:unknown):string|null{
 if(typeof address!=="string"||address.length>500)return null;
 const matched=address.trim().match(/(?:^|[\s,])(\d{5})(?:-\d{4})?(?:[\s,]+(?:USA|US|United States))?$/i);
 if(!matched||!/[\p{L}]/u.test(address.slice(0,matched.index)))return null;
 return matched[1];
}
export function quoteDelivery(policy:unknown,flatFee:unknown,deliveryType:unknown,address:unknown){
 const result=(allowed:boolean,fee:number,area:string|null,reason:string|null)=>({allowed,fee,area,reason});
 if(deliveryType==="pickup")return result(true,0,null,null);
 const fee=typeof flatFee==="number"&&Number.isFinite(flatFee)&&flatFee>=0?Math.round(flatFee*100)/100:0;
 const parsed=parseDeliveryPolicy(policy);
 if(!parsed)return result(false,0,null,"Delivery settings need review. Contact the rental company.");
 if(!parsed.enabled)return result(true,fee,null,null);
 const zip=extractDeliveryZip(address);
 if(!zip)return result(false,0,null,"Enter the complete delivery address ending in its five-digit ZIP code.");
 const zone=parsed.zones.find(z=>z.zipCodes.includes(zip));
 if(zone)return result(true,zone.feeCents/100,zone.name,null);
 if(parsed.outside==="flat")return result(true,fee,null,null);
 return result(false,0,null,"This ZIP code is outside our online delivery service area. Contact the rental company or select pickup.");
}
