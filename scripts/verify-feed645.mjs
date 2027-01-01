import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';

const app=readFileSync(new URL('../src/app.js',import.meta.url),'utf8').replace(/\r\n/g,'\n');
function source(name){
  const start=app.indexOf('      function '+name+'('),end=app.indexOf('\n      }',start);
  assert.ok(start>=0&&end>start,name);
  return app.slice(start,end+8);
}
function element(){
  const children=[];
  return {
    className:'',children,classList:{toggle(){}},
    get firstChild(){return children[0];},
    setAttribute(k,v){this[k]=v;},
    addEventListener(k,v){this[k]=v;},
    appendChild(n){children.push(n);},
    prepend(n){children.unshift(n);n.remove=()=>children.splice(children.indexOf(n),1);},
    querySelector(key){
      const name=key.split('.').pop();
      for(const c of children){
        if(c.className.split(' ').includes(name))return c;
        const match=c.querySelector(key);
        if(match)return match;
      }
      return null;
    }
  };
}
function sample(){
  const state={session:{},engagementBusy:{},openComments:{},commentDrafts:{},replyTargets:{}};
  const c=vm.createContext({
    state,document:{createElement:element},restoreThread(){},renderQuickReactions(){},recordSearchQuery(){return '';},
    setCommentValue(n,s){n.value=s;},insertButton:element,renderReplyTarget(){},focusTextEntryForDesktop(){},
    attachStickerDraft(){c.editors++;},editors:0,
    renderCommentList(list,post){list.last=post.comments;},
    reactionButton(name,label,click){return Object.assign(element(),{className:name,label,click});}
  });
  vm.runInContext(['buildEngagement','prepareComments645','syncCommentJump645','commentCountLabel','updateEngagementDom'].map(source).join('\n'),c);
  c.card=post=>{const node=element();node.appendChild(c.buildEngagement(post));return node;};
  return c;
}
test('100 collapsed threads keep their control targets and create no hidden editors or lists',()=>{
  const c=sample();
  for(let i=0;i<100;i++){
    const post={id:'p'+i,comments:[{},{}]},card=c.card(post);
    const toggle=card.querySelector('.comment-toggle'),panel=card.querySelector('.comments-panel');
    assert.equal(toggle['aria-controls'],panel.id);
    assert.equal(toggle['aria-expanded'],'false');
    assert.equal(toggle.textContent,'댓글 2개');
    assert.equal(panel.children.length,0);
  }
  assert.equal(c.editors,0);
});
test('first expansion uses latest comments, later updates retain draft, editor and correct jump threshold',()=>{
  const c=sample(),card=c.card({id:'a',comments:[]}),toggle=card.querySelector('.comment-toggle');
  const update=n=>c.updateEngagementDom(card,{id:'a',comments:Array.from({length:n},(_,i)=>({id:i}))});
  update(2);update(4);
  assert.equal(c.editors,0);
  assert.equal(toggle.textContent,'댓글 4개');
  toggle.click();
  assert.equal(card.querySelector('.comment-list').last.length,4);
  const input=card.querySelector('.comment-input');
  input.value='가상 초안';
  for(const n of [3,4,4,0,5]){
    toggle.click();update(n);toggle.click();
    assert.equal(!!card.querySelector('.jump645'),n>=4);
    assert.equal(card.querySelector('.comment-input'),input);
    assert.equal(input.value,'가상 초안');
    assert.equal(c.editors,1);
  }
});
test('restored draft, reply, open thread and programmatic open still prepare the editor',()=>{
  const c=sample();
  c.state.commentDrafts.a='이어서';
  c.state.replyTargets.b={id:'reply'};
  c.state.openComments.c=true;
  assert.equal(c.card({id:'a'}).querySelector('.comment-input').value,'이어서');
  for(const id of ['b','c'])assert.ok(c.card({id}).querySelector('.comment-input'));
  const card=c.card({id:'d'});
  assert.equal(c.editors,3);
  c.state.openComments.d=true;
  c.updateEngagementDom(card,{id:'d',comments:[{}]});
  assert.equal(c.editors,4);
  assert.equal(card.querySelector('.comment-toggle')['aria-expanded'],'true');
});
test('composer reset clears the restored flag along with media when the owner changes',()=>{
  const state={pendingRestored:true,pendingCleanup629:true,images:[{}],pendingSaveStatus:'draft'};
  const c={state,configureComposerMode(){},markComposerMutation(){},cancelDraftSave(){},el:element,today:()=>'',renderMoodChoices(){},renderPreviews(){}};
  vm.runInNewContext(source('resetComposerView')+'\nresetComposerView();',c);
  assert.equal(state.pendingRestored,false);
  assert.equal(state.pendingCleanup629,false);
  assert.equal(state.pendingSaveStatus,'');
  assert.equal(state.images.length,0);
});
test('write preserves the current page and ignores repeated choices and the retired growth action',()=>{
  const state={activeTab:'question',session:{}},calls=[];
  let hidden=true;
  const c=vm.createContext({state,el:()=>({classList:{contains:()=>hidden}}),hide:()=>{hidden=true;},
    openOverlaySheet:id=>{calls.push(id);hidden=false;},renderHomeRecord(){},
    document:{querySelector:()=>({focus(){calls.push('focus');}})}});
  vm.runInContext(source('activateTab')+'\n'+source('chooseWrite645'),c);
  c.activateTab('write');
  c.chooseWrite645(()=>calls.push('photo'));
  c.chooseWrite645(()=>calls.push('duplicate'));
  assert.deepEqual(calls,['write645','focus','photo']);
  c.activateTab('growth');
  assert.equal(state.activeTab,'question');
  assert.equal(hidden,true);
  state.expiring=true;c.activateTab('write');
  assert.deepEqual(calls,['write645','focus','photo']);
  assert.equal(state.activeTab,'question');
});
