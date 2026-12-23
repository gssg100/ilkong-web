import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import vm from 'node:vm';
import {buildPage} from './build-web.mjs';

const html=buildPage({compact:false});
function session(){
  const nodes={},drafts=new Map();
  function el(id){
    return nodes[id]??={value:'',textContent:'',classList:{toggle(){}},showModal(){this.open=true;},close(){this.open=false;}};
  }
  const ctx=vm.createContext({
    el,state:{session:{token:'fixture',user:{id:'A'}}},text:(n,v)=>n.textContent=v,
    storageGet:key=>drafts.get(key),storageSet(key,value){drafts.set(key,value);return true;},
    window:{localStorage:{removeItem:key=>drafts.delete(key)}},hide(){},show(){},toast(){},
    validClientRequestId:value=>!!value,uuid:()=> 'unique',unwrap:r=>r,errorMessage:error=>error.message,
    BIRTH_PLAN_QUESTIONS:[{key:'feed',q:'feed'}],planEditor:{seq:0},capsuleBusy:false
  });
  ctx.currentUserId=()=>ctx.state.session.user.id;
  for(const name of ['familyDraftKey','readFamilyDraft','rememberPlan','recoverPlan','rememberLetter','recoverLetter','removeDeviceDraft','reviewLetter','sealCapsule','loadBirthPlan','latestCareEntry','bookCounts','askDraftExit','closeFamilyEditor']){
    const start=html.indexOf('      function '+name+'(');
    assert.ok(start>=0,name);
    const end=html.indexOf('\n      function ',start+10);
    vm.runInContext(html.slice(start,end),ctx);
  }
  return ctx;
}

test('restored plan keeps concurrent changes blocked even across another reload',async()=>{
  const c=session();
  c.planEditor={seq:1,dirty:true,base:{free:'base'},draft:{free:'mine'}};
  c.callApi=async()=>({birthPlan:JSON.stringify({free:'theirs',feed:'shared'})});
  c.renderBirthPlan=()=>{if(!c.planEditor.busy)c.rememberPlan();};
  c.rememberPlan();
  for(let pass=0;pass<2;pass++){
    c.planEditor={seq:pass+2};c.recoverPlan();await c.loadBirthPlan();
    assert.equal(c.planEditor.draft.free,'mine');
    assert.equal(c.planEditor.draft.feed,'shared');
    assert.equal(c.planEditor.conflicts[0].key,'free');
  }
  c.state.session.user.id='B';
  assert.equal(c.readFamilyDraft('plan'),null);
});

test('letter review does not send, retries preserve the same request and successful submission clears local text',async()=>{
  const c=session(),calls=[];
  c.state.letterInfo={openDate:'2027-01-01'};
  c.el('capsuleBody').value='test letter';
  c.callApi=async(name,args)=>{calls.push(args);if(calls.length===1)throw Error('offline');return {};};
  c.loadCapsules=async()=>{};
  c.rememberLetter();c.reviewLetter();
  assert.equal(calls.length,0);assert.equal(c.el('letterPreview').textContent,'test letter');
  await c.sealCapsule();assert.equal(c.readFamilyDraft('letter').requestId,'unique');
  c.state.letterAttempt='';c.recoverLetter();c.reviewLetter();await c.sealCapsule();
  assert.equal(calls.length,2);assert.equal(calls[0][2],calls[1][2]);
  assert.equal(c.readFamilyDraft('letter'),null);assert.equal(c.el('capsuleBody').value,'');
});

test('late letter success cannot erase a different account’s letter',async()=>{
  const c=session();let resolve;
  c.callApi=()=>new Promise(done=>resolve=done);
  c.state.letterInfo={openDate:'2027-01-01'};c.el('capsuleBody').value='one';c.reviewLetter();
  const pending=c.sealCapsule();
  c.state.session={token:'other',user:{id:'B'}};c.state.letterAttempt='';c.el('capsuleBody').value='two';c.rememberLetter();
  resolve({});await pending;
  assert.equal(c.readFamilyDraft('letter').body,'two');
});

test('check-in discard leaves a separate post draft intact',()=>{
  const c=session();let closed=false;
  c.checkinDraftKey=id=>'line_'+id;c.persistCheckinDraft=()=>true;c.restoreCheckinDraft=()=>{};
  c.closeOverlaySheet=()=>{closed=true;};c.renderHomeRecord=()=>{};
  c.storageSet('line_A','today');c.storageSet('post_A','post');
  c.el('checkinNote').value='today';c.closeFamilyEditor('checkin');
  assert.equal(closed,false);c.el('draftDrop').onclick();
  assert.equal(closed,true);assert.equal(c.storageGet('line_A'),undefined);assert.equal(c.storageGet('post_A'),'post');
});

test('care summary uses event date and time and excludes irrelevant text matches',()=>{
  const c=session(),make=(day,time,type='수유')=>({title:'[육아] '+type,recordDate:'2026-12-'+day,body:time+' · 메모'});
  const posts=[make('19','23:00'),make('20','08:00'),make('20','06:00'),make('20','29:00'),make('20','09:00','기저귀')];
  assert.equal(c.latestCareEntry(posts,'수유'),posts[1]);
  assert.equal(c.latestCareEntry(posts,'수면'),undefined);
});

test('book estimate includes boundaries and observes per-entry and whole-book photo limits',()=>{
  const c=session();
  const posts=Array.from({length:30},(_,i)=>({recordDate:i?'2026-12-02':'2026-12-01',images:Array(6)}));
  const count=c.bookCounts(posts,'2026-12-01','2026-12-02');
  assert.equal(count.usable,110);assert.equal(count.images,180);assert.equal(count.count,30);
  assert.equal(c.bookCounts(posts,'2026-12-01','2026-12-01').usable,4);
});

test('every settings destination has a unique navigation button and a panel',()=>{
  const groups=[...html.matchAll(/<button type="button" data-setting="([^"]+)"/g)].map(m=>m[1]);
  assert.equal(groups.length,8);assert.equal(new Set(groups).size,8);
  for(const key of groups)assert.ok(html.includes('data-page="'+key+'"'));
});
