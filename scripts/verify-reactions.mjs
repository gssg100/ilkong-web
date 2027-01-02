import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const source=readFileSync(new URL('../src/modules/reactions.js',import.meta.url),'utf8');
function fixture(){
  const state={session:{token:'A'},engagementBusy:{}};
  const calls=[],updates=[],notices=[];
  const post={id:'p',reactions:{my:'😂'},comments:[{id:'r',reactions:{my:'🤗'}},{id:'d',deleted:true}]};
  const ctx=vm.createContext({
    state,Event,findPost:()=>post,uuid:()=>'request',cssEscape:v=>v,unwrap:v=>v,
    el:()=>({querySelector:()=>null}),isImeComposing:()=>false,toast:v=>notices.push(v),
    setEngagementBusy:(id,busy)=>state.engagementBusy[id]=busy,
    callApi:async(name,args)=>{calls.push([name,...args]);return post;},
    updateEngagement:(id,data)=>updates.push([id,data]),errorMessage:e=>e.message,refreshHome:()=>{}
  });
  vm.runInContext(source,ctx);
  return {state,calls,updates,notices,ctx};
}
const settled=()=>new Promise(resolve=>setImmediate(resolve));
test('six reactions, including fallback names for legacy count-only pages',()=>{
  const {ctx}=fixture();
  assert.deepEqual(Array.from(ctx.reactionOptions,o=>o[0]),['🫶','😂','🥹','❤️','🤗','💪']);
  const both=ctx.reactionPeople({counts:{'😂':2},my:'😂'});
  assert.equal(both.length,2);
  assert.equal(both.filter(p=>p.mine).length,1);
});
test('post and reply scopes remain distinct and a second tap in flight is ignored',async()=>{
  const {ctx,calls,updates,notices}=fixture();
  ctx.toggleReactionAction('p','🤗','r');
  ctx.toggleReactionAction('p','❤️','r');
  await settled();
  ctx.toggleReactionAction('p','💪');
  await settled();
  ctx.toggleReactionAction('p','❤️','r');
  await settled();
  ctx.toggleReactionAction('p','🥹','d');
  ctx.toggleReactionAction('p','🥹','missing');
  assert.deepEqual(calls,[
    ['apiSetCommentReactionV620','A','p','','request','r'],
    ['apiSetReactionV280','A','p','💪','request'],
    ['apiSetCommentReactionV620','A','p','❤️','request','r']
  ]);
  assert.equal(updates.length,3);
  assert.deepEqual(notices.slice(0,3),['내 공감을 취소했어.','내 공감을 “힘내”로 바꿨어.','내 공감을 “사랑해”로 바꿨어.']);
});
test('an account switch drops a late response and a failed request unlocks without claiming success',async()=>{
  const {ctx,state,updates,notices}=fixture();
  ctx.toggleReactionAction('p','🤗','r');
  state.session={token:'B'};state.engagementBusy={};
  await settled();
  assert.equal(updates.length+notices.length,0);
  ctx.callApi=async()=>{throw Error('offline');};
  ctx.toggleReactionAction('p','💪','r');await settled();
  assert.equal(state.engagementBusy.p,false);
  assert.equal(updates.length,0);
  assert.match(notices[0],/offline/);
});
test('emoji insertion replaces only the selection and rejects a partial emoji at the length limit',()=>{
  const {ctx,calls}=fixture();let events=0;
  const input={value:'하나 둘',selectionStart:2,selectionEnd:3,isConnected:true,maxLength:300,
    setRangeText(s,a,b){this.value=this.value.slice(0,a)+s+this.value.slice(b);},
    dispatchEvent(e){assert.equal(e.type,'input');events++;},focus(){}};
  ctx.insertReplyEmoji(input,'❤️');
  assert.equal(input.value,'하나❤️둘');
  input.value='가'.repeat(299);input.selectionStart=input.selectionEnd=299;
  ctx.insertReplyEmoji(input,'🤗');
  assert.equal(input.value.length,299);assert.equal(events,1);assert.equal(calls.length,0);
});

test('adding a first reaction quotes the expression and leaves its stored emoji untouched',async()=>{
  const {ctx,calls,notices}=fixture();
  ctx.findPost('p').reactions={my:''};
  ctx.toggleReactionAction('p','🫶');
  await settled();
  assert.equal(calls[0][3],'🫶');
  assert.deepEqual(notices,['“고마워”로 공감했어.']);
});

test('queued stickers have a readable preview without changing queued text or ordinary posts',()=>{
  const raw='어서 와 〔일콩·내가 할게〕';
  const waiting=[{kind:'comment',parent:'c',content:raw},{kind:'post',payload:{body:raw}}];
  function node(){
    return {children:[],classList:{toggle(){}},replaceChildren(){},appendChild(n){this.children.push(n);},append(...ns){this.children.push(...ns);}};
  }
  const list=node(),nodes={queueList:list,sharedQueue:node(),queueTitle:node()};
  const ctx=vm.createContext({document:{createElement:node},el:id=>nodes[id],state:{},
    currentUserId:()=>1,careHeld652:()=>false,sharedWaiting:()=>waiting,careQueueLabels:()=>new Map(),renderOfflineBanner(){},
    text:(el,s)=>{el.textContent=s;},navigator:{onLine:false},reactionButton:()=>node()});
  const read=name=>readFileSync(new URL('../src/modules/'+name+'.js',import.meta.url),'utf8');
  const outbox=read('outbox').match(/^      function renderOutbox\(\)\{[^]*?^      }/m);
  assert.ok(outbox);
  const queueDisplay=read('nursery').match(/^      function queueDisplay\(rows,busy\)\{[^]*?^      }/m);
  assert.ok(queueDisplay);
  vm.runInContext(read('stickers')+read('poststickers')+queueDisplay[0]+outbox[0],ctx);
  const sourceText='가상 \u2063[푹 자]\u2063';
  waiting.push({kind:'post',payload:{body:sourceText}});
  ctx.renderOutbox();
  assert.equal(list.children[0].children[0].textContent,'답글 · 어서 와 [내가 할게]');
  assert.equal(list.children[1].children[0].textContent,'기록 · '+raw);
  assert.equal(waiting[0].content,raw);
  assert.equal(list.children[2].children[0].textContent,'기록 · 가상 [푹 자]');
  assert.equal(waiting[2].payload.body,sourceText);
});

function pickerFixture(){
  const nodes={},picks=[],inserted=[];
  function element(){
    return {children:[],attrs:{},dataset:{},classList:{contains:()=>false},isConnected:true,
      replaceChildren(...values){this.children=values;},appendChild(v){this.children.push(v);},
      append(...v){this.children.push(...v);},contains(v){return this.children.includes(v);},
      setAttribute(k,v){this.attrs[k]=v;},addEventListener(k,fn){this[k]=fn;},
      showModal(){this.open=true;},close(){this.open=false;},getClientRects(){return [{}];}};
  }
  const el=id=>nodes[id]??=element();
  const post={id:'p',body:'가상 글',reactions:{my:'❤️'}};
  const state={session:{token:'mock'},engagementBusy:{},viewerPost:post,replyTargets:{}};
  const ctx=vm.createContext({state,el,document:{createElement:element},text:(node,s)=>node.textContent=s,
    currentUserId:()=>1,photoTargetReady:()=>true});
  vm.runInContext(source+['stickers','poststickers'].map(name=>readFileSync(new URL('../src/modules/'+name+'.js',import.meta.url),'utf8')).join('\n'),ctx);
  ctx.toggleReactionAction=(...args)=>picks.push(args);
  ctx.insertReplyEmoji=(_,v)=>inserted.push(v);
  return {ctx,post,state,el,element,picks,inserted};
}

test('one opener per target, six consistent choices, actual target named even for a pair',()=>{
  const {ctx,post,el,element,picks}=pickerFixture();
  for(const [kind,id,parentId] of [['글','',''],['댓글','c',''],['답글','r','c']]){
    const target=id?{id,parentId,content:'가상 댓글'}:post;
    target.reactions={my:'❤️',counts:{'❤️':1,'💪':1}};
    const root=element();
    ctx.paintPeople(root,target.reactions,post,id?target:null);
    assert.equal(root.children.length,1);
    assert.match(root.children[0].attrs['aria-label'],/내 공감 · 사랑해/);
    const before=picks.length;
    root.children[0].click();
    assert.equal(picks.length,before);
    assert.equal(el('reactionTitle').textContent,'이 '+kind+'에 공감');
    assert.match(el('reactionHelp').textContent,/바로.*취소/);
    const list=el('reactionChoices').children;
    assert.deepEqual(list.map(b=>b.children[1].textContent),['고마워','웃겨','감동이야','사랑해','안아줄게','힘내']);
    assert.equal(list[3].attrs['aria-pressed'],'true');
    list[0].click();list[0].click();
    assert.equal(picks.length,before+1);
    assert.deepEqual(picks.at(-1),['p','🫶',id]);
  }
});

test('stale photo, expired session and an old picker button cannot submit a reaction',()=>{
  const {ctx,post,state,el,picks}=pickerFixture();
  const pick=()=>{ctx.openReactionPicker(post,null,null,true);return el('reactionChoices').children[0];};
  const stale=pick();state.viewerPost={id:'other'};stale.click();
  state.viewerPost=post;
  const closed=pick();el('reactionPicker').close();
  const expired=pick();closed.click();
  state.session={token:'different'};expired.click();
  assert.deepEqual(picks,[]);
});

test('reply drawings and native emoji go into the intended draft only, including dialog reuse',()=>{
  const {ctx,post,state,el,element,picks,inserted}=pickerFixture();
  const input=element();input.dataset.postId=post.id;
  state.replyTargets.p={id:'c'};
  ctx.openReactionPicker(post,null,input);
  assert.equal(el('reactionTitle').textContent,'답글에 그림 넣기');
  assert.match(el('reactionHelp').textContent,/등록/);
  const tabs=el('beanStage').children[0].children;
  assert.deepEqual(tabs.map(b=>b.textContent),['그림','성장','이모지']);
  tabs[2].click();
  const emoji=el('reactionChoices').children[0];
  assert.equal(emoji.textContent,'🫶');
  assert.equal(emoji.attrs['aria-label'],'두 손 하트 넣기');
  emoji.click();
  assert.deepEqual(inserted,['🫶']);
  ctx.openReactionPicker(post,null,input);
  const sticker=el('reactionChoices').children[1];
  state.replyTargets.p={id:'other'};sticker.click();
  ctx.openReactionPicker(post,null,input);
  const old=el('reactionChoices').children[1];el('reactionPicker').close();
  ctx.openReactionPicker(post);old.click();
  assert.equal(el('reactionPicker').open,true);
  assert.deepEqual(inserted,['🫶']);
  assert.deepEqual(picks,[]);
});
