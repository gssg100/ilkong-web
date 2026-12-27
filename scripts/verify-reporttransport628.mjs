import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import vm from 'node:vm';
const read=name=>readFileSync(new URL('../src/modules/'+name+'.js',import.meta.url),'utf8');
const api=read('api');
const direct=api.slice(api.indexOf('      var SUPABASE_DIRECT_FUNCTIONS='),api.indexOf('      function callLegacyApi('));
const generation='apiGrowthExplainV630',status='apiGrowthReportV628';
function setup(){
  const sent=[];
  const c=vm.createContext({Promise,setTimeout,clearTimeout,window:{crypto:{randomUUID:()=> 'fake-action'}},SUPABASE_READ_ROLLOUT:true,SUPABASE_PRIMARY_WRITE_CUTOVER:true,SUPABASE_DIRECT_ROLLOUT:true,
    ensureSupabaseSession:async()=> 'fake-direct',
    supabaseRequest:async (req,timeout)=>{sent.push({req,timeout});if(c.error)throw c.error;return {ok:true,data:{remaining:1}};},
    callLegacyApi:()=>assert.fail('legacy'),callSupabaseLegacyApi:()=>assert.fail('legacy fallback')});
  vm.runInContext(direct,c);
  return {c,sent};
}
test('report and explanation routes are direct-only and strip the older app token',async()=>{
  const {c,sent}=setup();
  await c.callApi(status,['fixture-old'],9000);
  const selection={confirmed:true,id:'synthetic',metric:'milk'};
  await c.callApi(generation,['fixture-old',selection],30000);
  assert.deepEqual(JSON.parse(JSON.stringify(sent)),[status,generation].map((fn,i)=>({req:{op:'direct_call',token:'fake-direct',fn,args:i?[selection]:[],requestId:'fake-action'},timeout:i?30000:9000})));
  assert.ok(!JSON.stringify(sent).includes('fixture-old'));
});
test('report timeout, disconnected network or server error cannot replay a paid explanation',async()=>{
  for(const reason of ['abort','gateway','network','fetch','format']){
    const {c,sent}=setup();c.error=Object.assign(Error(reason),{code:'SERVER'});
    await assert.rejects(c.callApi(generation,['old',{}]));
    assert.equal(sent.length,1);
  }
  assert.ok(!api.match(/var SUPABASE_READ_OPS=[^;]*direct_call/));
});
test('no report request on unsupported release or disabled direct connection',async()=>{
  for(const flag of ['SUPABASE_PRIMARY_WRITE_CUTOVER','SUPABASE_DIRECT_ROLLOUT','allowlist']){
    for(const name of [generation,status]){
      const {c,sent}=setup();if(flag==='allowlist')delete c.SUPABASE_DIRECT_FUNCTIONS[name];else c[flag]=false;
      await assert.rejects(c.callApi(name,['old',{}]),/성장 보고서/);assert.equal(sent.length,0);
    }
  }
});

test('growth report previews never retry on transient network failure',async()=>{
  const {c,sent}=setup();c.error=new Error('network failure');
  await assert.rejects(c.callApi(status,['fixture-old',{mode:'week',anchor:''}],24000));
  assert.equal(sent.length,1);
});
test('report explanation uses a single consent surface',()=>{
  for(const name of ['duo','aiguide','careai','fetalreport','nursery','year']){
    assert.doesNotMatch(read(name),/apiGrowthExplainV(?:628|630)|api\.openai\.com/);
  }
  assert.equal(read('growthreport').split('apiGrowthExplainV630').length,2);
});

test('previous generation route stays isolated and never falls back',async()=>{
  const {c,sent}=setup();c.error=new Error('network failure');
  await assert.rejects(c.callApi('apiGrowthExplainV628',['fixture-old',{}],24000));
  assert.equal(sent.length,1);
  assert.equal(sent[0].req.fn,'apiGrowthExplainV628');
});
