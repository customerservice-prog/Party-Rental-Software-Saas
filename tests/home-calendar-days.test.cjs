const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),ts=require('typescript');
const read=p=>fs.readFileSync(path.join(__dirname,'..',p),'utf8'),mod={exports:{}};
new Function('exports',ts.transpileModule(read('lib/homeCalendarDays.ts'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText)(mod.exports);
const {rentalCalendarPhase,calendarDayIsClosed}=mod.exports;
test('multi-day rental spans are distinct from initial delivery and cross month/year boundaries',()=>{const order={eventDate:'2026-12-30T00:00:00Z',eventEndDate:'2027-01-02T00:00:00Z'};assert.equal(rentalCalendarPhase(order,'2026-12-29'),null);assert.equal(rentalCalendarPhase(order,'2026-12-30'),'start');assert.equal(rentalCalendarPhase(order,'2027-01-01'),'continues');assert.equal(rentalCalendarPhase(order,'2027-01-02'),'ends');assert.equal(rentalCalendarPhase(order,'2027-01-03'),null);assert.equal(rentalCalendarPhase({...order,eventEndDate:null},'2026-12-31'),null)});
test('closed dates and weekly closed days are applied using calendar dates',()=>{assert.equal(calendarDayIsClosed('2026-12-06',[],[0]),true);assert.equal(calendarDayIsClosed('2026-12-07',['2026-12-07'],[]),true);assert.equal(calendarDayIsClosed('2026-12-08',[],[0]),false)});
test('dashboard calendar reads overlapping orders and tenant closed dates, not only orders beginning this month',()=>{const home=read('app/dashboard/page.tsx'),calendar=read('app/dashboard/HomeCalendar.tsx');assert.match(home,/eventEndDate:\{gte:dates.monthStart\}/);assert.match(home,/prisma.closedDate.findMany\(\{where:\{organizationId:org.id/);assert.match(calendar,/rentalCalendarPhase\(order,selectedKey\)/);assert.match(calendar,/booked&&due>0.01/);assert.match(calendar,/tenantToolVisible\("\/dashboard\/orders\/new",access\)/)});

test('Friendly-style scheduled movements distinguish drop-off, event collection and customer counter days',()=>{
 const {rentalCalendarMovements,matchesRentalJob}=mod.exports;
 const rental={eventDate:'2026-12-30T00:00:00Z',eventEndDate:'2027-01-02T00:00:00Z',deliveryType:'delivery'};
 assert.deepEqual(rentalCalendarMovements(rental,'2026-12-30'),{delivery:true,collection:false,pickup:false,ongoing:false});
 assert.equal(matchesRentalJob(rental,'2027-01-01','delivery'),false);assert.equal(matchesRentalJob(rental,'2027-01-01','all'),true);assert.equal(matchesRentalJob(rental,'2027-01-02','collection'),true);
 const counter={...rental,deliveryType:'pickup'};assert.equal(matchesRentalJob(counter,'2026-12-30','pickup'),true);assert.equal(matchesRentalJob(counter,'2027-01-02','pickup'),true);assert.equal(matchesRentalJob(counter,'2027-01-01','pickup'),false);
 const same={...rental,eventEndDate:null};assert.equal(matchesRentalJob(same,'2026-12-30','delivery'),true);assert.equal(matchesRentalJob(same,'2026-12-30','collection'),true);
});

test('driver calendar filters same-day delivery and pickup independently, excluding counter and unavailable drivers',()=>{
 const {rentalCalendarMovements,filterAssignedDriverMovements}=mod.exports;
 const order={eventDate:'2026-12-10T00:00:00Z',eventEndDate:null,deliveryType:'delivery'};
 const m=rentalCalendarMovements(order,'2026-12-10');
 const filter=(driver,drop='drop',pickup='collect')=>filterAssignedDriverMovements(m,drop,pickup,driver);
 assert.deepEqual(filter('all'),m);
 assert.deepEqual(filter('drop'),{delivery:true,collection:false,pickup:false,ongoing:false});
 assert.deepEqual(filter('collect'),{delivery:false,collection:true,pickup:false,ongoing:false});
 assert.deepEqual(filter('drop','drop','drop'),m);
 assert.deepEqual(filter('__unavailable'),{delivery:false,collection:false,pickup:false,ongoing:false});
 assert.deepEqual(filter('foreign'),{delivery:false,collection:false,pickup:false,ongoing:false});
 assert.equal(filterAssignedDriverMovements(rentalCalendarMovements({...order,deliveryType:'pickup'},'2026-12-10'),'drop',null,'drop').pickup,false);
 assert.equal(filter('drop',null,'collect').delivery,false);
});
