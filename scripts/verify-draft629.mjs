// Synthetic composer state only. No browser profile, credentials, photos or network requests.
import assert from 'node:assert/strict';
import {test} from 'node:test';
import vm from 'node:vm';
import {buildPage} from './build-web.mjs';

const html=buildPage({compact:false});
const source=(name)=>{
  const match=html.match(new RegExp('^      function '+name+'\\([^\\n]*(?:\\n[^]*?^      })?','m'));
  assert.ok(match,'missing '+name);
  const line=match[0].split('\n')[0];
  return line.endsWith('}')?line:match[0];
};
const tick=()=>new Promise(resolve=>setImmediate(resolve));
const photo=id=>({id,status:'ready',dataUrl:'mock',uploadedImageId:'',uploadedPostId:''});

function editor(edit=false){
  const nodes={},writes=[],calls=[],noop=()=>{};
  const el=id=>nodes[id]??={id,dataset:{},style:{},value:'',textContent:'',hidden:false,disabled:false,
    querySelectorAll(){return [el('draftRetry629'),el('postBody'),el('savePost')];},
    setAttribute:noop,removeAttribute:noop,classList:{contains:()=>nodes[id].hidden}};
  el('postBody').value='가상 기록';el('category').value='일상';el('recordDate').value='2026-12-27';
  const state={session:{token:'mock'},composerMode:edit?'edit':'create',composerMutationGeneration:1,
    selectedMood:'',images:[],editExistingImages:[],editExpectedImageIds:[],editingPostId:edit?'p':'',pendingPersistChain:Promise.resolve()};
  let serial=0,run;
  const c=vm.createContext({
    el,state,writes,calls,JSON,Promise,Date,clearTimeout(){run=null;},setTimeout(fn){run=fn;return 1;},
    hide:n=>n.hidden=true,show:n=>n.hidden=false,text:(n,v)=>n.textContent=v,
    today:()=>el('recordDate').value,isImeComposing:()=>state.imeComposing,
    currentUserId:()=> 'fake',draftKey:()=> 'draft',pendingSaveKey:()=> 'pending',
    idbSet:async(k,v)=>writes.push(v),idbRemove:async()=>{},storageSet:(k,v)=>{writes.push(JSON.parse(v));return true;},
    invalidateHomeResponses:noop,renderHomeRecord:noop,renderOfflineBanner:noop,renderComposerDateHint:()=>false,
    restoreCreateComposer(){state.composerMode='create';state.editAttempt=null;state.images=[];},
    clearComposer:noop,restoreDialogFocus:noop,loadHome:async()=>{},cacheImageUrl:noop,
    looksOffline:()=>false,isPersistentImageDataUrl:v=>v==='mock',toast:noop,errorMessage:()=> 'synthetic',
    callApi:async(name,args)=>{calls.push({name,args});if(c.fault===name)throw Error('synthetic');return {postId:'p',imageId:'new'+calls.length};},
    unwrap:v=>v,uuid:()=> 'synthetic'+(++serial)
  });
  for(const name of ['bindDraftStatus629','scheduleDraftSave','cancelDraftSave','saveDraft','pendingSnapshot','persistPendingSave',
    'requirePendingSave','clearPendingSave','invalidateSaveAttempt','requestComposerSave','syncComposerDate','savePost',
    'composerDraftLocked','setSaving','applyComposerDraftLock','addEditedPhotos','uploadImagesSequential','startPostSafely',
    'validClientRequestId','prepareCreateSaveAttempt','postSignature'])vm.runInContext(source(name),c);
  c.bindDraftStatus629();
  return {c,state,el,writes,calls,step(){assert.ok(run);run();},
    retry:el('draftRetry629'),panel:el('draftStatus629'),label:el('draftText629')};
}

test('a quota error stays visible and local retry does not share a record',async()=>{
  const {c,el,writes,calls,step,retry,panel}=editor();
  const save=c.storageSet;c.storageSet=()=>false;
  c.scheduleDraftSave();assert.equal(panel.dataset.state,'working');
  step();await tick();
  assert.equal(panel.dataset.state,'error');assert.equal(retry.textContent,'다시 보관');
  assert.equal(el('postBody').value,'가상 기록');
  c.storageSet=save;retry.onclick();await tick();
  assert.equal(panel.dataset.state,'saved');assert.equal(writes[0].body,'가상 기록');
  assert.ok(retry.hidden);assert.equal(calls.length,0);
});

for(const edit of [false,true]){
  test('Korean composition waits for the final input, edit='+edit,async()=>{
    const {c,state,writes,step,el,label,panel}=editor(edit);
    state.imeComposing=true;c.scheduleDraftSave();await tick();
    assert.equal(writes.length,0);assert.match(label.textContent,/완성/);
    state.imeComposing=false;el('postBody').value='완성한 글';c.scheduleDraftSave();if(!edit)step();
    await tick();assert.equal(writes.length,1);assert.equal(writes[0].body,'완성한 글');
    assert.equal(panel.dataset.state,'saved');
  });
}

test('an older delayed media write cannot mark a new failed edit as saved',async()=>{
  const {c,state,el,writes,calls,retry,panel}=editor(true);
  let release;state.images=[photo('a')];
  c.idbSet=(k,v)=>{writes.push(v);if(writes.length===1)return new Promise(r=>{release=r;});if(writes.length===2)throw Error('storage');};
  c.scheduleDraftSave();await tick();
  state.composerMutationGeneration++;el('postBody').value='마지막';c.scheduleDraftSave();
  assert.equal(panel.dataset.state,'working');
  release();await tick();assert.equal(panel.dataset.state,'error');
  retry.onclick();await tick();assert.equal(panel.dataset.state,'saved');
  assert.equal(writes.length,3);assert.equal(writes[0].body,'가상 기록');
  assert.equal(writes[2].body,'마지막');assert.equal(writes[2].images.length,1);
  assert.equal(calls.length,0);
});

test('incomplete or failed image conversion is not called saved',async()=>{
  const {c,state,panel,label}=editor();
  state.images=[photo('a')];
  for(const [status,expected] of [['queued','working'],['processing','working'],['error','error'],['ready','saved']]){
    state.images[0].status=status;await c.persistPendingSave();await tick();
    assert.equal(panel.dataset.state,expected);
  }
  assert.match(label.textContent,/글과 사진/);
});

test('late device writes do not update the next sign-in',async()=>{
  const {c,state,panel}=editor(true);
  let release;c.idbSet=()=>new Promise(resolve=>{release=resolve;});
  c.scheduleDraftSave();await tick();
  state.session={token:'other'};state.draft629('open');
  release();await tick();assert.ok(panel.hidden);
});

test('photo removal must finish before claiming success and is retried locally',async()=>{
  const {c,state,panel,retry,calls}=editor();
  let attempts=0;state.pendingCleanup629=true;
  c.idbRemove=async()=>{if(!attempts++)throw Error('mock');};
  c.saveDraft();await tick();assert.equal(panel.dataset.state,'error');
  retry.onclick();await tick();assert.equal(panel.dataset.state,'saved');
  assert.equal(attempts,2);assert.equal(calls.length,0);assert.equal(state.pendingCleanup629,false);
});

for(const changed of ['same','reorder','body']){
  test('partial edit resumes failed photo ordering exactly once, next change='+changed,async()=>{
    const {c,state,el,calls,retry,panel,label}=editor(true);
    state.images=[photo('a')];state.editExistingImages=[{id:'one'},{id:'two'}];state.editExpectedImageIds=['one','two'];
    c.fault='apiSetPostPhotosV490';
    assert.equal(await c.savePost(),false);
    assert.equal(panel.dataset.state,'error');assert.match(label.textContent,/글 저장 완료/);
    assert.ok(!retry.disabled&&!retry.hidden);assert.equal(retry.textContent,'이어서 저장');
    c.fault='';
    if(changed==='reorder'){state.editExistingImages.reverse();await c.persistPendingSave();await tick();}
    if(changed==='body'){el('postBody').value='고침';c.scheduleDraftSave();await tick();c.requestComposerSave();}
    else {retry.onclick();retry.onclick();}
    await tick();assert.ok(el('composer').hidden);
    assert.equal(calls.filter(r=>r.name==='apiAddPhotosV370').length,1);
    assert.equal(calls.filter(r=>r.name==='apiUpdatePostV280').length,changed==='body'?2:1);
    const order=calls.filter(r=>r.name==='apiSetPostPhotosV490').map(r=>r.args[2]);
    assert.equal(order.length,2);
    assert.equal(order[0].requestId===order[1].requestId,changed==='same');
    assert.equal(order[1].imageIds[0],changed==='reorder'?'two':'one');
  });
}

test('retry on a server-created post keeps the draft locked and reuses all uploaded photos',async()=>{
  const {c,state,el,calls,retry}=editor();
  state.images=[photo('a')];c.fault='apiFinishPostV221';
  assert.equal(await c.savePost(),false);assert.equal(state.saveAttempt.postId,'p');
  assert.ok(el('postBody').disabled);assert.ok(!retry.disabled&&!retry.hidden);
  c.fault='';retry.onclick();retry.onclick();await tick();
  assert.deepEqual(calls.map(r=>r.name),['apiStartPostV221','apiUploadPostImageV221','apiFinishPostV221','apiFinishPostV221']);
  assert.ok(el('composer').hidden);
});

test('a transaction abort rejects both pending writes and deletions',async()=>{
  for(const name of ['idbSet','idbRemove']){
    let closed=0;
    const tx={objectStore:()=>({put(){},delete(){}})};
    const c=vm.createContext({Promise,DB_STORE:'fake',openDb:async()=>({transaction:()=>tx,close(){closed++;}})});
    vm.runInContext(source(name),c);
    const result=c[name]('draft',{});await tick();tx.error=Error('aborted');tx.onabort();
    await assert.rejects(result,/aborted/);assert.equal(closed,1);
  }
});

for(const kind of ['restored','last-photo','interrupted']){
  test('quota failure keeps last recoverable IDB draft until replacement is saved: '+kind,async()=>{
    const {c,state,panel,retry,calls}=editor();
    if(kind==='restored')state.pendingRestored=true;
    if(kind==='last-photo')state.pendingCleanup629=true;
    if(kind==='interrupted')state.saveAttempt={requestId:'unchanged',postId:''};
    const order=[];
    let room=false;
    c.storageSet=()=>{order.push(room?'stored':'quota');return room;};
    c.idbRemove=async()=>order.push('removed');
    c.idbSet=async()=>order.push('replaced');
    c.saveDraft();await tick();assert.equal(panel.dataset.state,'error');assert.deepEqual(order,['quota']);
    room=true;retry.onclick();await tick();assert.equal(panel.dataset.state,'saved');
    assert.deepEqual(order,['quota','stored','removed']);
    assert.equal(calls.length,0);
  });
}
