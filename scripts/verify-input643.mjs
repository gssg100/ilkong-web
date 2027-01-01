import {test} from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
function src(name){return readFileSync(new URL('../src/'+name+'.js',import.meta.url),'utf8');}
const app=src('app'),photo=src('modules/photoreply');
function extract(text,name){
  const match=text.match(new RegExp('^      function '+name+'\\([^]*?^      }','m'));
  assert.ok(match,name);return match[0];
}
function setup(){
  const target={id:'postBody',dataset:{},isConnected:true,blur(){}};
  const state={session:{token:'mock'},compositionTarget:target,compositionSerial:3,replyTargets:{},engagementBusy:{}};
  const actions=[];
  const c=vm.createContext({state,el:()=>({classList:{contains:()=>false}}),isImeComposing:()=>true,
    clearCompositionWatchdog(){},afterCompositionSettled(){},requestComposerSave(){actions.push(target.value);}});
  vm.runInContext([extract(app,'afterInput643'),extract(app,'settleComposition'),extract(photo,'waitPhoto643'),
    extract(app,'savePost').split('var body=el(')[0]+'}'].join('\n'),c);
  return {state,target,actions,c};
}
test('one deferred save sees the completed syllable even after repeated taps',()=>{
  const {state,target,actions,c}=setup();
  target.value='좋ㅇ';c.savePost();c.savePost();
  target.value='좋아';state.composerMutationGeneration=9;
  assert.deepEqual(actions,[]);c.settleComposition(target,3);c.settleComposition(target,3);
  assert.deepEqual(actions,['좋아']);
});
test('new draft, logout, lost focus target or new session cancel the old save',()=>{
  for(const cancel of [x=>x.state.entry643={},x=>x.state.logoutBusy=true,x=>x.target.isConnected=false,x=>x.state.session.token='other']){
    const x=setup();x.c.savePost();cancel(x);x.c.settleComposition(x.target,3);assert.deepEqual(x.actions,[]);
  }
});
test('drawing edit settles before navigation, and changed reply targets cancel it',()=>{
  for(const action of ['same','changed','otherViewer']){
    const {state,target,actions,c}=setup();
    target.id='photoMessage';target.dataset.postId='sample';state.viewerPost={id:'sample'};
    c.afterInput643(target,'pendingDraw',()=>actions.push('edit'));
    assert.equal(c.waitPhoto643(()=>actions.push('close')),true);
    if(action==='changed')state.replyTargets.sample={};
    if(action==='otherViewer')state.viewerSequence=4;
    c.settleComposition(target,3);
    assert.deepEqual(actions,action==='same'?['edit','close']:action==='changed'?[]:['edit']);
  }
});
test('plain clipboard labels and explicitly typed app drawings are kept separate',()=>{
  const c=vm.createContext({});
  vm.runInContext(src('modules/stickers').split('function stickerCandidate635')[0],c);
  for(let i=0;i<18;i++){
    const text=c.stickerText(c.stickerToken(i),false);
    assert.equal(text,c.stickerText(c.postStickerToken(i),true));
    assert.ok(!text.includes('〔일콩·')&&!text.includes('\u2063'));
    assert.equal(c.postStickerMatches(text).length,0);
  }
  assert.ok(src('modules/inline').includes("setData('text/plain',stickerText(selected,body))"));
});
