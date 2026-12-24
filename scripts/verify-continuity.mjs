import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import vm from 'node:vm';

const read=file=>readFileSync(new URL('../src/modules/'+file+'.js',import.meta.url),'utf8');
const row=(id,kind='comment')=>({id,kind,postId:'p',parent:'',content:'fixture',earlier:[]});
function world(){
  const local=new Map(),photos=new Map(),calls=[];
  const c=vm.createContext({
    VERSION:'6.8.1',state:{session:{token:'t',user:{id:'A'}},engagementBusy:{}},navigator:{onLine:true},
    currentUserId:()=>c.state.session.user.id,storageGet:key=>local.get(key),
    storageSet:(key,value)=>!!local.set(key,value),removeDeviceDraft:key=>local.delete(key),
    idbSet:async(k,v)=>photos.set(k,structuredClone(v)),idbGet:async k=>structuredClone(photos.get(k)),idbRemove:async k=>photos.delete(k),
    unwrap:v=>v,updateEngagement(){},readCareQueue:()=>[],scheduleCareFlush(){},callApi:async(f,a)=>{calls.push([f,a]);return {};},
  });
  vm.runInContext(read('continuity')+read('outbox'),c);
  c.renderOutbox=()=>{};
  return {c,calls,local,photos};
}
test('queued comments use one stable id, survive a failed send, and remain scoped to their account',async()=>{
  const {c,calls}=world(),item=row('c');
  assert.ok(c.storeWaiting(item));assert.ok(c.storeWaiting(item));assert.equal(c.sharedWaiting().length,1);
  c.state.session.user.id='B';assert.equal(c.sharedWaiting().length,0);c.state.session.user.id='A';
  const original=c.callApi;
  c.callApi=async(f,a)=>{calls.push([f,a]);throw Error('lost response');};
  await assert.rejects(c.sendWaiting(item,'t'));
  assert.equal(c.sharedWaiting().length,1);
  c.callApi=original;await c.sendWaiting(c.sharedWaiting()[0],'t');
  assert.deepEqual(calls[0],calls[1]);assert.equal(c.sharedWaiting().length,0);
});
test('expired operation cannot remove a pending item after switching accounts',async()=>{
  const {c}=world();c.storeWaiting(row('c'));
  c.callApi=async()=>{c.state.session={user:{id:'B'},token:'b'};return {};};
  await assert.rejects(c.sendWaiting(row('c'),'t'));
  assert.equal(c.sharedWaiting().length,0);c.state.session.user.id='A';assert.equal(c.sharedWaiting().length,1);
});
test('photo queue retries from the first missing upload and never recreates the post',async()=>{
  const {c,calls,photos}=world();
  const entry={kind:'post',id:'save',payload:{requestId:'save',imageCount:2}};
  const key=c.photoQueueKey(c.outboxKey(),entry.id);
  photos.set(key,[{id:'a'},{id:'b'}]);c.storeWaiting(entry);
  let fail=true;
  c.callApi=async(f,a)=>{
    calls.push([f,a]);
    if(f==='apiStartPostV221')return {postId:'new'};
    if(f==='apiUploadPostImageV221'){
      if(a[2].order===1&&fail){fail=false;throw Error('offline');}
      return {imageId:'photo'+a[2].order};
    }
    return {};
  };
  await assert.rejects(c.sendWaiting(entry,'t'));
  assert.equal(c.sharedWaiting()[0].postId,'new');
  await c.sendWaiting(c.sharedWaiting()[0],'t');
  assert.equal(calls.filter(([f])=>f==='apiStartPostV221').length,1);
  assert.deepEqual(calls.filter(([f])=>f==='apiUploadPostImageV221').map(([,a])=>a[2].clientImageId),['a','b','b']);
  assert.equal(c.sharedWaiting().length,0);assert.equal(photos.size,0);
});
test('queue preserves corrupt storage and handles quota failures without confirming a save',()=>{
  const {c,local}=world();
  c.storageSet=()=>false;assert.equal(c.storeWaiting(row('c')),false);
  local.set(c.outboxKey(),'{');assert.equal(c.storeWaiting(row('d')),false);
  assert.equal(local.get(c.outboxKey()),'{');
});
test('diagnostics coalesce errors, ignore stale sessions, and never send free text or nested failures',()=>{
  const {c,calls}=world();
  const error={code:'SERVER',message:'private text',detail:'private text'};
  c.handleRequestFailure('apiAddCommentV280','old',error);
  c.handleRequestFailure('apiLoginV221','t',error);
  c.handleRequestFailure('apiNoteFaultV681','t',error);
  c.handleRequestFailure('apiAddCommentV280','t',{code:'VALIDATION'});
  c.handleRequestFailure('apiAddCommentV280','t',error);c.handleRequestFailure('apiAddCommentV280','t',error);
  assert.deepEqual(structuredClone(calls),[['apiNoteFaultV681',['t','6.8.1','comments','SERVER']]]);
});
test('return to a pending screen is one-time and only for the original user',()=>{
  const {c}=world();let count=0;c.openComposer=()=>count++;
  c.state.resumeWriting={screen:'composer',user:'B'};c.resumeWriting('A');assert.equal(count,0);
  c.state.resumeWriting={screen:'composer',user:'A'};c.resumeWriting('A');c.resumeWriting('A');assert.equal(count,1);
});
test('paging keeps earlier items and filters out duplicate keys at a moving boundary',async()=>{
  const {c}=world();
  vm.runInContext(read('conversation'),c);
  Object.assign(c,{el:()=>({classList:{contains:()=>false}}),text(){},renderNews(){},paintNewsSummary(){},applySeenPosts(){}});
  Object.assign(c.state,{newsFilter:'comment',newsLimit:20});
  const cursor={at:10,id:'comment:b'};
  const filters=[];
  c.callApi=async(_,args)=>(filters.push(args[2].filter),{summary:{unread:3,fresh:0},nextCursor:args[2].cursor?null:cursor,
    events:(args[2].cursor?['b','a']:['c','b']).map(id=>({id,unread:true}))});
  await c.refreshNews(true);await c.refreshNews(true,true);
  assert.deepEqual(filters,['comment','comment']);
  assert.deepEqual(Array.from(c.state.news,r=>r.id),['c','b','a']);assert.equal(c.state.newsCursor,null);
});
