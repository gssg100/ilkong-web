import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import vm from 'node:vm';

const file=name=>readFileSync(new URL('../src/'+name+'.js',import.meta.url),'utf8');
const app=file('app');
const source=['settings','nursery','outbox'].map(name=>file('modules/'+name)).join('\n');
const api=file('modules/api');
const send=api.slice(api.indexOf('function supabaseSend('),api.indexOf('function ensureSupabaseSession('));
const change=app.match(/^      function changePinAction\(\)\{[^]*?^      }/m)[0];
const read=app.match(/^      function storageGet\(.*$/m)[0];

test('only an explicit PIN rejection during a PIN change preserves the current login on HTTP 401',async()=>{
  for(const [status,payload,keep] of [
    [401,{ok:false,code:'PIN',error:'번호를 확인해 줘.'},true],
    [401,{ok:false,code:'AUTH'},false],[401,{code:'PIN'},false],
    [401,null,false],[500,{ok:false,code:'SERVER'},false]
  ]){
    const state={session:{token:'virtual'}},fields={};
    const el=id=>fields[id]??={value:id==='pinCurrent'?'2'.repeat(5):'3'.repeat(5)};
    let calls=0;
    const c=vm.createContext({window:{},state,SUPABASE_PUBLIC_KEY:'',pinChangeBusy:false,
      el,text:(obj,t)=>obj.textContent=t,unwrap:v=>v,isRequestTimeoutError:()=>false,
      fetch:async()=>{calls++;return {ok:false,status,json:async()=>payload};},
      callApi:fn=>c.supabaseSend('mock',{op:'direct_call',fn,token:'virtual'}),
      clearSession:async()=>{state.session=null;},stopAutoRefresh(){},resetAppStateForLogout(){},
      hide(){},show(){},setLoginStatus(){},errorMessage:e=>e.message});
    vm.runInContext(send+'\n'+change,c);
    c.changePinAction();
    await new Promise(resolve=>setImmediate(resolve));
    assert.equal(calls,1);
    assert.equal(Boolean(state.session),keep);
    assert.equal(c.pinChangeBusy,false);
    if(keep){
      assert.equal(el('pinChangeStatus').textContent,payload.error);
      await assert.rejects(c.supabaseSend('mock',{op:'direct_call',fn:'other',token:'virtual'}),{code:'AUTH'});
    }
  }
});

function fixture(){
  const data=new Map(),nodes={};
  const state={session:{user:{id:'A'}},images:[]};
  const el=id=>nodes[id]??={replaceChildren(){this.children=[];this.textContent='';},
    appendChild(btn){this.children.push(btn);},get childElementCount(){return this.children.length;},
    focus(){this.focused=true;},scrollIntoView(){this.scrolled=true;},classList:{contains:()=>false}};
  const c=vm.createContext({state,currentUserId:()=>state.session.user.id,
    window:{localStorage:{getItem:key=>data.get(key)??null}},el,document:{createElement:()=>({})},
    text:(obj,t)=>obj.textContent=t,releaseVersionLine:()=>'',backupStatusKey:()=>'',draftKey:()=>'',checkinDraftKey:()=>'',
    storageSet:(k,v)=>!!data.set(k,v),removeDeviceDraft:k=>data.delete(k),
    showThreadDrafts(){},readPrep(){},openTripSheet(){},hasComposerContent:()=>false,hasCheckinDraft:()=>false,
    planEditor:{},familyDraftKey:k=>'draft-'+k});
  vm.runInContext(read+'\n'+source,c);
  c.closeSettingsInner=()=>{};c.renderOutbox=()=>{};
  return {c,data,state,el};
}
const care={id:'one',payload:{requestId:'one',title:'[육아] 수유'}};
test('both inboxes show the same count, navigate to the queue and ignore an old account button',()=>{
  const {c,data,state,el}=fixture();
  data.set(c.outboxKey(),JSON.stringify([{kind:'comment',id:'two',content:'가상 댓글',postId:'mock',earlier:[]}]));
  for(const n of [1,2]){
    if(n===2)data.set(c.careQueueKey(),JSON.stringify([care]));
    c.renderOperationalHealth();c.renderDraftInbox();
    const inbox=el('familyDraftList'),label='전송 대기 '+n+'건';
    assert.ok(el('healthDetail').textContent.includes(label));
    assert.doesNotMatch(el('healthDetail').textContent,/임시저장 없음/);
    assert.equal(inbox.children.length,1);
    assert.ok(inbox.children[0].textContent.includes(label));
  }
  const btn=el('familyDraftList').children[0],box=el('sharedQueue');
  btn.onclick();assert.ok(box.open&&box.scrolled&&el('queueTitle').focused);
  box.open=false;state.session.user.id='B';btn.onclick();assert.equal(box.open,false);
  c.renderDraftInbox();assert.equal(el('familyDraftList').childElementCount,0);
});
test('damaged care lists keep their raw value including valid siblings',()=>{
  const {c,data}=fixture(),key=c.careQueueKey();
  for(const raw of ['{','','null','{}',JSON.stringify([care,{id:'broken'}])]){
    data.set(key,raw);
    assert.equal(c.careQueueDamaged(),true);
    assert.match(c.queueStatusLabel(),/돌봄 대기 목록 확인 필요/);
    assert.equal(c.queueCare({requestId:'two',title:'[육아] 수면'},{}),false);
    assert.equal(c.patchCareRow(key,'one',null),false);
    assert.equal(c.writeCareQueue(key,[care]),false);
    assert.equal(data.get(key),raw);
  }
  data.delete(key);
  assert.equal(c.queueCare(care.payload,{}),true);
  assert.equal(c.readCareQueue().length,1);
});
test('unreadable storage is not treated as an empty list on the next write',()=>{
  const {c,data}=fixture();
  c.window.localStorage.getItem=()=>{throw Error('temporary read failure');};
  assert.equal(c.queueCare(care.payload,{}),false);
  assert.equal(c.storeWaiting({kind:'comment',id:'two',content:'x'}),false);
  assert.match(c.queueStatusLabel(),/일반·돌봄 대기 목록 확인 필요/);
  assert.equal(data.size,0);
});
