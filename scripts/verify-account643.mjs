import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';

const read=name=>readFileSync(new URL('../src/'+name+'.js',import.meta.url),'utf8').replace(/\r\n/g,'\n');
const app=read('app'),settings=read('modules/settings');
function fn(name){
  const start=app.indexOf('      function '+name+'(');
  assert.ok(start>=0);
  const end=app.indexOf('\n      }',start);
  assert.ok(end>start);
  return app.slice(start,end+8);
}
const snippet=['restoreDraft','pendingSnapshot','restorePendingSave','exportDataAction'].map(fn).join('\n');
function scene(){
  const nodes={},local=new Map(),reads=[],events=[],pending=[];
  const state={session:{user:{id:'A'},token:'first'},images:[],composerMode:'create',composerMutationGeneration:0,replyTargets:{}};
  const el=id=>nodes[id]??={id,value:'',classList:{contains:()=>id!=='composer'}};
  const noop=()=>{};
  const c=vm.createContext({
    state,el,currentUserId:()=>state.session?.user.id||'',
    storageGet:key=>{reads.push(key);return local.get(key);},
    storageSet:key=>assert.fail('unexpected autosave '+key),
    storageRemove:key=>assert.fail('unexpected delete '+key),
    draftKey:id=>'private-'+id,pendingSaveKey:id=>'images-'+id,
    PREVIOUS_DRAFT_KEY:'one',LEGACY_DRAFT_KEY:'two',OLDER_DRAFT_KEY:'three',
    idbGet:async key=>{reads.push(key);return {userId:'A',body:'earlier'};},
    cancelDraftSave:noop,saveDraft:()=>false,
    resetComposerView:()=>{el('postBody').value='';el('postTitle').value='';},
    configureComposerMode:noop,restoreComposerDate:noop,renderMoodChoices:noop,renderPreviews:noop,renderHomeRecord:noop,
    setTimeout:cb=>cb(),stopAutoRefresh:noop,hide:noop,show:noop,cssEscape:s=>s,
    document:{querySelector:()=>null},clearSession:()=>{state.session=null;},
    resetAppStateForLogout:()=>{state.images=[];state.resumeWriting=null;c.resetComposerView();},
    setLoginStatus:s=>{el('loginStatus').value=s;},openComposer:()=>events.push('opened'),
    text:(node,s)=>{node.value=s;},unwrap:x=>x,today:()=> '2027-01-01',
    btoa:()=> 'fake',window:{IlkongFiles:{saveToDownloads:()=>{events.push('file');return 'mock';}}},
    callApi:()=>new Promise((resolve,reject)=>pending.push({resolve,reject})),
    markBackupComplete:()=>events.push('backup'),exportSummary:()=> 'ready',errorMessage:()=> 'fail',
    exportBusy:false
  });
  vm.runInContext(snippet+'\n'+read('modules/continuity'),c);
  function login(id){state.session={user:{id},token:'next'};c.restoreDraft(id);}
  return {c,local,el,reads,login,state,events,pending};
}
test('unscoped 0, 1 and 3 drafts are untouched for both accounts with and without personal drafts',()=>{
  for(const id of ['A','B'])for(const n of [0,1,3])for(const own of [false,true]){
    const {local,el,login,reads}=scene();
    for(const k of ['one','two','three'].slice(0,n))local.set(k,JSON.stringify({body:'not assigned'}));
    if(own)local.set('private-'+id,JSON.stringify({body:'belonging to '+id}));
    const before=[...local];
    login(id);
    assert.deepEqual([...local],before);
    assert.deepEqual(reads,['private-'+id]);
    assert.equal(el('postBody').value,own?'belonging to '+id:'');
  }
});
test('session expiry preserves latest failed text or photo draft for the original user only',async()=>{
  for(const photo of [false,true])for(const same of [false,true]){
    const {c,state,el,local,login,events}=scene();
    local.set('private-A',JSON.stringify({body:'earlier'}));
    if(photo){
      c.saveDraft=()=>true;
      state.images=[{id:'mock-image',status:'ready',dataUrl:'synthetic'}];
      state.pendingPersistChain=Promise.reject(new Error('mock quota'));
    }
    el('postBody').value='latest';
    c.requestLoginAgain('first');
    await Promise.resolve();
    assert.equal(state.session,null);
    assert.match(el('loginStatus').value,/앱을 닫으면/);
    const user=same?'A':'B';
    if(!same)c.idbGet=async()=>null;
    login(user);
    await c.restorePendingSave(user);
    c.resumeWriting(user);
    assert.equal(state.resumeWriting,null);
    assert.equal(el('postBody').value,same?'latest':'');
    assert.deepEqual(events,same?['opened']:[]);
    assert.equal(state.images.length,Number(photo&&same));
    if(!same){login('A');assert.equal(el('postBody').value,'earlier');}
  }
});
test('a sticker reply uses the underlying feed field and reopens its own conversation once',()=>{
  const {state,c,el,login,events}=scene();
  el('composer').classList.contains=()=>true;
  const input={isConnected:true,dataset:{postId:'mock-post'},closest:()=>true};
  c.document.activeElement={stickerSource:input};
  state.replyTargets['mock-post']={id:'parent'};
  c.rememberCommentDraft=field=>assert.equal(field,input);
  c.draftFor=(postId,parent)=>({postId,parent,value:'synthetic'});
  c.openDiscussion=(id,_,options)=>events.push([id,options.draft.parent,options.write]);
  c.requestLoginAgain('first');login('A');c.resumeWriting('A');c.resumeWriting('A');
  assert.deepEqual(events,[['mock-post','parent',true]]);
});
test('old export cannot save or unlock a later request after logout, even for the same user',async()=>{
  for(const fail of [false,true]){
    const {c,el,login,events,pending}=scene();
    const obsolete=c.exportDataAction();
    const reset=settings.slice(settings.indexOf('function resetAppStateForLogout(){')).split('if(typeof resetWhatsNew633')[0];
    vm.runInContext(reset+'}\nresetAppStateForLogout();',c);
    assert.equal(el('exportStatus').value,'');
    login('A');const active=c.exportDataAction();
    const progress=el('exportStatus').value;
    if(fail)pending[0].reject(new Error('mock'));else pending[0].resolve({complete:true});
    await obsolete;
    assert.deepEqual(events,[]);
    assert.equal(el('exportData').disabled,true);
    assert.equal(el('exportStatus').value,progress);
    pending[1].resolve({complete:true});
    await active;
    assert.deepEqual(events,['file','backup']);
    assert.equal(el('exportData').disabled,false);
  }
});
