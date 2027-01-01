import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import vm from 'node:vm';
const read=name=>readFileSync(new URL('../src/modules/'+name+'.js',import.meta.url),'utf8');
const api=read('api');
const direct=api.slice(api.indexOf('      var SUPABASE_DIRECT_FUNCTIONS='),api.indexOf('      function callLegacyApi('));
const report='apiGrowthReportV628';
function setup(){
  const sent=[];
  const c=vm.createContext({Promise,setTimeout,clearTimeout,window:{crypto:{randomUUID:()=> 'fake-action'}},SUPABASE_READ_ROLLOUT:true,SUPABASE_PRIMARY_WRITE_CUTOVER:true,SUPABASE_DIRECT_ROLLOUT:true,
    ensureSupabaseSession:async()=> 'fake-direct',
    supabaseRequest:async (req,timeout)=>{sent.push({req,timeout});if(c.error)throw c.error;return {ok:true,data:{remaining:1}};},
    callLegacyApi:()=>assert.fail('legacy'),callSupabaseLegacyApi:()=>assert.fail('legacy fallback')});
  vm.runInContext(direct,c);
  return {c,sent};
}
test('report reads send the period and anchor but strip the older app token',async()=>{
  for(const mode of ['week','month','overall']){
    const {c,sent}=setup(),period={mode,anchor:''};
    await c.callApi(report,['fixture-old',period],24000);
    assert.deepEqual(JSON.parse(JSON.stringify(sent)),[{req:{op:'direct_call',token:'fake-direct',fn:report,args:[period],requestId:'fake-action'},timeout:24000}]);
    assert.ok(!JSON.stringify(sent).includes('fixture-old'));
  }
});
test('report timeouts, disconnected networks and server errors do not retry or fall back',async()=>{
  for(const reason of ['abort','gateway','network','fetch','format']){
    const {c,sent}=setup();c.error=Object.assign(Error(reason),{code:'SERVER'});
    await assert.rejects(c.callApi(report,['old',{mode:'week',anchor:''}]),new RegExp(reason));
    assert.equal(sent.length,1);
  }
  assert.doesNotMatch(api,/var SUPABASE_READ_OPS=[^;]*direct_call/);
});
test('no report request on unsupported release or disabled direct connection',async()=>{
  for(const flag of ['SUPABASE_PRIMARY_WRITE_CUTOVER','SUPABASE_DIRECT_ROLLOUT','allowlist']){
    const {c,sent}=setup();if(flag==='allowlist')delete c.SUPABASE_DIRECT_FUNCTIONS[report];else c[flag]=false;
    await assert.rejects(c.callApi(report,['old',{}]),/성장 보고서/);assert.equal(sent.length,0);
  }
});
test('both generations of retired growth explanations fail locally in direct and fallback modes',async()=>{
  for(const fn of ['apiGrowthExplainV628','apiGrowthExplainV630']){
    for(const direct of [false,true])for(const read of [false,true])for(const primary of [false,true]){
      const {c,sent}=setup();
      c.SUPABASE_DIRECT_ROLLOUT=direct;c.SUPABASE_READ_ROLLOUT=read;c.SUPABASE_PRIMARY_WRITE_CUTOVER=primary;
      assert.equal(c.SUPABASE_DIRECT_FUNCTIONS[fn],undefined);
      c.ensureSupabaseSession=()=>assert.fail('unexpected session exchange');
      for(const stale of [false,true]){
        if(stale)c.SUPABASE_DIRECT_FUNCTIONS[fn]=true;
        await assert.rejects(c.callApi(fn,['fixture-old',{confirmed:true,metric:'milk'}],24000),/종료/);
      }
      assert.equal(sent.length,0);
    }
  }
});
test('growth report has only the read route, never consent or explanation calls',()=>{
  const src=read('growthreport');
  assert.match(src,/apiGrowthReportV628/);
  assert.doesNotMatch(src,/apiGrowthExplainV|api\.openai\.com|reportSend628|reportConfirm628/);
});
