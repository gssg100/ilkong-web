// Synthetic photos and local storage only. No network clients or browser profiles.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
import {buildPage} from './build-web.mjs';

const page=buildPage({compact:false});
const modules=['photodates','pastphotos','outbox'].map(name=>readFileSync(new URL('../src/modules/'+name+'.js',import.meta.url),'utf8')).join('\n');
const functions=['composerSignature','saveDraft','clearComposer','cancelDraftSave','pendingSnapshot','persistPendingSave',
  'restorePendingSave','restoreDraft','restoreComposerDate','resetComposerView','isPersistentImageDataUrl',
  'composerDraftLocked','markComposerMutation','currentUserId','addFiles','invalidateSaveAttempt'].map(name=>{
  const one=page.match(new RegExp('^      function '+name+'\\([^\\n]*','m'))[0];
  return one.endsWith('}')?one:page.match(new RegExp('^      function '+name+'\\([^]*?^      }','m'))[0];
}).join('\n');
const today=()=>'2026-12-27',first='2026-12-26',earlier='2026-11-24';
function photo(id,shotDay){
  const src='data:image/jpeg;base64,'+String(id).repeat(72);
  return {id:String(id),status:'ready',shotDay,dataUrl:src,thumbnailDataUrl:src,width:8,height:8};
}
function node(tag='div'){
  const self={tag,children:[],value:'',textContent:'',hidden:false,
    showModal(){self.open=true;},close(){self.open=false;},focus(){self.focused=true;},scrollIntoView(){},
    classList:{toggle(k,v){self[k]=v;},contains(k){return !!self[k];}},
    append(...nodes){nodes.forEach(n=>self.appendChild(n));},
    appendChild(child){self.children.push(child);child.parent=self;},
    remove(){self.parent.children=self.parent.children.filter(n=>n!==self);},
    replaceChildren(){self.children=[];},setAttribute(){},style:{},
    querySelectorAll(selector){return self.children.flatMap(n=>[n,...n.querySelectorAll(selector)]).filter(n=>n.tag===selector||'#'+n.id===selector);},
    querySelector(selector){return selector==='.past-scroll'?self:self.querySelectorAll(selector)[0];}};
  return self;
}
function fixture(keys=[first,earlier,first],memory={}){
  const kv=memory.kv??new Map(),idb=memory.idb??new Map(),nodes={},calls=[],noop=()=>{};
  const el=id=>nodes[id]??=node();
  let n=0;
  const state={session:{token:'fixture',user:{id:'member'}},composerMode:'create',recordDateManual:true,
    selectedMood:'happy',pendingPersistChain:Promise.resolve(),images:keys.map((k,i)=>photo(i+1,k)),composerMutationGeneration:0};
  const c=vm.createContext({state,el,Event,today,Date,clearTimeout,MAX_IMAGES:8,PREVIOUS_DRAFT_KEY:"p",LEGACY_DRAFT_KEY:"l",OLDER_DRAFT_KEY:"o",confirm:()=>true,uuid:()=>String(++n),
    text:(x,t)=>x.textContent=t,show:x=>x.hidden=false,hide:x=>x.hidden=true,
    toast:noop,document:{createElement:node},reactionButton(cls,t,f){return Object.assign(node('button'),{onclick:f,textContent:t});},
    storageGet:k=>kv.get(k),storageRemove:k=>kv.delete(k),storageSet:(k,v)=>{kv.set(k,v);return true;},
    idbSet:async(k,v)=>idb.set(k,structuredClone(v)),idbGet:async k=>structuredClone(idb.get(k)),idbRemove:async k=>idb.delete(k),
    removeDeviceDraft:k=>{kv.delete(k);return true;},draftKey:()=> 'text',pendingSaveKey:()=> 'pending',
    renderHomeRecord:noop,renderMoodChoices:noop,renderPreviews:noop,restoreDialogFocus:noop,
    renderComposerDateHint:noop,configureComposerMode:noop,syncComposerDate:noop,
    isImeComposing:()=>false,readCareQueue:()=>[],processImageQueue:noop,
    scheduleCareFlush:()=>calls.push('flush')});
  vm.runInContext(modules+'\n'+functions,c);
  c.renderOutbox=noop;c.bindPastPhotos();
  el('category').value='일상';el('recordDate').value='2025-11-01';el('sharedQueue').hidden=true;
  return {c,state,el,kv,idb,calls,reload:async()=>{
    const next=fixture([],{kv,idb});next.c.restoreDraft('member');
    await next.c.restorePendingSave('member');return next;
  },split:()=>{c.paintPhotoDay();el('photoDayChoices').querySelector('#splitPhotos631').onclick();}};
}
async function compose(){
  const f=fixture();
  f.el('postTitle').value='Title';f.el('postBody').value='Before\nAfter';f.el('category').value='여행';
  assert.ok(f.c.saveDraft(true,true));await f.state.pendingPersistChain;
  f.split();return f;
}
test('composer split is explicit, keeps the chosen day and returns to the unchanged draft on cancel',async()=>{
  const {c,el,state,calls}=await compose();
  assert.equal(el('pastDialog').open,true);assert.equal(el('pastChoose').hidden,true);
  assert.match(el('pastSummary').textContent,/본문은 2026-12-26/);
  const d=el('pastItems').querySelector('input');d.value='2026-12-12';d.onchange();
  assert.match(el('pastSummary').textContent,/본문은 2026-12-12/);
  el('pastClose').onclick();
  assert.equal(state.pastPhotos,null);assert.equal(el('recordDate').value,'2025-11-01');
  assert.equal(el('postBody').value,'Before\nAfter');assert.equal(state.images[0].shotDay,first);
  assert.equal(c.readOutbox().length,0);assert.deepEqual(calls,[]);
});
test('undated photo has direct navigation and a required date, with no fabricated day',async()=>{
  const {c,el,state,split}=fixture([first,'',today()]);
  split();assert.equal(el('pastSave').disabled,true);
  await c.savePastPhotos();assert.equal(c.readOutbox().length,0);
  el('pastMissing631').onclick();assert.equal(el('pastItems').querySelectorAll('input')[1].focused,true);
  el('pastCommonDay').value='2026-12-30';el('pastApply').onclick();
  assert.equal(state.pastPhotos.rows[1].day,'');
  el('pastCommonDay').value=earlier;el('pastApply').onclick();
  assert.equal(state.pastPhotos.rows[1].day,earlier);assert.equal(el('pastSave').disabled,false);
  assert.doesNotMatch(el('pastSummary').textContent,/본문/);
});
test('no split when editing, retrying, answering, converting or already uploaded',()=>{
  for(const change of [{composerMode:'edit'},{saveAttempt:{}},{answerPrompt:'sample'},{offlineQueued:true},
    {pastPost:true},{images:[photo(1,first),{status:'processing'}]},{images:[photo(1,first),{...photo(2,earlier),uploadedPostId:'p'}]}]){
    const {c,el,state}=fixture();Object.assign(state,change);c.paintPhotoDay();
    assert.ok(el('photoDay').hidden);assert.equal(el('photoDayChoices').children.length,0);
  }
});
test('nine files show a persistent count for the one excluded image; one compact date list for eight',async()=>{
  const {c,el,state}=fixture([]);c.addFiles(Array.from({length:9},()=>({})));await state.pendingPersistChain;
  assert.equal(state.images.length,8);assert.match(el('photoOverflow631').textContent,/8장 추가 · 1장 제외/);
  state.recordDateManual=false;
  state.images=state.images.map((_,i)=>photo(i+1,'2026-12-1'+i));
  c.paintPhotoDay();c.paintPhotoDay();
  assert.equal(el('photoDay').querySelectorAll('#oneDay631').length,1);
  assert.equal(el('photoDay').querySelector('#oneDay631').querySelectorAll('button').length,8);
  el('keepPhotoDay').onclick();c.paintPhotoDay();assert.ok(el('photoDay').hidden);
  assert.equal(c.readOutbox().length,0);state.images=[];c.paintPhotoDay();assert.ok(el('photoOverflow631').hidden);
});
test('one explicit handoff assigns first selected day, preserves attachment order, reloads no stale draft',async()=>{
  const {c,el,idb,state,calls,reload}=await compose();
  const saving=c.savePastPhotos();c.closePastPhotos();assert.ok(el('pastDialog').open);
  await Promise.all([saving,c.savePastPhotos()]);
  assert.equal(state.images.length,0);assert.equal(el('composer').hidden,true);
  const after=await reload();
  assert.equal(after.state.images.length,0);assert.equal(after.el('postBody').value,'');
  const rows=structuredClone(after.c.readOutbox());
  assert.deepEqual(rows.map(x=>x.payload.recordDate),[earlier,first]);
  const [a,b]=rows.map(x=>x.payload);
  assert.equal(a.body,'');assert.equal(a.mood,'');assert.equal(a.title,'');
  assert.equal(b.title,'Title');assert.equal(b.body,'Before\nAfter');assert.equal(b.category,'여행');assert.equal(b.mood,'happy');
  assert.deepEqual(idb.get(c.photoQueueKey(c.outboxKey(),rows[1].id)).map(x=>x.id),['1','3']);
  assert.equal(idb.size,2);assert.deepEqual(calls,['flush']);
});
for(const fail of ['second blob','old image draft removal','old text draft removal','outbox'])test('failed '+fail+' keeps recoverable draft; retry queues once',async()=>{
  const {c,el,state,calls,idb,reload}=await compose();
  const {idbSet,idbRemove,removeDeviceDraft,saveOutbox}=c;
  if(fail==='second blob')c.idbSet=async(k,v)=>{if(k.endsWith('_2'))throw Error('disk full');return idbSet(k,v);};
  if(fail==='old image draft removal')c.idbRemove=async k=>{if(k==='pending')throw Error('blocked');return idbRemove(k);};
  if(fail==='old text draft removal')c.removeDeviceDraft=()=>false;
  if(fail==='outbox')c.saveOutbox=()=>false;
  await c.savePastPhotos();assert.equal(c.readOutbox().length,0);assert.equal(idb.size,1);assert.ok(idb.has('pending'));
  assert.equal(state.composerClosing,false);assert.equal(el('pastDialog').open,true);assert.deepEqual(calls,[]);
  const after=await reload();
  assert.deepEqual(Array.from(after.state.images,x=>x.id),['1','2','3']);
  assert.equal(after.el('postBody').value,'Before\nAfter');assert.equal(after.el('recordDate').value,'2025-11-01');
  Object.assign(c,{idbSet,idbRemove,removeDeviceDraft,saveOutbox});
  await c.savePastPhotos();assert.equal(c.readOutbox().length,2);assert.equal(idb.size,2);assert.deepEqual(calls,['flush']);
});
test('identical photos require an extra decision, a changed draft cannot be erased',async()=>{
  const {c,state,el,calls}=await compose();
  state.images[2].dataUrl=state.images[0].dataUrl;c.confirm=()=>false;
  await c.savePastPhotos();assert.equal(c.readOutbox().length,0);assert.equal(state.images.length,3);
  c.confirm=()=>true;el('postBody').value='Later';
  await c.savePastPhotos();assert.equal(el('postBody').value,'Later');assert.deepEqual(calls,[]);
  assert.match(el('pastNotice').textContent,/바뀌었어/);
});
test('changed owner during storage cannot publish draft or leave editor locked',async()=>{
  const {c,state,el,calls,idb}=await compose();
  const put=c.idbSet;
  c.idbSet=async(k,v)=>{await put(k,v);state.session.token='renewed';};
  await c.savePastPhotos();
  assert.equal(state.composerClosing,false);assert.equal(state.pastPhotos,null);
  assert.equal(el('pastDialog').open,false);assert.equal(el('postTitle').value,'Title');
  assert.deepEqual(calls,[]);assert.ok(idb.has('pending'));assert.equal(idb.size,1);
  assert.equal(c.readOutbox().length,0);
});
