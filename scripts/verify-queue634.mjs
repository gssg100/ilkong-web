import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import vm from 'node:vm';

const source=['home','nursery','outbox','stickers','poststickers'].map(name=>
  readFileSync(new URL('../src/modules/'+name+'.js',import.meta.url),'utf8')).join('\n');

function element(){
  const root={children:[],dataset:{},attributes:{},textContent:'',value:'',
    getAttribute(k){return this.attributes[k];},setAttribute(k,v){this.attributes[k]=v;},appendChild(n){this.children.push(n);},
    replaceChildren(...nodes){this.children=nodes;},classList:{toggle(k,v){root[k]=v;},contains(k){return !!root[k];}}};
  return root;
}
function setup(store=new Map()){
  const nodes={},el=id=>nodes[id]||=element(),calls=[];
  const state={session:{token:'a'},home:{app:{pregnancy:{phase:'BORN'}}},images:[],homeFromSnapshot:true,engagementBusy:{}};
  const c=vm.createContext({state,el,currentUserId:()=>state.session.token,navigator:{onLine:false},clearTimeout,
    document:{createElement:element},today:()=>'2026-01-01',text:(node,label)=>node.textContent=label,storageGet:key=>store.get(key),
    storageSet(key,value){store.set(key,value);return true;},removeDeviceDraft:key=>store.delete(key),
    reactionButton:(_,label,click)=>Object.assign(element(),{textContent:label,click}),
    renderOfflineBanner(){},renderLaborResume(){},updateCareHome(){},toast(){},unwrap:r=>r,
    loadHome:async()=>{},updateEngagement(){},callApi:async(fn,args)=>{
      if(fn==='apiStartPostV221')return {postId:args[1].requestId};
      if(fn==='apiFinishPostV221')calls.push(args[1]);
      else if(fn==='apiAddCommentV280')calls.push(args[4]);
      else throw Error('unexpected synthetic call');
      return {};
    }});
  vm.runInContext(source,c);
  c.readNursery=()=>null;c.hasCheckinDraft=()=>false;
  el('category').value='일상';
  return {c,state,el,calls,store};
}

function care(id,failed=false){
  return {id,at:id,error:failed?'보내기 실패':'',type:'수유',
    payload:{requestId:id,recordDate:'2026-01-01',body:'08:00 · 분유\n가상 메모',title:'[육아] 수유'}};
}
function comment(id,failed=false){
  return {id,at:id,kind:'comment',error:failed?'CONFLICT':'',earlier:[],postId:'p',parent:'',content:'가상 댓글'};
}

test('home and records use one unambiguous action for a queued post until the queue clears',()=>{
  const {c,state,el}=setup();
  for(const body of ['','가상 초안']){
    el('postBody').value=body;
    state.offlineQueued=true;c.renderHomeRecord();
    for(const id of ['quickWrite','libraryCompose','writePost645'])assert.equal(el(id).textContent,'전송 대기 글 확인');
    assert.equal(el('quickPhoto').hidden,true);
    assert.equal(el('writePhoto645').hidden,true);
    assert.equal(el('homeRecordStatus').textContent,'');
    state.offlineFlushBusy=true;c.renderHomeRecord();
    for(const id of ['quickWrite','quickPhoto','libraryCompose','writePost645','writePhoto645'])assert.equal(el(id).disabled,true);
    state.offlineFlushBusy=state.offlineQueued=false;c.renderHomeRecord();
    assert.equal(el('quickPhoto').hidden,false);
    assert.equal(el('writePhoto645').hidden,false);
    assert.equal(el('quickPhoto').attributes['aria-label'],body?'작성 중인 초안에 사진 추가':'사진');
    assert.equal(el('quickWrite').textContent,body?'이어서 쓰기':'기록 남기기');
  }
});

test('care counts distinguish mixed errors and keep original ordinal labels after a relaunch',()=>{
  const {c,store}=setup();
  c.writeCareQueue(c.careQueueKey(),[care('a'),care('b',true),care('c')]);
  const before=Array.from(store.entries());
  for(let i=0;i<2;i++){
    const {c,el}=setup(store);c.renderCareQueue();
    const label='확인 필요 1건 · 자동 전송 대기 2건';
    assert.equal(el('openNursery').textContent,'돌봄 · '+label+'　›');
    assert.equal(el('careQueue').children[0].textContent,label);
    assert.equal(el('queueTitle').textContent,label);
    for(const rows of [el('queueList').children,el('careQueue').children.slice(1)]){
      const labels=rows.slice(0,3).map(row=>row.children[0].textContent);
      assert.match(labels[0],/2번째[^]*확인 필요/);assert.match(labels[1],/1번째/);assert.match(labels[2],/3번째/);
      assert.doesNotMatch(labels.join(''),/가상 메모/);
      assert.equal(rows.at(-1).textContent,'지금 보내기');assert.equal(rows.at(-1).disabled,true);
    }
    assert.deepEqual(Array.from(store.entries()),before);
  }
});

test('manual-only errors offer retry and no misleading send-all action; busy controls are locked',()=>{
  const {c,el,state}=setup();
  c.writeCareQueue(c.careQueueKey(),[care('b',true)]);
  c.saveOutbox(c.outboxKey(),[comment('a',true)]);
  c.renderCareQueue();
  assert.equal(el('queueTitle').textContent,'확인 필요 2건');
  assert.equal(el('careQueue').children[0].textContent,'확인 필요 1건');
  assert.equal(el('queueList').children[0].children[1].textContent,'재시도');
  for(const root of ['queueList','careQueue'])assert.ok(!el(root).children.some(n=>n.textContent==='지금 보내기'));
  state.careFlush={};c.renderCareQueue();
  assert.equal(el('queueTitle').textContent,'확인 필요 2건');
  assert.equal(el('careQueue').children[1].children[1].disabled,true);
  assert.equal(el('queueList').children[0].children[1].disabled,true);
});

test('error-first rendering does not change chronological delivery or account ownership',async()=>{
  const {c,el,calls,state}=setup();
  c.writeCareQueue(c.careQueueKey(),[care('a'),care('d',true),care('e')]);
  c.saveOutbox(c.outboxKey(),[comment('b'),comment('c',true)]);
  c.renderCareQueue();
  assert.equal(el('queueTitle').textContent,'확인 필요 2건 · 자동 전송 대기 3건');
  assert.equal(c.sharedWaiting().map(r=>r.id).join(''),'abcde');
  const retry=el('queueList').children[0].children[1];
  assert.equal(retry.textContent,'재시도');
  state.session.token='b';c.renderCareQueue();retry.click();
  assert.equal(el('sharedQueue').hidden,true);assert.equal(el('careQueue').hidden,true);
  state.session.token='a';c.navigator.onLine=true;
  const pending=c.flushCareQueue();
  assert.equal(el('queueTitle').textContent,'확인 필요 2건 · 전송 중 · 남은 3건');
  await Promise.all([pending,c.flushCareQueue()]);
  assert.deepEqual(calls,['a','b','e']);assert.equal(c.sharedWaiting().map(r=>r.id).join(''),'cd');
  assert.equal(el('queueTitle').textContent,'확인 필요 2건');
  for(const id of ['c','d']){
    el('queueList').children[0].children[1].click();
    await c.flushCareQueue();
    assert.equal(calls.at(-1),id);
  }
  assert.deepEqual(calls,['a','b','e','c','d']);
  assert.equal(c.sharedWaiting().length,0);assert.equal(el('sharedQueue').hidden,true);
  assert.equal(el('careQueue').hidden,true);assert.doesNotMatch(el('openNursery').textContent,/확인 필요|전송 대기/);
});

test('ordinary waiting rows return to automatic delivery and preserve queued post options',()=>{
  const {c,el}=setup();
  c.saveOutbox(c.outboxKey(),[{id:'1',kind:'post',payload:{body:'가상 기록',imageCount:0}}]);
  c.renderOutbox();
  assert.equal(el('queueTitle').textContent,'자동 전송 대기 1건');
  assert.equal(el('queueList').children[0].children[1].textContent,'전송 대기 글 확인');
  assert.equal(el('queueList').children.at(-1).disabled,true);
  c.navigator.onLine=true;c.renderOutbox();
  assert.equal(el('queueList').children.at(-1).disabled,false);
});
