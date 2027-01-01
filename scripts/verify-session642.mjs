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
    appendChild(btn){this.children.push(btn);},insertBefore(n,b){this.children.splice(this.children.indexOf(b),0,n);},get childElementCount(){return this.children.length;},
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

test('the inbox separates drafts from failed and automatic work and reuses the home labels',()=>{
  const {c,data,state,el}=fixture();
  data.set(c.outboxKey(),JSON.stringify([{kind:'comment',id:'two',content:'sample',error:'pending',postId:'mock'}]));
  data.set(c.careQueueKey(),JSON.stringify([care]));
  c.hasCheckinDraft=()=>true;c.openCheckin=()=>{};
  c.renderDraftInbox();const box=el('familyDraftList');
  assert.equal(c.queueStatusLabel(),'확인 필요 1건 · 자동 전송 대기 1건');
  assert.equal(box.children[0].textContent,c.queueStatusLabel()+'  ›');
  assert.equal(box.children[1].textContent,'내 초안 · 1건');
  assert.match(box.children[2].textContent,/오늘 한 줄/);
  state.careFlush={};c.renderDraftInbox();
  assert.match(box.children[0].textContent,/확인 필요 1건 · 전송 중 · 남은 1건/);
  data.clear();c.renderDraftInbox();
  assert.equal(box.children[0].textContent,'내 초안 · 1건');
  c.hasCheckinDraft=()=>false;c.renderDraftInbox();
  assert.equal(box.children.length,0);assert.match(box.textContent,/없어/);
});
test('settings keeps the newest pending version in this screen without replacing the current app',()=>{
  const hooks=app.slice(app.indexOf('var nextScreen647='),app.indexOf('window.__ilkongNetSignal='));
  const nodes={},notices=[];
  const c=vm.createContext({VERSION:'6.47.0',window:{},el:id=>nodes[id]??={},toast:msg=>notices.push(msg),text:(node,s)=>node.textContent=s});
  vm.runInContext(hooks,c);
  const update=c.window.__ilkongScreenUpdated;
  for(const v of ['6.47.0','6.9.99','5.999.1','not a version','7.01.0','6.47.1x',7,null])update(v);
  assert.equal(notices.length,0);
  for(const v of ['6.47.1','6.47.1','6.48.0','6.47.5','6.100.0','6.99.1'])update(v);
  assert.equal(c.VERSION,'6.47.0');
  assert.equal(notices.length,3);assert.match(nodes.update647.textContent,/v6\.100\.0/);
  assert.match(app,/text\(el\('settingsReleaseStamp'\),'실행 중 '\+releaseVersionLine\(\)\)/);
});
