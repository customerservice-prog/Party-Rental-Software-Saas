const assert = require("node:assert/strict");
const { test } = require("node:test");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const ts = require("typescript");
const file = path.join(__dirname, "../lib/tenantSupportHints.ts");
const code = ts.transpileModule(fs.readFileSync(file,"utf8"), {
  compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}
}).outputText;
const mod = {exports:{}};
vm.runInThisContext("(function(module,exports){"+code+"\n})",{filename:file})(mod,mod.exports);
const {getSupportHints} = mod.exports;
const owner = {role:"owner",isActive:true,forcePasswordReset:false};
const ready = {status:"active",users:[owner],website:{publishedAt:"2026-12-04T10:00:00Z"},emailConfigured:true,smsConfigured:true,_count:{items:5}};
const healthy = {failedMessages:0,blockedAttempts:0};
const ids = hints => hints.map(h => h.id);
test("healthy saved records produce no troubleshooting hints",()=>{
  assert.deepEqual(getSupportHints(ready,healthy),[]);
});
test("suspension and missing eligible owner are flagged, without requesting bypass",()=>{
  const hints=getSupportHints({...ready,status:"suspended",users:[{...owner,forcePasswordReset:true}]},healthy);
  assert.deepEqual(ids(hints),["suspended","owner-access"]);
  assert.equal(hints[0].target,"account");
  assert.match(hints[0].detail,/Do not bypass/);
  assert.match(hints[1].detail,/required password change/);
});
test("staff and disabled owners never count as eligible owners",()=>{
  const hints=getSupportHints({...ready,users:[{...owner,isActive:false},{...owner,role:"staff"}]},healthy);
  assert.deepEqual(ids(hints),["owner-access"]);
  assert.equal(hints[0].target,"users");
});
test("draft storefront and empty catalog are setup guidance, not automatic publication or inventory changes",()=>{
  const hints=getSupportHints({...ready,website:null,_count:{items:0}},healthy);
  assert.deepEqual(ids(hints),["inventory","storefront"]);
  assert.match(hints[0].detail,/Do not create guessed inventory/);
  assert.match(hints[1].detail,/may be intentional/);
});
test("actual failure and booking counts are reported without automatic retries or restrictions bypass",()=>{
  const hints=getSupportHints({...ready,emailConfigured:false},{failedMessages:3,blockedAttempts:2});
  assert.deepEqual(ids(hints),["messages","blocked-bookings"]);
  assert.match(hints[0].detail,/3 failed message/);
  assert.match(hints[0].detail,/does not prove a current outage/);
  assert.match(hints[1].detail,/2 Do Not Rent/);
  assert.match(hints[1].detail,/do not remove or bypass/);
});
test("missing optional provider configuration is not reported as a failure",()=>{
  const hints=getSupportHints({...ready,smsConfigured:false},healthy);
  assert.deepEqual(ids(hints),["communications"]);
  assert.match(hints[0].detail,/do not send a live test automatically/);
});
