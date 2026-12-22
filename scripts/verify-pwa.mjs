import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import vm from 'node:vm';

function fixture() {
  const nodes = new Map(), store = new Map(), calls = [];
  const el = id => {
    if (!nodes.has(id)) nodes.set(id, { hidden:false, classList:{toggle(_,off){nodes.get(id).hidden=off;}} });
    return nodes.get(id);
  };
  const subscription = {endpoint:'mock', toJSON:()=>({keys:{}}), unsubscribe:async()=>false};
  const ctx = vm.createContext({
    state:{session:{token:'X'},home:{}}, navigator:{serviceWorker:{ready:Promise.resolve({pushManager:{getSubscription:async()=>subscription}})}},
    Notification:{permission:'granted',requestPermission:async()=>'granted'}, window:{},
    setTimeout,clearTimeout, el, currentUserId:()=> 'one', isPushSupported:()=>true,
    storageGet:key=>store.get(key),storageSet:(key,val)=>store.set(key,val),storageRemove:key=>store.delete(key),
    text:(node,value)=>{node.text=value;},show:node=>{node.hidden=false;},hide:node=>{node.hidden=true;},
    callApi:async function(name){calls.push(name);throw Error('offline');},
    notifyPrefs:()=>({comment:true}),saveNotifyPrefs(){},toast(){},unwrap:v=>v,errorMessage:e=>e.message,
    history:{state:null,replaceState(){}},location:{hash:''},URLSearchParams,
    overlayOpen:()=>false,feedInputIsActive:()=>false,openDiscussion:(...args)=>calls.push(args)
  });
  for (const mod of ['push','reactions']) vm.runInContext(readFileSync(new URL('../src/modules/'+mod+'.js',import.meta.url),'utf8'),ctx);
  return {ctx,calls,el};
}

test('web push remembers a failed registration even when the browser has a subscription',async()=>{
  const {ctx,el}=fixture();
  await ctx.enablePushNotifications();
  ctx.state.pushIssue='';
  await ctx.checkPushSubscriptionStatus();
  assert.equal(el('enablePushBtn').hidden,false);
  assert.equal(el('testPushBtn').hidden,true);
  assert.match(el('pushStatus').text,/다시 연결/);
});

test('rejected unsubscribe does not remove the server subscription',async()=>{
  const {ctx,calls,el}=fixture();
  await ctx.disablePushNotifications();
  assert.equal(calls.length,0);
  assert.match(el('pushStatus').text,/끄지 못했어/);
});

test('a queued notification survives closing an editor and is consumed once',()=>{
  const {ctx,calls}=fixture();
  ctx.state.pendingConversation='#conversation=demo&comment=c2';
  ctx.overlayOpen=()=>true;
  ctx.followReactionLink();
  assert.equal(calls.length,0);
  ctx.overlayOpen=()=>false;
  ctx.followReactionLink();
  ctx.followReactionLink();
  assert.deepEqual(calls,[['demo','c2']]);
});

test('Late notification writes cannot move to a second account',async()=>{
  const {ctx,calls}=fixture();
  const task=ctx.enablePushNotifications();
  ctx.state.session={token:'Y'};
  await task;
  assert.equal(calls.length,0);
});

test('preference sync failure survives reopening the screen and can be retried',async()=>{
  const {ctx,el}=fixture();
  await ctx.collectNotifyPrefs();
  ctx.state.pushIssue='';
  await ctx.checkPushSubscriptionStatus();
  assert.equal(el('retryNotify').hidden,false);
  assert.match(el('notifyStatus').text,/다시 저장/);
  ctx.callApi=async()=>({ok:true});
  await ctx.collectNotifyPrefs({currentTarget:el('retryNotify')});
  assert.equal(el('retryNotify').hidden,true);
});

test('privacy sync failure warns about visible content and retry keeps independent reaction settings',async()=>{
  const {ctx,el}=fixture();
  el('notifyHidePreview').checked=true;
  el('notifyComment').checked=true;
  el('notifyReaction').checked=false;
  await ctx.collectNotifyPrefs();
  assert.match(el('notifyStatus').text,/내용이 보일 수 있어/);
  let prefs;
  ctx.callApi=async(name,args)=>{prefs=args[1].prefs;return {ok:true};};
  await ctx.collectNotifyPrefs({currentTarget:el('retryNotify')});
  assert.equal(prefs.comment,true);assert.equal(prefs.reaction,false);assert.equal(prefs.hidePreview,true);
  assert.equal(el('retryNotify').hidden,true);
});
