import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import vm from 'node:vm';
const read=name=>readFileSync(new URL('../src/modules/'+name+'.js',import.meta.url),'utf8');
const api=read('api');
const direct=api.slice(api.indexOf('      var SUPABASE_DIRECT_FUNCTIONS='),api.indexOf('      function callLegacyApi('));
const generation='apiCareExplainV626',status='apiCareAIStatusV626';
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
    assert.doesNotMatch(read(mod),/apiCareExplainV626|apiCareAIStatusV626|api\.openai\.com/);
  }
  const ui=read('careai');
  assert.doesNotMatch(ui,/api\.openai|localStorage|sessionStorage|innerHTML|console\.|\.insertAdjacentHTML|\.submit\(/);
  assert.equal(ui.split("callApi('apiCareExplainV626'").length,2);
});
test('only direct transport can fetch care measurements, never the legacy adapter',async()=>{
  for(const flag of ['SUPABASE_PRIMARY_WRITE_CUTOVER','SUPABASE_DIRECT_ROLLOUT','allowlist','network','ok']){
    const {c,sent}=setup(),fn='apiCareSeriesV648';
    if(flag==='allowlist')delete c.SUPABASE_DIRECT_FUNCTIONS[fn];
    else if(flag==='network')c.error=Object.assign(Error('gateway'),{code:'SERVER'});
    else if(flag!=='ok')c[flag]=false;
    const req=c.callApi(fn,['obsolete','life'],24000);
    if(flag==='ok')await req;else await assert.rejects(req,flag==='network'?/gateway/:/성장/);
    assert.equal(sent.length,flag==='network'||flag==='ok'?1:0);
    if(sent.length)assert.deepEqual(JSON.parse(JSON.stringify(sent[0].req)),{op:'direct_call',token:'fake-direct',fn,args:['life'],requestId:'fake-action'});
  }
});
test('consent receives the completed snapshot revision after a conflict',async()=>{
  const job={mode:'growth',birth:'2025-01-01',end:'2025-05-03'},state={session:{token:'fixture'}};
  let count=0;
  const c=vm.createContext({state,unwrap:r=>r,callApi:async()=>{
    if(!count++)throw Object.assign(Error('changed'),{code:'CONFLICT'});
    return {mode:job.mode,birth:job.birth,asOf:job.end,revision:'r3',total:1,rows:[['2025-03-01',0,'08:00 · 5kg']]};
  }});
  vm.runInContext(read('carepanel'),c);
  const rows=await c.carePages623({from:job.birth,to:job.end},()=>true,job);
  assert.equal(job.revision,'r3');assert.equal(rows.length,1);assert.equal(rows[0].body,'08:00 · 5kg');assert.equal(count,2);
});
