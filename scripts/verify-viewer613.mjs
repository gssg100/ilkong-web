import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import {buildPage} from './build-web.mjs';

const html=buildPage({compact:false});
const names=['photosByRecordMonth','renderRecordPhotos','albumPhotoPost','photoTargetReady',
  'openPhotoViewer','closePhotoViewer','setViewerRecordMode','moveViewer','morePhotos644','advanceViewer644',
  'paintPhotoReactions','togglePhotoWriting','bindPhotoReply','submitCommentWhenReady'];
const art=readFileSync(new URL('../src/modules/reactions.js',import.meta.url),'utf8');
const stickers=readFileSync(new URL('../src/modules/stickers.js',import.meta.url),'utf8');
const source=readFileSync(new URL('../src/modules/poststickers.js',import.meta.url),'utf8')+'\n'+stickers.slice(0,stickers.indexOf('function stickerPreview('))+'\n'+art.slice(0,art.indexOf('      function reactionButton('))+art.slice(art.indexOf('      function beanSlot('),art.indexOf('      function beanScene('))+names.map(name=>{
  const match=html.match(new RegExp('^      function '+name+'\\([^]*?^      }','m'));
  assert.ok(match,name);
  return match[0];
}).join('\n');

function setup(){
  const timers=[],sent=[],painted=[],nodes={},buttons=[],focused=[],scrolled=[];
  function node(){
    const classes=new Set();
    return {children:[],dataset:{},attrs:{},isConnected:true,value:'',classList:{
      contains:k=>classes.has(k),toggle(k,v){if(v)classes.add(k);else classes.delete(k);},
      remove:k=>classes.delete(k),add:k=>classes.add(k)
    },setAttribute(k,v){this.attrs[k]=v;},append(...children){this.children.push(...children);},
    replaceChildren(...els){this.children=els;},appendChild(child){this.children.push(child);},addEventListener(k,f){this[k]=f;},
      closest:()=>el('form'),after(n){this.next=n;},querySelector:()=>el('status'),
    getBoundingClientRect:()=>({top:800,bottom:880}),scrollIntoView(){scrolled.push(this);},
    blur(){},focus(){focused.push(this);c.document.activeElement=this;}};
  }
  const el=id=>nodes[id]||=node();
  const mood=el('photoReact');
  const posts=[
    {id:'a',recordDate:'2026-12-02',authorName:'A',title:'first',images:[{id:'a1'}],reactions:{my:'❤️'}},
    {id:'b',recordDate:'2026-11-14',authorName:'B',title:'',body:'second\nthird',images:[{id:'b1'},{id:'b2'}]},
    {id:'c',recordDate:'2026-11-01',images:[{id:'b2'},{id:'c1'}]}
  ];
  const cache={signature:'one',posts};
  const state={session:{},signature:'one',recordView:'photos',activeTab:'records',replyTargets:{},commentDrafts:{},engagementBusy:{}};
  const c=vm.createContext({
    state,el,currentUserId:()=>"JISU",window:{innerHeight:720,addEventListener(){}},document:{createElement:node},
    requestAnimationFrame:f=>timers.push(f),
    pagedCache:()=>cache,pagedSignature:()=>state.signature,titleForDisplay:t=>t,
    observeImage(){},cssEscape:x=>x,viewerZoom:{},zoomReset(){},focusFirstInDialog(){},
    setTimeout:f=>timers.push(f),text:(n,s)=>n.textContent=s,show:n=>n.classList.toggle('hidden',false),hide:n=>n.classList.toggle('hidden',true),
    insertButton:()=>node(),attachStickerDraft(input){input.stickerBox=node();},
    renderReplyTarget(postId,box,input){input.placeholder=state.replyTargets[postId]?'답글 남기기':'댓글 남기기';},
    restoreThread(){},replyStatus(){},fitPhotoReply(){},syncPhotoDraft(){},toast(){},
    isImeComposing:()=>!!state.composing,
    rememberCommentDraft:n=>{state.commentDrafts[n.dataset.postId]=n.value;},
    addCommentAction:(id,s)=>sent.push([id,s]),openReactionPicker:(post,comment,input,photo)=>sent.push(['picker',post.id,comment,input,photo]),
    renderViewer(){state.viewerSequence=(state.viewerSequence||0)+1;painted.push(state.viewerImages[state.viewerIndex].id);}
  });
  vm.runInContext(source,c);
  c.bindPhotoReply();
  c.renderRecordPhotos(el('feed'),c.photosByRecordMonth(posts));
  for(const section of el('feed').children)for(const tile of section.children[1].children)buttons.push(tile);
  el('feed').querySelector=s=>buttons.find(t=>s.includes('"'+t.dataset.photo+'"'))?.children[1];
  const open=i=>buttons[i].children[1].click();
  const step=()=>timers.shift()();
  return {c,state,el,open,step,sent,mood,painted,focused,scrolled,buttons,cache};
}
test('album preserves deduplicated month order, updates captions and requires an explicit restart',()=>{
  const {open,c,state,el,painted,mood}=setup();
  open(0);
  assert.equal(el('viewerTitle').textContent,'2026.12.02 · A');
  assert.equal(el('viewerCaption').textContent,'first');
  assert.equal(mood.attrs['aria-pressed'],'true');
  assert.equal(mood.attrs['aria-label'],'이 글에 공감 · 내 공감 · 사랑해 · 변경 또는 취소');
  assert.equal(mood.children[0].className,'bean sprout3');
  c.moveViewer(-1);
  assert.deepEqual(painted,['a1']);
  c.moveViewer(1);
  assert.equal(state.viewerPost.id,'b');
  assert.equal(el('viewerTitle').textContent,'2026.11.14 · B');
  assert.equal(el('viewerCaption').textContent,'second');
  assert.equal(mood.attrs['aria-pressed'],'false');
  assert.equal(mood.attrs['aria-label'],'이 글에 공감');
  c.moveViewer(1);c.moveViewer(1);
  assert.equal(state.viewerPost.id,'c');
  c.moveViewer(1);
  assert.deepEqual(painted,['a1','b1','b2','c1']);
  c.advanceViewer644();
  assert.deepEqual(painted,['a1','b1','b2','c1','a1']);
});
test('comment and picker belong to the visible post, preserving separate drafts and reply parent',()=>{
  const {open,c,state,el,sent,mood}=setup();
  state.replyTargets.a={id:'parent'};
  open(0);el('photoWrite').onclick();
  const input=el('photoMessage');
  input.value='초안 A';input.input();
  c.moveViewer(1);
  assert.equal(input.value,'');assert.equal(input.dataset.postId,undefined);
  el('photoSend').onclick();
  el('photoWrite').onclick();input.value='초안 B';input.input();
  c.moveViewer(1);
  assert.equal(input.dataset.postId,'b');assert.equal(input.value,'초안 B');
  el('photoSend').onclick();mood.onclick();
  c.moveViewer(-1);c.moveViewer(-1);el('photoWrite').onclick();
  assert.equal(input.value,'초안 A');assert.equal(input.placeholder,'답글 남기기');
  assert.deepEqual(sent,[['b','초안 B'],['picker','b',null,null,true]]);
});
test('delayed final Korean composition stays with A; closing prevents delayed movement',()=>{
  const {open,c,state,el,painted,step}=setup();
  open(0);el('photoWrite').onclick();
  state.composing=true;c.moveViewer(1);
  assert.equal(state.viewerPost.id,'a');
  el('photoMessage').value='좋아';state.composing=false;step();
  assert.equal(state.commentDrafts.a,'좋아');
  assert.equal(state.viewerPost.id,'b');
  el('photoWrite').onclick();state.composing=true;c.moveViewer(-1);
  c.closePhotoViewer();state.composing=false;step();
  assert.deepEqual(painted,['a1','b1']);assert.equal(state.viewerAlbum,null);
});
test('close returns to the latest photo, including when a new tile replaced it',()=>{
  const {open,c,buttons,step,focused,scrolled}=setup();
  open(2);c.moveViewer(1);
  const tile=buttons.at(-1);
  const replaced=tile.children[1]={...tile.children[1]};
  c.closePhotoViewer();step();
  assert.equal(focused.at(-1),replaced);assert.equal(scrolled.length,0);
  step();assert.equal(scrolled.at(-1),replaced);
});
test('after a browser scroll reset, retry only once for the same tile and same collection',()=>{
  for(const mode of ['reset','moved','new-focus','filter','visible']){
    const {open,c,step,focused}=setup();
    c.window.scrollY=0;
    open(0);c.moveViewer(1);c.closePhotoViewer();step();
    const button=focused.at(-1);
    let calls=0;
    button.scrollIntoView=()=>{calls++;c.window.scrollY=456;};
    step();
    assert.equal(calls,1);
    c.window.scrollY=mode==='moved'?123:0;
    if(mode==='filter')c.state.signature='changed';
    if(mode==='new-focus')c.document.activeElement=null;
    if(mode==='visible')button.getBoundingClientRect=()=>({top:200,bottom:300});
    step();
    assert.equal(calls,mode==='reset'?2:1);
  }
});
test('return scroll is cancelled when focus moves elsewhere before paint',()=>{
  const {open,c,step,scrolled}=setup();
  open(0);c.moveViewer(1);c.closePhotoViewer();step();
  c.document.activeElement=null;step();assert.equal(scrolled.length,0);
});
test('account or filter change and removed images invalidate the collection before actions or focus',()=>{
  for(const mode of ['account','filter','removed']){
    const {open,c,state,cache,step,sent,focused,mood}=setup();
    open(1);
    if(mode==='account')state.session=null;
    if(mode==='filter')state.signature='two';
    if(mode==='removed')cache.posts[1].images=[];
    mood.onclick();step();
    assert.equal(state.viewerAlbum,null);assert.equal(state.viewerPost,null);
    assert.equal(sent.length,0);assert.equal(focused.length,0);
    c.moveViewer(-1);assert.equal(state.viewerImages.length,0);
  }
});
test('ordinary post and record panel keep their original navigation boundaries',()=>{
  const {c,state,el,painted,cache}=setup();
  const post=cache.posts[1];
  c.openPhotoViewer(post.images,0,post);
  assert.equal(el('viewerTitle').textContent,'기록 사진');
  c.moveViewer(-1);state.viewerRecordOpen=true;c.moveViewer(1);
  assert.deepEqual(painted,['b1','b2']);assert.equal(state.viewerPost,post);
});

test('photo captions preserve whole emoji and sticker labels without editing the post',()=>{
  for(const tail of ['👍','👍🏿','👨‍👩‍👧','🇰🇷','[푹 자]','\u2063[푹 자]\u2063']){
    const {cache,el,open}=setup(),prefix='가'.repeat(99),original=prefix+tail+' 뒤';
    cache.posts[0].title='';
    cache.posts[0].body=original;
    open(0);
    assert.equal(el('viewerCaption').textContent,prefix+'…');
    assert.equal(cache.posts[0].body,original);
  }
});
