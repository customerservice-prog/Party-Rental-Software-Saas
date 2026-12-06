const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');
const source = ts.transpileModule(fs.readFileSync(path.join(__dirname,'../app/api/tasks/route.ts'),'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;

function fixture({allowed=true}={}) {
  const tasks = [{id:'owned',organizationId:'a',title:'Follow up',isDone:false},{id:'foreign',organizationId:'b',title:'Other',isDone:false}];
  const customers = [{id:'c1',organizationId:'a'},{id:'c2',organizationId:'a'},{id:'c3',organizationId:'b'}];
  const orders = [{id:'o1',organizationId:'a',customerId:'c1'},{id:'o2',organizationId:'b',customerId:'c3'}];
  const audits=[], checks=[];
  const matches=(row,where)=>Object.entries(where).every(([k,v])=>row[k]===v);
  const db={
    customer:{findFirst:async({where})=>{assert.equal(where.organizationId,'a');return customers.find(x=>matches(x,where))||null;}},
    order:{findFirst:async({where})=>{assert.equal(where.organizationId,'a');return orders.find(x=>matches(x,where))||null;}},
    task:{
      findMany:async({where})=>{assert.equal(where.organizationId,'a');return tasks.filter(x=>matches(x,where));},
      findFirst:async({where})=>{assert.equal(where.organizationId,'a');return tasks.find(x=>matches(x,where))||null;},
      create:async({data})=>{assert.equal(data.organizationId,'a');const row={id:'new',...data};tasks.push(row);return row;},
      updateMany:async({where,data})=>{assert.equal(where.organizationId,'a');const row=tasks.find(x=>matches(x,where));if(!row)return{count:0};Object.assign(row,data);return{count:1};},
      deleteMany:async({where})=>{assert.equal(where.organizationId,'a');const i=tasks.findIndex(x=>matches(x,where));if(i<0)return{count:0};tasks.splice(i,1);return{count:1};},
    },
    auditLog:{create:async({data})=>{audits.push(data);}},
    $transaction:async(fn)=>fn(db),
  };
  const modules={
    'next/server':{NextResponse:{json:(body,init)=>({body,status:init?.status??200})}},
    '@/lib/tenant':{requireCurrentOrganization:async()=>({id:'a'})},
    '@/lib/authz':{requirePermission:async(org,code)=>{checks.push([org,code]);if(!allowed)throw Error('denied');return{id:'real-admin',effectiveUserId:'tenant-user'};},authzErrorResponse:()=>({status:403})},
    '@/lib/prisma':{prisma:db},
  };
  const mod={exports:{}};
  new Function('require','exports',source)(name=>{assert.ok(modules[name],name);return modules[name];},mod.exports);
  const req=(body,id)=>({json:async()=>body,url:'https://test.invalid/api/tasks'+(id?'?id='+id:'')});
  return {api:mod.exports,req,tasks,audits,checks};
}

test('all task endpoints require the existing orders.view permission, not just a staff session',async()=>{
 const {api,req,checks,audits,tasks}=fixture({allowed:false});
 for(const method of ['GET','POST','PATCH','DELETE'])assert.equal((await api[method](req({id:'owned',title:'x'},'owned'))).status,403);
 assert.deepEqual(checks,Array(4).fill(['a','orders.view']));
 assert.equal(tasks.length,2);assert.equal(audits.length,0);
});
test('task creation rejects foreign and mismatched links without creating or auditing a task',async()=>{
 const {api,req,tasks,audits}=fixture();
 for(const [body,status] of [[{customerId:'c3'},404],[{orderId:'o2'},404],[{customerId:'c2',orderId:'o1'},400],[{customerId:42},400],[{orderId:''},400],[{dueDate:'invalid'},400]])assert.equal((await api.POST(req({title:'Follow up',...body}))).status,status);
 assert.equal(tasks.length,2);assert.equal(audits.length,0);
});
test('valid task link, scoped update and deletion preserve actor attribution and reject foreign IDs',async()=>{
 const {api,req,tasks,audits}=fixture();
 assert.equal((await api.GET(req())).body.tasks.length,1);
 const created=await api.POST(req({title:' Follow up ',orderId:'o1',customerId:'c1'}));
 assert.equal(created.status,201);assert.equal(created.body.task.title,'Follow up');
 assert.equal((await api.PATCH(req({id:'foreign',isDone:true}))).status,404);
 assert.equal((await api.DELETE(req(null,'foreign'))).status,404);
 assert.equal((await api.PATCH(req({id:'new',isDone:true}))).body.task.isDone,true);
 assert.equal((await api.DELETE(req(null,'new'))).status,200);
 assert.equal(tasks.find(x=>x.id==='foreign').isDone,false);
 assert.deepEqual(audits.map(x=>[x.organizationId,x.performedBy,x.action]),[['a','real-admin','task.created'],['a','real-admin','task.updated'],['a','real-admin','task.deleted']]);
});
