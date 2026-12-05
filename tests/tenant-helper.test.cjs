const assert = require("node:assert/strict");
const { test } = require("node:test");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const ts = require("typescript");
const file = path.join(__dirname, "../lib/tenantHelper.ts");
const code = ts.transpileModule(fs.readFileSync(file,"utf8"), {
  compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}
}).outputText;
const mod = {exports:{}};
vm.runInThisContext("(function(module,exports){"+code+"\n})",{filename:file})(mod,mod.exports);
const {buildTenantHelper} = mod.exports;
const setup = [["Inventory",true],["Storefront",false],["First order",false],["Stripe",false],["Email",true],["SMS",false],["Custom domain",false]];
const issue = (id,target)=>({id,title:id,detail:"Review saved records",action:"Review",target});
test("helper reconciles real milestones and suggests the first incomplete core step",()=>{
  const result=buildTenantHelper("tenant-1",setup,[],false);
  assert.equal(result.completed,2);assert.equal(result.total,7);
  assert.equal(result.next.title,"Storefront");
  assert.equal(result.steps.find(step=>step.title==="Stripe").optional,true);
  assert.equal(result.steps.find(step=>step.title==="Email").recorded,true);
});
test("helper prioritizes suspension or unavailable owner over expired session and setup",()=>{
  for(const id of ["suspended","owner-access"]){
    const result=buildTenantHelper("tenant-1",setup,[issue(id,id==="suspended"?"account":"users")],true);
    assert.equal(result.next.title,id);
    assert.equal(result.next.link.href,id==="suspended"?"/admin/organizations/tenant-1":"#support-users");
  }
});
test("expired sessions point only to existing audited access controls",()=>{
  const result=buildTenantHelper("tenant-1",setup,[],true);
  assert.equal(result.next.title,"Reopen tenant support");
  assert.equal(result.next.link.href,"#support-access");
});
test("recorded communication and restriction issues appear before incomplete setup",()=>{
  const result=buildTenantHelper("tenant-1",setup,[issue("inventory","onboarding"),issue("blocked-bookings","notes")],false);
  assert.equal(result.next.title,"blocked-bookings");
  assert.equal(result.next.link.href,"#support-notes");
  assert.equal(result.issues.length,2);
});
test("optional setup is not a mandatory launch gate or a readiness guarantee",()=>{
  const steps=setup.map(([name,ready])=>[name,["Inventory","Storefront","First order"].includes(name)||ready]);
  const result=buildTenantHelper("tenant-1",steps,[],false);
  assert.equal(result.next.title,"Review tenant diagnostics");
  assert.match(result.next.detail,/not a launch certification/);
  assert.equal(result.completed,4);
});
test("helper links stay within the selected tenant or its own support workspace",()=>{
  const result=buildTenantHelper("tenant/one",setup,[issue("suspended","account")],false);
  assert.equal(result.next.link.href,"/admin/organizations/tenant%2Fone");
  assert.ok(result.links.some(link=>link.href==="/admin/organizations/tenant%2Fone/diagnostics"));
  assert.ok(result.links.every(link=>link.href.startsWith("/admin/organizations/tenant%2Fone")||link.href.startsWith("#support-")));
});
