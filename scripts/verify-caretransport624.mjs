import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import vm from 'node:vm';
const read=name=>readFileSync(new URL('../src/modules/'+name+'.js',import.meta.url),'utf8');
const api=read('api');
const direct=api.slice(api.indexOf('      var SUPABASE_DIRECT_FUNCTIONS='),api.indexOf('      function callLegacyApi('));
const generation='apiCareExplainV624',status='apiCareAIStatusV624';
function setup(){
  const sent=[];
  const c=vm.createContext({Promise,setTimeout,clearTimeout,window:{crypto:{randomUUID:()=> 'fake-action'}},SUPABASE_READ_ROLLOUT:true,SUPABASE_PRIMARY_WRITE_CUTOVER:true,SUPABASE_DIRECT_ROLLOUT:true,
    ensureSupabaseSession:async()=> 'fake-direct',
    supabaseRequest:async (req,timeout)=>{sent.push({req,timeout});if(c.error)throw c.error;return {ok:true,data:{remaining:1}};},
    callLegacyApi:()=>assert.fail('legacy'),callSupabaseLegacyApi:()=>assert.fail('legacy fallback')});
  vm.runInContext(direct,c);
  return {c,sent};
}
test('after birth both routes are direct-only and strip the older app token',async()=>{
  const {c,sent}=setup();
  await c.callApi(status,['fixture-old'],9000);
  const selection={confirmed:true,id:'synthetic',metric:'milk'};
  await c.callApi(generation,['fixture-old',selection],30000);
  assert.deepEqual(JSON.parse(JSON.stringify(sent)),[status,generation].map((fn,i)=>({req:{op:'direct_call',token:'fake-direct',fn,args:i?[selection]:[],requestId:'fake-action'},timeout:i?30000:9000})));
  assert.ok(!JSON.stringify(sent).includes('fixture-old'));
});
test('a timeout, disconnected network or server error cannot replay a paid explanation',async()=>{
  for(const reason of ['abort','gateway','network','fetch','format']){
    const {c,sent}=setup();c.error=Object.assign(Error(reason),{code:'SERVER'});
    await assert.rejects(c.callApi(generation,['old',{}]));
    assert.equal(sent.length,1);
  }
  assert.ok(!api.match(/var SUPABASE_READ_OPS=[^;]*direct_call/));
});
test('no outbound request on unsupported release or disabled direct connection',async()=>{
  for(const flag of ['SUPABASE_PRIMARY_WRITE_CUTOVER','SUPABASE_DIRECT_ROLLOUT','allowlist']){
    for(const name of [generation,status]){
      const {c,sent}=setup();if(flag==='allowlist')delete c.SUPABASE_DIRECT_FUNCTIONS[name];else c[flag]=false;
      await assert.rejects(c.callApi(name,['old',{}]),/AI/);assert.equal(sent.length,0);
    }
  }
});
test('only the dedicated consent view may request postnatal explanations',()=>{
  for(const mod of ['nursery','carepanel','growth','life','duo','fetalreport','year','outbox']){
    assert.doesNotMatch(read(mod),/apiCareExplainV624|apiCareAIStatusV624|api\.openai\.com/);
  }
  const ui=read('careai');
  assert.doesNotMatch(ui,/api\.openai|localStorage|sessionStorage|innerHTML|console\.|\.insertAdjacentHTML|\.submit\(/);
  assert.equal(ui.split("callApi('apiCareExplainV624'").length,2);
});
test('revision supplied to consent is from the completed page set, including restart',async()=>{
  const page=(id,revision,more,total=1)=>({posts:[{id,body:'08:00 · 5kg',recordDate:'2025-03-01',title:'[육아] 성장'}],total,hasMore:more,nextOffset:1,revision});
  const pages=[page('a','r1',true,2),page('b','r2',false,2),page('c','r3',false)];
  const job={}, c=vm.createContext({pagedRequest:async()=>pages.shift()});
  vm.runInContext(read('carepanel'),c);
  const rows=await c.carePages623({query:'[육아] 성장',from:'2025-01-01',to:'2025-05-03'},()=>true,job);
  assert.equal(job.revision,'r3');assert.equal(rows.length,1);assert.equal(rows[0].id,'c');
});
