// Synthetic subscriptions only. No browser permissions or API requests.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import vm from 'node:vm';

const push=readFileSync(new URL('../src/modules/push.js',import.meta.url),'utf8');
const page=readFileSync(new URL('../src/index.template.html',import.meta.url),'utf8');
function mock(){
  const map=new Map(),nodes={},requests=[];
  const el=id=>nodes[id]??={hidden:false,checked:false,classList:{toggle(name,value){nodes[id].hidden=value;}}};
  const state={session:{token:'synthetic',id:'one'}};
  const channel={endpoint:'fixture',toJSON:()=>({keys:{}}),unsubscribe:async()=>true};
  const manager={getSubscription:async()=>channel,subscribe:async()=>channel};
  const permission={permission:'granted',requests:0,async requestPermission(){this.requests++;return this.permission;}};
  const c=vm.createContext({
    navigator:{serviceWorker:{ready:Promise.resolve({pushManager:manager})},onLine:true,userAgent:'fixture'},
    Notification:permission,state,window:{},el,setTimeout,clearTimeout,currentUserId:()=>state.session?.id,isPushSupported:()=>true,
    VAPID_PUBLIC_KEY:'',urlBase64ToUint8Array:()=>[],
    storageSet:(key,value)=>map.set(key,value),storageRemove:key=>map.delete(key),storageGet:key=>map.get(key),
    text:(el,label)=>el.text=label,hide:el=>el.hidden=true,show:el=>el.hidden=false,toast:()=>{},unwrap:v=>v,
    saveNotifyPrefs(p){map.set(state.session.id,JSON.parse(JSON.stringify(p)));},
    callApi:async(name,args)=>{requests.push({name,body:args[1]});if(c.failure)throw {code:c.failure};return {ok:true};}
  });
  vm.runInContext(push,c);
  map.set('ilkong_push_user','one');
  return {c,state,permission,el,requests,map,manager};
}
test('push feedback and retry stay before app-only controls',()=>{
  const order=['이 기기로 받을 알림','id="pushStatus"','id="notifyHidePreview"','id="notifyQuiet"','받을 알림 종류','id="notifyPost"','id="notifyReaction"','id="retryNotify"','id="notifyStatus"','앱 안에 표시할 소식','id="showHandover"','data-changes="HEALTH_LOG"'];
  let last=-1;
  for(const term of order){const i=page.indexOf(term);assert.ok(i>last,term);last=i;}
});
test('permission denied permits local choice without contacting server or requesting permission',async()=>{
  const {permission,c,el,requests,map}=mock();permission.permission='denied';
  el('notifyComment').checked=true;
  await c.collectNotifyPrefs();
  assert.equal(map.get('one').comment,true);
  assert.match(el('pushStatus').text,/차단/);
  assert.match(el('notifyStatus').text,/기기에만/);
  assert.ok(el('retryNotify').hidden&&el('enablePushBtn').hidden);
  assert.equal(requests.length+permission.requests,0);
});
test('unsupported browser keeps notification controls and local preferences independent',async()=>{
  const {c,el,requests}=mock();c.isPushSupported=()=>false;
  await c.collectNotifyPrefs();
  assert.match(el('pushStatus').text,/지원하지/);assert.match(el('notifyStatus').text,/기기에만/);
  assert.equal(requests.length,0);
});
test('no local subscription requires explicit connection and never submits earlier changes',async()=>{
  const {c,manager,el,requests}=mock();manager.getSubscription=async()=>null;
  await c.collectNotifyPrefs();
  assert.equal(requests.length,0);assert.match(el('pushStatus').text,/꺼짐/);
  assert.equal(el('enablePushBtn').hidden,false);assert.equal(el('retryNotify').hidden,true);
});
test('offline selection retries saved flags only, keeps preview warning, never transfers an endpoint',async()=>{
  const {c,el,requests,map}=mock();c.navigator.onLine=false;
  el('notifyHidePreview').checked=true;el('notifyComment').checked=true;
  await c.collectNotifyPrefs();assert.equal(requests.length,0);
  assert.match(el('notifyStatus').text,/오프라인.*내용이 보일 수 있어/);
  assert.equal(el('retryNotify').hidden,false);assert.equal(el('testPushBtn').hidden,true);
  c.navigator.onLine=true;
  await c.collectNotifyPrefs({currentTarget:el('retryNotify')});
  const {name,body}=requests[0];assert.equal(name,'apiSubscribePush');
  assert.equal(body.onlyUpdatePrefs,true);assert.ok(!('keys' in body));
  assert.equal(body.prefs.hidePreview,true);assert.equal(body.prefs.comment,true);assert.equal(body.prefs.reaction,false);
  assert.equal(map.has('ilkong_push_pending_one'),false);
  assert.equal(el('retryNotify').hidden,true);assert.match(el('notifyStatus').text,/서버에 설정을 반영/);
});
test('missing server subscription prompts reconnection instead of registering implicitly',async()=>{
  const {c,requests,el}=mock();c.failure='CONFLICT';
  await c.collectNotifyPrefs();await c.collectNotifyPrefs();
  assert.equal(requests.length,1);assert.ok(requests[0].body.onlyUpdatePrefs);
  assert.equal(el('retryNotify').hidden,true);assert.match(el('pushStatus').text,/다시 연결/);
  assert.equal(el('enablePushBtn').hidden,false);
});
test('different user cannot silently take over the subscription via retry, nor turn it off from settings',async()=>{
  const {c,map,requests,el}=mock();map.set('ilkong_push_user','two');map.set('ilkong_push_pending_one','prefs');
  await c.collectNotifyPrefs({currentTarget:el('retryNotify')});
  await c.checkPushSubscriptionStatus();
  assert.equal(requests.length,0);assert.equal(map.get('ilkong_push_user'),'two');
  assert.equal(el('pushActiveTools').hidden,true);assert.equal(el('retryNotify').hidden,true);
  assert.match(el('pushStatus').text,/다른 계정/);
});
test('subscription changed while manager is loading cannot be rebound by preference write',async()=>{
  const {c,map,requests,manager}=mock();manager.getSubscription=async()=>{map.set('ilkong_push_user','two');return {endpoint:'fixture'};};
  await c.collectNotifyPrefs();assert.equal(requests.length,0);
});
test('a late status check cannot restore feedback after logout or user change',async()=>{
  for(const session of [null,{token:'other',id:'two'}]){
    const {c,state,el}=mock();
    const job=c.checkPushSubscriptionStatus();
    state.session=session;c.resetPush631();await job;
    assert.equal(el('pushStatus').text,'');assert.equal(el('notifyStatus').text,'');
    assert.ok(el('retryNotify').hidden&&el('pushActiveTools').hidden);
  }
});
test('server confirmation cannot hide a simultaneous device storage failure',async()=>{
  const {c,state,el}=mock();state.pushLocalError=true;
  await c.collectNotifyPrefs();
  assert.match(el('notifyStatus').text,/기기 저장 공간.*서버에 설정을 반영/);
});
test('revoked browser permission during setup gives an actionable local status',async()=>{
  const {c,permission,requests,el}=mock();permission.permission='denied';
  await c.enablePushNotifications();assert.equal(requests.length,0);
  assert.equal(el('enablePushBtn').hidden,true);assert.match(el('pushStatus').text,/권한/);
});

test('notification privacy, quiet hours and save warnings stay visible with groups closed',()=>{
  const panel=page.split('id="notifyPanel"')[1].split('id="exportPanel"')[0];
  const groups=[...panel.matchAll(/<details><summary>([^<]+)<\/summary>([^]*?)<\/details>/g)];
  assert.deepEqual(groups.map(g=>g[1]),['받을 알림 종류','앱 안에 표시할 소식']);
  assert.deepEqual([...groups[0][2].matchAll(/<input id="notify(\w+)" type="checkbox" checked>/g)].map(m=>m[1]),['Post','Care','Handover','Comment','Reaction']);
  assert.ok(groups[1][2].includes('id="showHandover"'));
  assert.equal(groups[1][2].split('data-changes=').length,4);
  const visible=panel.replace(/<details>[^]*?<\/details>/g,'');
  for(const name of ['pushStatus','notifyHidePreview','previewNote','notifyQuiet','retryNotify','notifyStatus'])assert.ok(visible.includes('id="'+name+'"'),name);
});
