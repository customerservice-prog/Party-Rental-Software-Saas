// Transaction timestamps are instants, unlike rental event calendar dates.
export function reportingDayStart(key:string,timeZone:string):Date|null{
 if(!/^\d{4}-\d{2}-\d{2}$/.test(key))return null;
 const midnight=new Date(key+"T00:00:00.000Z");
 if(!Number.isFinite(+midnight)||midnight.toISOString().slice(0,10)!==key)return null;
 let fmt:Intl.DateTimeFormat;
 try{fmt=new Intl.DateTimeFormat("en-US",{timeZone,year:"numeric",month:"2-digit",day:"2-digit"});}
 catch{fmt=new Intl.DateTimeFormat("en-US",{timeZone:"UTC",year:"numeric",month:"2-digit",day:"2-digit"});}
 const localKey=(ms:number)=>{const parts=fmt.formatToParts(ms);const part=(name:string)=>parts.find(p=>p.type===name)?.value||"";return part("year").padStart(4,"0")+"-"+part("month")+"-"+part("day");};
 // Search a bounded window wide enough for all current IANA offsets.
 let lo=+midnight-36*3600000,hi=+midnight+36*3600000;
 while(lo<hi){const mid=lo+Math.floor((hi-lo)/2);if(localKey(mid)<key)lo=mid+1;else hi=mid;}
 return new Date(lo);
}
export function nextReportDay(key:string):string|null{
 if(!/^\d{4}-\d{2}-\d{2}$/.test(key))return null;
 const day=new Date(key+"T00:00:00.000Z");
 if(!Number.isFinite(+day)||day.toISOString().slice(0,10)!==key)return null;
 day.setUTCDate(day.getUTCDate()+1);return day.toISOString().slice(0,10);
}

// A date picker describes inclusive local calendar days, not UTC timestamps.
// Use the next local midnight as an exclusive upper bound, including DST days.
export function reportingDayRange(from:string|null|undefined,to:string|null|undefined,timeZone:string):{gte?:Date;lt?:Date}{
 const result:{gte?:Date;lt?:Date}={};
 const start=from?reportingDayStart(from.trim(),timeZone):null;
 const next=to?nextReportDay(to.trim()):null;
 const end=next?reportingDayStart(next,timeZone):null;
 if(start)result.gte=start;
 if(end)result.lt=end;
 return result;
}

// Format an instant using the same local calendar as reportingDayRange.
// Avoid host timezone/locale-dependent date strings in CSV exports.
export function reportingDateKey(date:Date,timeZone:string):string {
 let fmt:Intl.DateTimeFormat;
 try{fmt=new Intl.DateTimeFormat("en-US",{timeZone,year:"numeric",month:"2-digit",day:"2-digit"});}
 catch{fmt=new Intl.DateTimeFormat("en-US",{timeZone:"UTC",year:"numeric",month:"2-digit",day:"2-digit"});}
 const parts=fmt.formatToParts(date);
 const part=(name:string)=>parts.find(p=>p.type===name)?.value||"";
 return part("year").padStart(4,"0")+"-"+part("month")+"-"+part("day");
}
