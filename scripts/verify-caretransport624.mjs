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
test('retired care status and explanation calls are rejected before login, even with a stale allowlist',async()=>{
  for(const primary of [true,false])for(const rollout of [true,false])for(const read of [true,false]){
    const {c,sent}=setup();
    c.SUPABASE_PRIMARY_WRITE_CUTOVER=primary;c.SUPABASE_DIRECT_ROLLOUT=rollout;c.SUPABASE_READ_ROLLOUT=read;
    c.ensureSupabaseSession=()=>assert.fail('no session exchange');
    for(const fn of [status,generation]){
      assert.equal(c.SUPABASE_DIRECT_FUNCTIONS[fn],undefined);
      for(const stale of [false,true]){
        if(stale)c.SUPABASE_DIRECT_FUNCTIONS[fn]=true;
        await assert.rejects(c.callApi(fn,['old',{confirmed:true,metric:'milk'}],9000),/종료/);
      }
    }
    assert.equal(sent.length,0);
  }
  assert.doesNotMatch(api,/var SUPABASE_READ_OPS=[^;]*direct_call/);
});
test('a care series request contains the mode only, with no automatic replay',async()=>{
  for(const reason of ['abort','gateway','network','fetch','format']){
    const {c,sent}=setup();c.error=Object.assign(Error(reason),{code:'SERVER'});
    await assert.rejects(c.callApi('apiCareSeriesV648',['obsolete','growth'],24000),new RegExp(reason));
    assert.equal(sent.length,1);
    assert.deepEqual([...sent[0].req.args],['growth']);assert.equal(sent[0].timeout,24000);
    assert.ok(!JSON.stringify(sent).includes('obsolete'));
  }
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
test('a single conflict retry uses the completed measurement revision',async()=>{
  const job={mode:'growth',birth:'2025-01-01',end:'2025-05-03'},state={session:{token:'fixture'}};
  let count=0;
  const c=vm.createContext({state,unwrap:r=>r,callApi:async(name,args)=>{
    assert.equal(name,'apiCareSeriesV648');assert.deepEqual([...args],['fixture','growth']);
    if(!count++)throw Object.assign(Error('changed'),{code:'CONFLICT'});
    return {mode:job.mode,birth:job.birth,asOf:job.end,revision:'r3',total:1,rows:[['2025-03-01',0,'08:00 · 5kg']]};
  }});
  vm.runInContext(read('carepanel'),c);
  const rows=await c.carePages623({from:job.birth,to:job.end},()=>true,job);
  assert.equal(job.revision,'r3');assert.equal(rows.length,1);assert.equal(rows[0].body,'08:00 · 5kg');assert.equal(count,2);
});
