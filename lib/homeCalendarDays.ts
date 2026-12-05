// Rental event dates are calendar dates, not confirmed appointment times.
export type RentalDateRange={eventDate:string;eventEndDate:string|null};
export function rentalCalendarPhase(order:RentalDateRange,key:string):"start"|"continues"|"ends"|null{
 const first=order.eventDate.slice(0,10),rawLast=(order.eventEndDate||order.eventDate).slice(0,10),last=rawLast<first?first:rawLast;
 if(key<first||key>last)return null;
 if(key===first)return "start";
 return key===last?"ends":"continues";
}
export function calendarDayIsClosed(key:string,closedDates:readonly string[],closedWeekdays:readonly number[]){
 const date=new Date(key+"T12:00:00Z");
 return closedDates.includes(key)||closedWeekdays.includes(date.getUTCDay());
}

// A delivery and its collection are different scheduled movements, even on the same date.
export type RentalJobFilter="all"|"delivery"|"pickup"|"collection";
export function rentalCalendarMovements(order:RentalDateRange&{deliveryType:string},key:string){
 const start=order.eventDate.slice(0,10),rawEnd=(order.eventEndDate||order.eventDate).slice(0,10),end=rawEnd<start?start:rawEnd;
 const counter=order.deliveryType==="pickup";
 return {delivery:!counter&&key===start,collection:!counter&&key===end,pickup:counter&&(key===start||key===end),ongoing:key>start&&key<end};
}
export function matchesRentalJob(order:RentalDateRange&{deliveryType:string},key:string,filter:RentalJobFilter){
 const movements=rentalCalendarMovements(order,key);
 return filter==="all"?rentalCalendarPhase(order,key)!==null:movements[filter];
}
