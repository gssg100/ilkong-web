import { test } from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { buildPage } from './build-web.mjs';

const html=buildPage({compact:false});
const original='2026-12-25',next='2026-12-26';
const noop=()=>{};
function setup(){
  let day=original,draft;
  const sent=[],elements={};
  function node(){
    return {
      textContent:'',value:'',focus(){this.focused=true;},scrollIntoView(){this.scrolled=true;},
      classList:{toggle(name,value){this[name]=value;},contains(name){return !!this[name];}},
      querySelector(){return this.label??=node();},
      addEventListener(type,fn){this[type]=fn;},dispatchEvent(event){this[event.type](event);}
    };
  }
  const el=id=>elements[id]??=node();
  el('recordDate').value=original;el('category').value='일상';
  const state={composerMode:'create',recordDateManual:false,session:{},images:[]};
  const c=vm.createContext({
    state,el,Event,text:(n,value)=>n.textContent=value,today:()=>day,currentUserId:()=> 'A',
    savePost(){sent.push(el('recordDate').value);},draftKey:()=> 'draft',
    storageSet(k,v){draft=JSON.parse(v);return true;},
    composerDraftLocked:()=>false,isImeComposing:()=>false,paintPhotoDay:noop,
    cancelDraftSave:noop,markComposerMutation:noop,invalidateSaveAttempt:noop,
    renderHomeRecord:noop,persistPendingSave:noop
  });
  for(const name of ['syncComposerDate','restoreComposerDate','renderComposerDateHint','chooseComposerDay',
                      'requestComposerSave','pendingSnapshot','saveDraft','formatKoreanDate','refreshDateContext']){
    const body=html.match(new RegExp('^      function '+name+'\\([^]*?^      }','m'));
    assert.ok(body,name);vm.runInContext(body[0],c);
  }
  for(const [id,type] of [['savePost','click'],['composerOriginal','click'],['composerToday','click'],['recordDate','change']]){
    const line=html.split('\n').find(l=>l.trimStart().startsWith("el('"+id+"').addEventListener('"+type+"'"));
    assert.ok(line,id);vm.runInContext(line,c);
  }
  return {el,c,state,sent,draft:()=>draft,day:value=>day=value};
}
test('midnight while typing requires an explicit date; original day survives the next save',()=>{
  const {el,c,day,sent,draft}=setup();
  el('postBody').value='Example';day(next);
  c.refreshDateContext();
  assert.equal(el('composerDayPrompt').classList.hidden,false);
  assert.match(el('composerDayNote').textContent,/12월 25일/);
  el('savePost').click();
  assert.deepEqual(sent,[]);
  assert.equal(el('composerOriginal').focused,true);
  el('composerOriginal').click();assert.equal(el('composerDayPrompt').classList.hidden,true);
  assert.equal(el('composerDateHint').classList.hidden,false);
  assert.equal(draft().date,original);assert.equal(draft().recordDateManual,true);
  el('savePost').click();assert.deepEqual(sent,[original]);
});
test('first save click catches a missed midnight event; today is a deliberate choice',()=>{
  const {el,day,sent,draft}=setup();el('postTitle').value='Example';day(next);
  el('savePost').click();assert.deepEqual(sent,[]);
  el('composerToday').click();assert.equal(draft().date,next);
  assert.equal(el('composerDateHint').classList.hidden,true);
  el('savePost').click();assert.deepEqual(sent,[next]);
});
test('question and photo-only work preserve the first day across repeated drafts and snapshots',()=>{
  for(const image of [true,false]){
    const {el,c,state,day,sent,draft}=setup();
    if(image)state.images=[{id:'example',status:'ready'}];else el('postBody').value='Q. Example\nA. Yes';
    day(next);c.restoreComposerDate({date:original,body:el('postBody').value,images:state.images,recordDateManual:false});
    c.saveDraft();assert.equal(draft().date,original);
    const snapshot=c.pendingSnapshot();assert.equal(snapshot.date,original);
    day('2026-12-27');c.restoreComposerDate(snapshot);
    el('savePost').click();assert.deepEqual(sent,[]);
    el('composerOriginal').click();el('savePost').click();assert.deepEqual(sent,[original]);
  }
});
test('manual date changes supersede an open day prompt and keep the chosen value',()=>{
  const {el,c,day,sent,draft}=setup();el('postBody').value='Example';day(next);
  c.refreshDateContext();el('recordDate').value='2026-11-15';el('recordDate').change();
  assert.equal(draft().date,'2026-11-15');assert.equal(el('composerDayPrompt').classList.hidden,true);
  el('savePost').click();assert.deepEqual(sent,['2026-11-15']);
});
test('blank drafts use today; retries, edits and legacy chosen dates are never rewritten',()=>{
  for(const kind of ['blank','edit','manual','retry','offline','legacy']){
    const {el,c,day,state,sent}=setup();day(next);
    if(kind!=='blank')el('postBody').value='Example';
    if(kind==='edit')state.composerMode='edit';
    if(kind==='retry')state.saveAttempt={requestId:'existing'};
    if(kind==='offline')state.offlineQueued=true;
    c.restoreComposerDate({date:original,body:el('postBody').value,recordDateManual:kind==='legacy'?undefined:kind==='manual'});
    el('savePost').click();assert.deepEqual(sent,[kind==='blank'?next:original],kind);
    assert.equal(el('composerDayPrompt').classList.hidden,true);
    if(kind==='retry')assert.equal(state.saveAttempt.requestId,'existing');
  }
});
