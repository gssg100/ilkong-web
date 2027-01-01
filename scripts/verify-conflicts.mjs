// 두 사람이 동시에 쓰거나 연결이 끊겼을 때 기록이 사라지거나 겹치지 않는지 모의 환경에서 확인한다.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
const read=file=>readFileSync(new URL('../src/'+file,import.meta.url),'utf8').replace(/\r\n/g,'\n');
const app=read('app.js'),fn=name=>app.match(new RegExp('^      function '+name+'\\([^]*?^      }','m'))[0];
const tick=async(n=12)=>{for(let i=0;i<n;i++)await new Promise(r=>setImmediate(r));};
const plain=value=>JSON.parse(JSON.stringify(value));

const merge=vm.createContext({});vm.runInContext(read('modules/merge.js'),merge);
const lines=(base,latest,mine)=>{const parts=plain(merge.mergeLines(base,latest,mine));return parts.some(p=>typeof p!=='string')?parts:parts.join('\n');};
test('lines added by each person are all kept, in either saving order',()=>{
  assert.equal(lines('','철분제?','무통?'),'철분제?\n무통?');
  assert.equal(lines('공통','공통\nA','공통\nB'),'공통\nA\nB');
  assert.equal(lines('공통','공통\nB','공통\nA'),'공통\nB\nA');
  assert.equal(lines('Q\nR','Q\nX\nR','Y\nQ\nR'),'Y\nQ\nX\nR');
});
test('one-sided edits, deletions and moves apply without a question',()=>{
  assert.equal(lines('Q\nR','Q\nR','R'),'R');
  assert.equal(lines('Q\nR','R','Q\nR\nZ'),'R\nZ');
  assert.equal(lines('A\nB','B\nA','A\nB\nC'),'B\nA\nC');
  assert.equal(lines('철분제 먹어도 돼?','철분제 계속 먹어도 돼?','철분제 먹어도 돼?\n운동은?'),'철분제 계속 먹어도 돼?\n운동은?');
});
test('the same line changed differently, or deleted and changed, is shown instead of guessed',()=>{
  assert.deepEqual(lines('철분제 먹어도 돼?','철분제 계속 먹어도 돼?','철분제 매일 먹어도 돼?'),[{latest:'철분제 계속 먹어도 돼?',mine:'철분제 매일 먹어도 돼?'}]);
  assert.deepEqual(lines('철분제 먹어도 돼?','','철분제 매일 먹어도 돼?'),[{latest:null,mine:'철분제 매일 먹어도 돼?'}]);
  assert.deepEqual(lines('Q','','[물어봄] Q'),[{latest:null,mine:'[물어봄] Q'}]);
  assert.equal(merge.mergedText(merge.mergeLines('철분제 먹어도 돼?','','철분제 매일 먹어도 돼?')),'철분제 매일 먹어도 돼?','both keeps the surviving line');
});
test('status marks, repeated questions and emoji keep their meaning',()=>{
  assert.equal(lines('Q','[물어봄] Q','Q\nB'),'[물어봄] Q\nB');
  assert.equal(lines('Q','[물어봄] Q','[다음에] Q'),'[물어봄] Q');
  assert.equal(lines('Q\nQ','Q\nQ','Q\nQ\nB'),'Q\nQ\nB');
  assert.equal(lines('','🫶 같은 질문','🫶 같은 질문'),'🫶 같은 질문');
  assert.equal(lines('','같은 질문','[물어봄] 같은 질문'),'[물어봄] 같은 질문');
  assert.equal(lines('👨‍👩‍👧 셋이','👨‍👩‍👧 셋이\n🍼','👨‍👩‍👧 셋이\n🧸'),'👨‍👩‍👧 셋이\n🍼\n🧸');
});
test('merging never loses a line that either person kept (random edits)',()=>{
  let seed=7;const rnd=n=>(seed=(seed*1103515245+12345)&0x7fffffff)%n;
  for(let round=0;round<600;round++){
    const base=Array.from({length:rnd(5)},(_,i)=>'기준'+i+' '+'가나다라마'[rnd(5)]);
    const edit=who=>{const out=[];base.forEach((l,i)=>{const r=rnd(6);if(r===0)return;out.push(r===1?who+' 완전히 새로 쓴 줄 '+i:l);if(rnd(5)===0)out.push(who+'추가'+i);});if(rnd(2))out.push(who+'끝');return out;};
    const a=edit('A'),b=edit('B'),parts=plain(merge.mergeLines(base.join('\n'),a.join('\n'),b.join('\n'))),text=merge.mergedText(parts).split('\n');
    for(const l of [...a,...b])if(!base.includes(l))assert.ok(text.includes(l),JSON.stringify({base,a,b,text}));
    for(const l of base)if(a.includes(l)&&b.includes(l))assert.ok(text.includes(l));
  }
});

function node(){
  const names=new Set(['hidden']);
  return {value:'',children:[],dataset:{},disabled:false,style:{},
    set innerHTML(v){this.children=[];},get innerHTML(){return '';},
    add(){},classList:{toggle(n,on){if(on===undefined?!names.has(n):on)names.add(n);else names.delete(n);},contains:n=>names.has(n),add:n=>names.add(n),remove:n=>names.delete(n)},
    append(...c){this.children.push(...c);},appendChild(c){this.children.push(c);return c;},replaceChildren(...c){this.children=c;},prepend(){},
    setAttribute(k,v){this[k]=v;},removeAttribute(k){delete this[k];},addEventListener(t,f){this['on'+t]=f;},focus(){},scrollIntoView(){},remove(){},querySelector(s){return s==='.sheet'?{}:null;},querySelectorAll(){return [];}};
}
function world(){
  const nodes={},store=new Map(),requests=[],toasts=[],timers=[];let uid=0;
  const c=vm.createContext({state:{session:{token:'A',user:{id:'JISU'}},home:{app:{pregnancy:{phase:'BORN'}}},commentOperations:{},careHome:{}},navigator:{onLine:true},
    user:'JISU',currentUserId:()=>c.user,el:id=>nodes[id]||=(node()),text:(n,v)=>{n.textContent=v;},hide:n=>n.classList.add('hidden'),show:n=>n.classList.remove('hidden'),
    storageGet:k=>store.has(k)?store.get(k):null,storageSet:(k,v)=>{if(c.full)return false;store.set(k,v);return true;},storageRemove:k=>store.delete(k),removeDeviceDraft:k=>{store.delete(k);return true;},
    document:{createElement:node,querySelectorAll:()=>[]},reactionButton:(cls,label,run)=>Object.assign(node(),{textContent:label,run}),
    toast:v=>toasts.push(v),confirm:()=>true,uuid:()=>'id-'+(++uid),today:()=>'2026-12-22',calendarDay:d=>Date.parse(d+'T12:00:00Z')/86400000,toKst:()=>new Date('2026-12-22T06:20:00Z'),
    formatKoreanDate:d=>d,openOverlaySheet(){},closeOverlaySheet(){},renderWeightChart(){},renderHomeAgenda(){},renderLaborResume(){},shortcutPreferences:()=>({}),updateCareHome(){},loadHome:async()=>{},
    escapeHtml:String,unwrap:v=>v,errorMessage:e=>e.message,setTimeout:(f,ms)=>{timers.push([f,ms]);return timers.length;},clearTimeout(){},Date,Math,Set,Option:function(v){this.value=v;},
    callApi(name,args){let resolve,reject;const promise=new Promise((a,b)=>{resolve=a;reject=b;});requests.push({name,args,resolve,reject});return promise;}});
  for(const file of ['merge','checkup','duo','preparation','nursery'])vm.runInContext(read('modules/'+file+'.js'),c);
  c.renderFamilyActions=()=>{};c.renderPreparationPlan=()=>{};c.loadCare=()=>{};
  return {c,nodes,store,requests,toasts,timers};
}
const conflict=()=>Object.assign(new Error('이미 노트가 있어'),{code:'CONFLICT'});
async function openNote(w,notes){w.c.openCheckupNotes('2026-12-23');w.requests.at(-1).resolve({notes});await tick();}
test('a note created by the partner first is merged and saved once more automatically',async()=>{
  const w=world();await openNote(w,[]);w.c.el('noteQuestions').value='무통?';w.c.saveCheckupNoteAction();
  w.requests.at(-1).reject(conflict());await tick();
  w.requests.at(-1).resolve({notes:[{id:'n',version:'v1',checkupDate:'2026-12-23',questions:'철분제?'}]});await tick();
  const again=w.requests.at(-1);assert.equal(again.name,'apiSaveCheckupNoteV310');
  assert.equal(again.args[1].noteId,'n');assert.equal(again.args[1].version,'v1');assert.equal(again.args[1].questions,'철분제?\n무통?');
  // Changing yet again stops the automatic retry. The merged text stays on this device.
  again.reject(conflict());await tick();
  assert.equal(w.requests.at(-1),again);assert.equal(w.c.noteState.conflict,true);assert.equal(w.c.el('noteQuestions').value,'철분제?\n무통?');
  assert.ok([...w.store.keys()].some(k=>k.includes('checkup_draft_JISU')));
});
test('merging past 3,000 characters stops with the original text kept',async()=>{
  const w=world(),mine='나'.repeat(2000);await openNote(w,[]);w.c.el('noteQuestions').value=mine;w.c.saveCheckupNoteAction();
  w.requests.at(-1).reject(conflict());await tick();
  const n=w.requests.length;w.requests.at(-1).resolve({notes:[{id:'n',version:'v1',checkupDate:'2026-12-23',questions:'가'.repeat(2000)}]});await tick();
  assert.equal(w.requests.length,n);assert.equal(w.c.el('noteQuestions').value,mine);assert.match(w.c.el('noteStatus').textContent,/3,000자/);
});
test('overlapping measurements wait for a choice and nothing is saved before it',async()=>{
  const w=world(),note={id:'n',version:'v1',checkupDate:'2026-12-23',questions:'Q',weight:'58'};await openNote(w,[note]);
  w.c.el('noteWeight').value='59';w.c.saveCheckupNoteAction();w.requests.at(-1).reject(conflict());await tick();
  const n=w.requests.length;w.requests.at(-1).resolve({notes:[{...note,version:'v2',weight:'60',result:'좋아'}]});await tick();
  assert.equal(w.requests.length,n);assert.equal(w.c.noteState.merge.choices.length,1);
  w.c.noteState.merge.choices[0].pick='latest';assert.deepEqual(plain(w.c.mergedNoteValues(w.c.noteState.merge)),{weight:'60',bloodPressure:'',babySize:'',questions:'Q',result:'좋아'});
});

const care=(w,type,amount='')=>{const c=w.c;c.switchCare(c.state.nursery,type);c.el('careDate').value='2026-12-22';c.el('careTime').value='01:00';c.el('careValue').value=amount;c.state.nursery.dirty=true;c.state.nursery.savedAt=0;return c.saveCare();};
const queue=w=>JSON.parse(w.store.get('ilkong_care_queue_v672_'+w.c.user)||'[]');
test('offline care entries queue in order and each is sent exactly once after reconnecting',async()=>{
  const w=world();w.c.navigator.onLine=false;w.c.openNursery();
  await care(w,'수유','130');await care(w,'기저귀');await care(w,'수면','40');
  assert.equal(w.requests.length,0);assert.deepEqual(queue(w).map(r=>r.type),['수유','기저귀','수면']);assert.match(w.c.el('careStatus').textContent,/이 기기에 보관했어/);
  w.c.navigator.onLine=true;const run=w.c.flushCareQueue();assert.equal(w.c.flushCareQueue(),run,'overlapping triggers share one run');
  const ids=queue(w).map(r=>r.id);
  for(let i=0;i<3;i++){await tick();const s=w.requests.at(-1);assert.equal(s.name,'apiStartPostV221');assert.equal(s.args[1].requestId,ids[i]);s.resolve({postId:'p'+i});await tick();assert.equal(w.requests.at(-1).name,'apiFinishPostV221');w.requests.at(-1).resolve({});}
  await run;assert.equal(w.requests.length,6);assert.deepEqual(queue(w),[]);
});
test('a lost answer resumes with the same number, from the step that was reached',async()=>{
  const w=world();w.c.openNursery();care(w,'수유','90');await tick();const id=w.requests[0].args[1].requestId;
  w.requests[0].reject(new Error('Failed to fetch'));await tick();assert.equal(queue(w)[0].id,id);
  w.c.flushCareQueue();await tick();assert.equal(w.requests[1].args[1].requestId,id);w.requests[1].resolve({postId:'p'});await tick();w.requests[2].reject(new Error('Failed to fetch'));await tick();
  assert.equal(queue(w)[0].postId,'p');w.c.flushCareQueue();await tick();assert.equal(w.requests[3].name,'apiFinishPostV221');assert.equal(w.requests[3].args[1],'p');
});
test('a refused entry is set aside with its reason while later entries are still sent',async()=>{
  const w=world();w.c.navigator.onLine=false;w.c.openNursery();await care(w,'수유','90');await care(w,'기저귀');w.c.navigator.onLine=true;
  w.c.flushCareQueue();await tick();w.requests[0].reject(Object.assign(new Error('날짜를 확인해 줘.'),{code:'VALIDATION'}));await tick();w.requests[1].resolve({postId:'p'});await tick();w.requests[2].resolve({});await tick();
  assert.deepEqual(queue(w).map(r=>[r.type,r.error]),[['수유','날짜를 확인해 줘.']]);
});
test('care queues belong to one account and a late answer cannot touch another',async()=>{
  const w=world();w.c.openNursery();care(w,'수유','90');await tick();
  w.c.user='HAKONG';w.c.state.session={token:'B',user:{id:'HAKONG'}};assert.deepEqual(plain(w.c.readCareQueue()),[]);
  w.requests[0].resolve({postId:'p'});await tick();assert.equal(w.requests.length,1);assert.equal(queue(w).length,0);w.c.user='JISU';assert.equal(queue(w)[0].postId,'p');
});
test('when the device cannot store the entry it is not sent and the input stays',async()=>{
  const w=world();w.c.openNursery();w.c.full=true;await care(w,'수유','90');
  assert.equal(w.requests.length,0);assert.equal(w.c.el('careValue').value,'90');assert.match(w.c.el('careStatus').textContent,/보내지 않았어/);
});
test('the locked draft from v6.7.1 moves to the queue once and other drafts remain',()=>{
  const w=world(),payload={requestId:'old-1',title:'[육아] 수유',body:'01:00',recordDate:'2026-12-22'};
  w.store.set('ilkong_nursery_v600_JISU',JSON.stringify({type:'수유',pending:payload,drafts:{수유:{type:'수유',pending:payload},기저귀:{type:'기저귀',memo:'메모',pending:null}}}));
  w.c.moveOldCare();w.c.moveOldCare();
  assert.deepEqual(queue(w).map(r=>r.id),['old-1']);assert.deepEqual(Object.keys(w.c.readNursery().drafts),['기저귀']);
});

const task=(id,extra={})=>({id,title:id,done:false,owner:'함께',dueDate:'',certainty:'confirmed',note:'',...extra});
function plan(w,version,tasks){w.c.preparationState.owner='A';w.c.preparationState.plan={version,data:{tasks}};return w.c.preparationState.plan.data.tasks;}
test('completing different tasks at once keeps both; only my change is reapplied',async()=>{
  const w=world(),[,mine]=plan(w,1,[task('a'),task('b')]),done=w.c.changeTask(mine,{done:true},'완료');await tick();
  w.requests[0].reject(conflict());await tick();w.requests[1].resolve({plan:{version:2,data:{tasks:[task('a',{done:true}),task('b'),task('c')]}}});await tick();
  const sent=w.requests[2];assert.equal(sent.args[2],2);assert.deepEqual(plain(sent.args[1].tasks).map(t=>[t.id,t.done]),[['a',true],['b',true],['c',false]]);
  sent.resolve({plan:{version:3,data:{tasks:sent.args[1].tasks}}});assert.equal((await done).ok,true);
});
for(const [name,latest,expected] of [['deleted',[],/지웠어/],['changed',[task('b',{note:'새 메모'})],/먼저 바꿨어/],['already done',[task('b',{done:true,note:'x'})],null]])
  test('a task '+name+' by the partner is never overwritten',async()=>{
    const w=world(),[mine]=plan(w,1,[task('b')]),done=w.c.changeTask(mine,{done:true});await tick();
    w.requests[0].reject(conflict());await tick();w.requests[1].resolve({plan:{version:2,data:{tasks:latest}}});await tick();
    const result=await done;assert.equal(w.requests.length,2);assert.equal(result.ok,!expected);if(expected){assert.match(result.reason,expected);assert.match(w.c.preparationState.taskNotice,expected);}
  });
test('the first claim wins and the second person learns who has the task',async()=>{
  const w=world();w.c.user='HAKONG';const [mine]=plan(w,1,[task('b')]),done=w.c.changeTask(mine,{owner:'엄마'});await tick();
  w.requests[0].reject(conflict());await tick();w.requests[1].resolve({plan:{version:2,data:{tasks:[task('b',{owner:'아빠'})]}}});
  assert.match((await done).reason,/먼저 맡았어.*아빠/);
});

test('an edited retry carries every earlier request number and an unchanged retry keeps its own',async()=>{
  const w=world(),c=w.c;Object.assign(c.state,{engagementBusy:{},openComments:{},replyTargets:{},commentDrafts:{}});
  Object.assign(c,{findPost:()=>({comments:[]}),setEngagementBusy(){},resizeCommentInput(){},updateEngagement(){},forgetLater(){},threadRoot:()=>node(),cssEscape:v=>v});
  vm.runInContext(read('modules/conversation.js'),c);c.replyStatus=()=>{};vm.runInContext(fn('rememberCommentDraft')+fn('addCommentAction'),c);
  const input=Object.assign(node(),{isConnected:true,getAttribute:()=>'p',value:'첫 내용'});
  const send=()=>{c.addCommentAction('p',input.value,input);return w.requests.at(-1).args;};
  const first=send();w.requests.at(-1).reject(new Error('Failed to fetch'));await tick();
  assert.deepEqual(plain(send()),plain(first));w.requests.at(-1).reject(new Error('x'));await tick();
  input.value='';c.rememberCommentDraft(input);input.value='고친 내용';c.rememberCommentDraft(input);
  const second=send();assert.notEqual(second[4],first[4]);assert.deepEqual(plain(second[5]),[first[4]]);w.requests.at(-1).reject(new Error('x'));await tick();
  input.value='또 고친 내용';c.rememberCommentDraft(input);assert.deepEqual(plain(send()[5]),[first[4],second[4]]);w.requests.at(-1).resolve({});await tick();
  input.value='다음 댓글';c.rememberCommentDraft(input);assert.equal(send().length,5,'a finished comment leaves nothing behind');
});
function replyWorld(){
  const w=world(),c=w.c,s=c.state,id='p';
  const reset=()=>Object.assign(s,{threadStore:null,replyTargets:{},commentDrafts:{},commentOperations:{}});
  reset();Object.assign(s,{engagementBusy:{},openComments:{}});
  const target={id:'c',authorName:'B',content:'가상 질문'};
  const post={id,comments:[target]},card=Object.assign(node(),{getAttribute:()=>id});
  const input=Object.assign(node(),{isConnected:true,getAttribute:()=>id,closest:()=>card,dataset:{postId:id}});
  c.el('feed').querySelectorAll=sel=>sel.includes('.comment-input')?[input]:[];
  c.el('appPage').querySelector=()=>null;
  Object.assign(c,{window:{},isImeComposing:()=>!!input.composing,previewText:String,stickerText:String,
    renderReplyTarget(){},syncPhotoDraft(id,value){w.synced=[id,value];},findPost:()=>post,setEngagementBusy(){},
    resizeCommentInput(){},updateEngagement(){},forgetLater(){},cssEscape:String,closeSettingsInner(){}});
  vm.runInContext(read('modules/conversation.js')+fn('rememberCommentDraft')+fn('captureFeedView')+fn('addCommentAction'),c);
  c.keepReplyVisible=c.replyStatus=()=>{};
  const choose=comment=>c.selectReply(id,comment,input);
  const type=value=>{input.value=value;c.rememberCommentDraft(input);};
  const reload=()=>{reset();c.restoreThread(post);input.value=s.commentDrafts[id]||'';};
  return Object.assign(w,{s,target,post,input,choose,type,reload});
}
test('cancelled reply stays in the inbox without reattaching on tab switch, restart or account change',()=>{
  const {c,s,post,input,choose,type,target,reload}=replyWorld();
  choose(target);type('가상 답글');choose(null);
  assert.equal(input.value,'');
  c.captureFeedView();c.restoreThread(post);
  assert.equal(s.replyTargets.p,undefined);assert.equal(s.commentDrafts.p||'','');
  reload();assert.equal(s.replyTargets.p,undefined);assert.equal(input.value,'');
  const owner=c.user;
  c.user='B';reload();assert.equal(c.threadDrafts().length,0);
  c.user=owner;reload();assert.equal(s.replyTargets.p,undefined);
  const inbox=node();let selected;
  c.openDiscussion=(id,parent,{draft})=>{selected=[id,parent,draft.value];};
  c.showThreadDrafts(inbox);inbox.children[0].children[0].run();
  assert.deepEqual(selected,['p','c','가상 답글']);
  choose(target);assert.equal(input.value,'가상 답글');
  reload();assert.equal(s.replyTargets.p.id,'c');assert.equal(input.value,'가상 답글');
});
test('photo and feed preserve separate plain and targeted drafts while editing, composing and switching',()=>{
  const w=replyWorld(),{c,s,input,choose,type,target,reload}=w;
  c.writeThreadDraft('q','c','다른 글',false);
  c.writeThreadDraft('p','c','수정 초안',true,{original:'원래 댓글'});
  type('일반 댓글');choose(target);type('〔일콩·푹 자〕');
  choose({...target,id:'second'});type('두 번째 답글');
  input.id='photoMessage';input.composing=true;choose(null);
  assert.equal(s.replyTargets.p.id,'second');assert.equal(input.value,'두 번째 답글');
  input.composing=false;choose(null);assert.deepEqual(w.synced,['p','일반 댓글']);
  reload();assert.equal(input.value,'일반 댓글');assert.equal(s.replyTargets.p,undefined);
  choose(target);reload();assert.equal(s.replyTargets.p.id,'c');assert.equal(input.value,'〔일콩·푹 자〕');
  choose(null);type('');reload();assert.equal(s.replyTargets.p,undefined);assert.equal(input.value,'');
  assert.equal(c.draftFor('p','second').value,'두 번째 답글');
  assert.equal(c.draftFor('p','c',true).original,'원래 댓글');
  c.restoreThread({id:'q'});assert.equal(s.replyTargets.q.id,'c');assert.equal(s.commentDrafts.q,'다른 글');
});
test('a failed photo reply preserves the actual feed expansion, retries with the same ID and updates both editors',async()=>{
  for(const open of [false,true]){
    const {c,s,input,type,requests}=replyWorld();
    s.openComments.p=open;
    input.id='photoMessage';type('가상 댓글');
    const feed=node(),painted=[];
    c.threadRoot=()=>({querySelector:()=>feed});
    c.replyStatus=n=>painted.push(n);
    c.addCommentAction('p',input.value,input);
    assert.equal(s.openComments.p,open);
    requests[0].reject(Error('mock'));await tick();
    assert.deepEqual(painted,[input,feed]);
    assert.equal(s.openComments.p,open);
    assert.equal(c.draftFor('p','').value,'가상 댓글');
    assert.equal(c.draftFor('p','').operation,requests[0].args[4]);
    input.id='';c.addCommentAction('p',input.value,input);
    assert.deepEqual(plain(requests[1].args),plain(requests[0].args));
    requests[1].resolve({});await tick();
    assert.equal(c.threadDrafts().length,0);
  }
});
test('a cancelled uncertain reply keeps its retry identity and a new plain comment stays independent',async()=>{
  const {c,s,input,choose,type,target,reload,requests}=replyWorld();
  const send=()=>{c.addCommentAction('p',input.value,input);return requests.at(-1);};
  choose(target);type('확인 대기');const first=send();first.reject(Error('offline'));await tick();
  choose(null);reload();type('일반 댓글');
  const normal=send();assert.equal(normal.args[3],'');assert.notEqual(normal.args[4],first.args[4]);assert.equal(normal.args.length,5);
  normal.resolve({});await tick();reload();assert.equal(s.replyTargets.p,undefined);assert.equal(input.value,'');
  choose(target);assert.equal(input.value,'확인 대기');const again=send();
  assert.deepEqual(plain(again.args),plain(first.args));again.resolve({});await tick();
  assert.equal(c.threadDrafts().length,0);
});
test('browser and database wording never reaches the family',()=>{
  const c=vm.createContext({});vm.runInContext(fn('errorMessage'),c);
  for(const raw of [new TypeError('Failed to fetch'),new TypeError('Load failed'),{message:'[object Object]'},{},null,new Error('duplicate key value violates "ux_ilkong"'),Object.assign(new Error('signal is aborted'),{name:'AbortError'})]){
    const shown=c.errorMessage(raw);assert.match(shown,/[가-힣]/);assert.doesNotMatch(shown,/object|fetch|ilkong|aborted|Load/);
  }
  assert.equal(c.errorMessage(new Error('Exception: PIN이 달라.')),'PIN이 달라.');
});
