// Tenant analytics values are derived only from recorded business rows.
export const bookedStatuses=["active","confirmed","completed"];
export function bookedBalance(rows:readonly {totalAmount:number;amountPaid:number}[]){
 return rows.reduce((sum,row)=>sum+Math.max(0,row.totalAmount-row.amountPaid),0);
}
export function ledgerTotals(rows:readonly {type:string;amount:number;tip:number}[]){
 let receipts=0,refunds=0,tips=0,payments=0,tippedPayments=0;
 for(const row of rows){
  if(row.type==="refund"){refunds+=row.amount;continue;}
  if(row.type!=="payment")continue;
  receipts+=row.amount;payments++;tips+=row.tip;
  if(row.tip>0)tippedPayments++;
 }
 return {receipts,refunds,net:receipts-refunds,tips,payments,tippedPayments};
}
export function percentageChange(current:number,previous:number){
 return previous>0?(current-previous)/previous*100:null;
}
export function deliveryZip(address:string|null){
 return address?.trim().match(/\b(\d{5})(?:-\d{4})?\s*$/)?.[1]||null;
}
export function rankRentalLines(lines:readonly {itemId:string;quantity:number;price:number;item:{name:string}}[]){
 const map=new Map<string,{id:string;name:string;units:number;amount:number}>();
 for(const line of lines){const row=map.get(line.itemId)||{id:line.itemId,name:line.item.name,units:0,amount:0};row.units+=line.quantity;row.amount+=line.price*line.quantity;map.set(line.itemId,row);}
 return [...map.values()].sort((a,b)=>b.amount-a.amount||a.name.localeCompare(b.name));
}
export function csvSummary(rows:readonly {label:string;value:string|number}[]){
 const escape=(value:string|number)=>'"'+String(value).replaceAll('"','""')+'"';
 return ["Metric,Value",...rows.map(row=>[escape(row.label),escape(row.value)].join(","))].join("\r\n");
}
