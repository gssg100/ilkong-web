import assert from 'node:assert/strict';
import test from 'node:test';
import vm from 'node:vm';
import {buildPage} from './build-web.mjs';

const page=buildPage({compact:false});
const noop=()=>{};
function node(){
  return {value:'',textContent:'',disabled:false,dataset:{},attributes:{},children:[],
    setAttribute(k,v){this.attributes[k]=v;},scrollIntoView:noop,
    querySelector(){return this.label??=node();},
    classList:{toggle(name,flag){this[name]=flag;}},
    set className(value){this.classList.hidden=value.split(' ').includes('hidden');},
    replaceChildren(){this.children=[];},appendChild(child){this.children.push(child);}};
}
function fixture(names,overrides={}){
  const nodes={},el=id=>nodes[id]??=node(),messages=[];
  let day='2026-12-25';
  const c=vm.createContext({
    state:{session:{},composerMode:'create',images:[]},el,text:(n,t)=>n.textContent=t,
    today:()=>day,next:()=>day='2026-12-26',toast:m=>messages.push(m),messages,MAX_IMAGES:8,
    document:{createElement:node},...overrides
  });
  for(const name of names.split(' ')){
    const body=page.match(new RegExp('^      (?:async )?function '+name+'\\([^]*?^      }','m'));
    assert.ok(body,name);vm.runInContext(body[0],c);
  }
  return c;
}
function line(draft){
  const memory={},sent=[];
  if(draft)memory.one=JSON.stringify(draft);
  const c=fixture('isPhotoDay formatKoreanDate validClientRequestId checkinBody checkinRetryDay renderCheckinDay chooseCheckinDay persistCheckinDraft restoreCheckinDraft prepareCheckinAttempt saveCheckin',{
    currentUserId:()=> 'one',checkinDraftKey:k=>k,storageGet:k=>memory[k],
    storageSet(k,v){memory[k]=v;return true;},removeDeviceDraft(k){delete memory[k];return true;},
    renderCheckinChoices:noop,renderHomeRecord:noop,navigator:{onLine:false},uuid:()=> 'new',
    queueCheckin:(payload,attempt)=>sent.push({payload,attempt}),memory,sent
  });
  c.restoreCheckinDraft();return c;
}
test('same-day checkin stays one tap and a fresh draft records its Korean day',()=>{
  const c=line();c.el('checkinNote').value='note';c.persistCheckinDraft();
  assert.equal(JSON.parse(c.memory.one).date,'2026-12-25');
  assert.equal(c.el('checkinDatePrompt').classList.hidden,true);
  c.saveCheckin();assert.equal(c.sent[0].payload.recordDate,'2026-12-25');
});
test('checkin started before midnight blocks accidental save and keeps all original values',()=>{
  const c=line();c.el('checkinNote').value='earlier';
  c.state.checkinMood='good';c.state.checkinWish='listen';c.persistCheckinDraft();
  c.next();c.saveCheckin();assert.equal(c.sent.length,0);
  c.restoreCheckinDraft();assert.equal(c.el('saveCheckin').disabled,true);
  c.el('checkinNote').value='continued';c.persistCheckinDraft();c.chooseCheckinDay(false);c.saveCheckin();
  const {payload}=c.sent[0];assert.equal(payload.recordDate,'2026-12-25');
  assert.match(payload.body,/continued/);assert.match(payload.body,/listen/);assert.equal(payload.mood,'good');
});
test('moving an earlier checkin to today survives closing the form',()=>{
  const c=line({date:'2026-12-23',note:'earlier'});
  c.chooseCheckinDay(true);assert.match(c.el('checkinTitle').textContent,/오늘/);
  assert.equal(c.el('checkinToday').attributes['aria-pressed'],'true');
  c.chooseCheckinDay(false);assert.doesNotMatch(c.el('checkinTitle').textContent,/오늘/);
  c.chooseCheckinDay(true);c.restoreCheckinDraft();
  assert.equal(c.el('checkinDatePrompt').classList.hidden,true);c.saveCheckin();
  assert.equal(c.sent[0].payload.recordDate,'2026-12-25');
});
test('unattempted legacy checkin asks about today and does not invent a draft date',()=>{
  const c=line({note:'earlier'});c.saveCheckin();assert.equal(c.sent.length,0);
  assert.equal(c.el('checkinOriginal').classList.hidden,true);
  assert.equal(c.el('checkinToday').classList.hidden,false);
  c.chooseCheckinDay(true);c.saveCheckin();assert.equal(c.sent[0].payload.recordDate,'2026-12-25');
});
test('unchanged retry keeps the date, request and post of a legacy checkin',()=>{
  const signature=JSON.stringify({recordDate:'2026-12-22',title:'오늘 한 줄 체크인',body:'note',category:'일상',mood:''});
  const c=line({note:'note',attempt:{requestId:'prior',postId:'started',signature}});
  assert.equal(c.el('checkinOriginal').classList.hidden,true);
  assert.equal(c.el('checkinToday').classList.hidden,true);
  assert.equal(c.el('saveCheckin').disabled,false);
  c.chooseCheckinDay(true);c.saveCheckin();
  assert.equal(c.sent[0].payload.recordDate,'2026-12-22');
  assert.equal(c.sent[0].payload.requestId,'prior');assert.equal(c.sent[0].attempt.postId,'started');
});
test('opening an empty checkin before midnight keeps the actual first input date',()=>{
  const c=line();c.next();c.el('checkinNote').value='new';c.persistCheckinDraft();c.saveCheckin();
  assert.equal(c.sent[0].payload.recordDate,'2026-12-26');
});
test('question button continues only its exact draft and leaves unrelated text intact',()=>{
  let opens=0;
  const c=fixture('syncQuestionDraftAction openWeeklyAnswer',{openComposer:()=>opens++,composerDraftLocked:()=>false});
  const button=node(),title=node();title.textContent='this week?';
  c.el('questionHead').querySelector=s=>s==='#answerQuestionBtn'?button:title;
  const draft='Q. this week?\nA. half';c.el('postBody').value=draft;
  c.syncQuestionDraftAction();assert.equal(button.textContent,'내 답변 이어 쓰기');
  c.openWeeklyAnswer('this week?',null,true);
  assert.equal(opens,1);assert.equal(c.messages.length,0);
  c.openWeeklyAnswer('other?',null,true);assert.equal(c.el('postBody').value,draft);
  assert.equal(c.messages.length,1);assert.equal(opens,2);
  button.dataset.existing='yes';button.textContent='edit';c.syncQuestionDraftAction();
  assert.equal(button.textContent,'edit');
});
test('earlier composer dates stay visible even with collapsed advanced fields',()=>{
  const c=fixture('renderComposerDateHint formatKoreanDate');
  c.el('recordDate').value='2026-11-30';c.renderComposerDateHint();
  assert.equal(c.el('composerDateHint').classList.hidden,false);
  assert.match(c.el('composerDateHint').textContent,/11월 30일/);
  c.el('recordDate').value=c.today();c.renderComposerDateHint();
  assert.equal(c.el('composerDateHint').classList.hidden,true);
});
test('past photo progress distinguishes loaded, undated, failed and grouped rows',()=>{
  const c=fixture('isPhotoDay pastActive pastGroups updatePastSummary');
  const job=c.state.pastPhotos={rows:Array.from({length:8},()=>({image:{},day:''}))};
  c.updatePastSummary(job);assert.match(c.el('pastSummary').textContent,/불러옴 8장 · 날짜 필요 8장/);
  assert.equal(c.el('pastSave').disabled,true);
  job.rows[0]={failed:true};c.updatePastSummary(job);
  assert.match(c.el('pastSummary').textContent,/불러옴 7장 · 날짜 필요 7장 · 불러오기 실패 1장/);
  job.rows.shift();job.rows.forEach((r,i)=>r.day=i?'2026-12-01':'2026-12-02');
  c.updatePastSummary(job);assert.equal(c.el('pastSave').disabled,false);
  assert.match(c.el('pastSave').textContent,/2일치 기록 2개/);
});
test('over-limit feedback counts actual additions in both photo flows',async()=>{
  const c=fixture('addFiles pastActive choosePastFiles',{composerDraftLocked:()=>false,
    markComposerMutation:noop,invalidateSaveAttempt:noop,renderPreviews:noop,
    processImageQueue:noop,persistPendingSave:noop,uuid:()=> 'added'});
  const files=[{},{},{}];c.state.images=Array.from({length:7},()=>({}));
  c.addFiles(files);assert.equal(c.state.images.length,8);assert.match(c.messages[0],/1장 추가 · 2장 제외/);
  c.state.pastPhotos={rows:c.state.images.slice(0,7)};
  await c.choosePastFiles(files);assert.equal(c.state.pastPhotos.rows.length,7);
  assert.match(c.el('pastNotice').textContent,/3장은 추가하지 않았어/);
});
