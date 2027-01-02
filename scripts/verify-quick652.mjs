// Synthetic records only. The quick sheet uses the same durable queue as the full care editor.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const read=name=>readFileSync(new URL('../src/modules/'+name+'.js',import.meta.url),'utf8');
const app=readFileSync(new URL('../src/app.js',import.meta.url),'utf8');
const code=[app.slice(app.indexOf('      var KST_OFFSET_MIN='),app.indexOf('      function uuid()')),read('nursery'),read('carequick'),
  read('experience').match(/^      function careInfo652\([^]*?^      }/m)[0]].join('\n');
const tick=()=>new Promise(r=>setImmediate(r));
function element(){
  const n={children:[],dataset:{},attrs:{},textContent:'',value:'',hidden:false,
    classList:{contains:k=>k==='hidden'&&n.hidden,toggle(k,v){if(k==='hidden')n.hidden=!!v;}},
    setAttribute(k,v){n.attrs[k]=v;},appendChild(x){n.children.push(x);x.parentNode=n;return x;},replaceChildren(...a){n.children=a;},
    addEventListener(){},querySelector:()=>n.sub??=element(),querySelectorAll:()=>[],focus(){}};
  return n;
}
function world(store=new Map()){
  let now=Date.parse('2027-01-02T03:10:30Z');
  class Clock extends Date{constructor(...a){super(...(a.length?a:[now]));}static now(){return now;}}
  const nodes={},el=id=>nodes[id]??=element(),requests=[],toasts=[],opened=[];let serial=0;
  const state={session:{token:'a'},home:{app:{pregnancy:{phase:'BORN',birthDate:'2026-12-20'}}},activeTab:'home',careHome:{rows:[null,null,null]}};
  const c=vm.createContext({state,el,Date:Clock,setTimeout:()=>1,clearTimeout(){},setInterval(){},navigator:{onLine:true},
    document:{createElement:element,addEventListener(){}},text:(n,t)=>n.textContent=t,hide:n=>n.hidden=true,show:n=>n.hidden=false,
    currentUserId:()=>state.session?state.session.token:'',storageGet:k=>store.get(k)??null,storageSet(k,v){if(c.full)return false;store.set(k,v);return true;},
    storageRemove:k=>store.delete(k),removeDeviceDraft:k=>store.delete(k),uuid:()=>'id'+(++serial),calendarDay:d=>Date.parse(d)/864e5,
    errorMessage:e=>e.message,reactionButton:(_,label,click)=>Object.assign(element(),{textContent:label,click}),
    openOverlaySheet:id=>opened.push(id),closeOverlaySheet(){},toast:(m,label,undo)=>toasts.push({m,undo}),unwrap:r=>r,
    renderLaborResume(){},updateCareHome(){},loadHome:async()=>{},shortcutPreferences:()=>({home:''}),
    callApi:async(name,args)=>{requests.push([name,args]);return {postId:'p'};}});
  vm.runInContext(code,c);
  el('careLastRows').parentNode=el('homeCareLast');
  c.renderFamilyActions=c.renderCareQueue=()=>{};
  c.openNursery=type=>opened.push('nursery:'+type);
  const pick=label=>{
    const all=n=>[n,...n.children.flatMap(all)],b=all(el('careQuickBody')).find(n=>n.textContent===label&&n.click);
    assert.ok(b,label);b.click();
  };
  return {c,state,store,requests,toasts,opened,pick,el,pass:ms=>now+=ms};
}
test('a diaper takes two taps, waits for undo and is then sent exactly once',async()=>{
  const w=world();w.c.openCareQuick('기저귀');assert.deepEqual(w.opened,['careQuick']);
  w.pick('대변');
  const [row]=w.c.readCareQueue();
  assert.equal(row.payload.title,'[육아] 기저귀');assert.equal(row.payload.body,'12:10 · 대변');assert.equal(row.payload.recordDate,'2027-01-02');
  assert.deepEqual({...row.payload.care},{type:'기저귀',time:'12:10',choice:'대변',amount:null,unit:'',length:null});
  assert.equal(await w.c.flushCareQueue(),'idle');assert.equal(w.requests.length,0,'held while undo is offered');
  w.pass(6001);assert.equal(await w.c.flushCareQueue(),'done');
  assert.deepEqual(w.requests.map(r=>r[0]),['apiStartPostV221','apiFinishPostV221']);
  assert.equal(w.requests[0][1][1].requestId,row.id);assert.equal(w.c.readCareQueue().length,0);
  assert.equal(w.toasts.length,1,'no second message for an ordinary send');
});
test('undo removes only its own unsent record, and never claims to undo a shared one',async()=>{
  const w=world();
  w.c.openCareQuick('기저귀');w.pick('소변');w.c.openCareQuick('수유');w.pick('모유');
  w.toasts[0].undo();assert.deepEqual([...w.c.readCareQueue().map(r=>r.type)],['수유']);
  w.pass(6001);await w.c.flushCareQueue();w.toasts[1].undo();
  assert.match(w.toasts.at(-1).m,/이미 공유됐어/);assert.equal(w.requests.length,2);
});
test('closing the app during the undo window keeps the record for the next start',async()=>{
  const store=new Map(),a=world(store);a.c.openCareQuick('수유');a.pick('모유');
  const b=world(store);b.pass(6001);assert.equal(await b.c.flushCareQueue(),'done');assert.equal(b.requests.length,2);
});
test('a clock moved backwards cannot hold a record forever',()=>{
  const w=world();
  assert.equal(w.c.careHeld652({hold:Date.parse('2027-01-02T03:10:33Z')}),true);
  assert.equal(w.c.careHeld652({hold:Date.parse('2027-01-02T09:00:00Z')}),false);
  assert.equal(w.c.careHeld652({}),false);
});
test('double taps, another account and a full device never create or lose a record',()=>{
  const w=world();w.c.openCareQuick('기저귀');const q=w.state.careQuick;
  w.c.saveCareQuick('소변','');w.state.careQuick=q;w.c.saveCareQuick('소변','');
  assert.equal(w.c.readCareQueue().length,1);
  w.c.openCareQuick('기저귀');w.state.session={token:'b'};w.c.saveCareQuick('소변','');assert.equal(w.c.readCareQueue().length,0);
  w.state.session={token:'a'};w.c.openCareQuick('기저귀');w.c.full=true;w.c.saveCareQuick('대변','');
  assert.equal(w.c.readCareQueue().length,1);assert.match(w.toasts.at(-1).m,/남기지 않았어/);assert.ok(w.state.careQuick,'the sheet stays open');
});
test('the last formula amount is offered, steps by ten and crosses midnight correctly',()=>{
  const w=world();
  w.state.careHome.rows=[{body:'11:00',info:'분유 · 80mL',recordDate:'2027-01-02'},null,null];
  w.c.openCareQuick('수유');w.pick('양 바꾸기');w.pick('+10');w.pick('10분 전');w.pick('분유 90mL 남기기');
  assert.equal(w.c.readCareQueue()[0].payload.body,'12:00 · 분유 · 90mL');
  w.pass(12*36e5-5*6e4);w.c.openCareQuick('수유');w.pick('30분 전');w.pick('모유');
  const p=w.c.readCareQueue()[1].payload;assert.equal(p.recordDate+' '+p.body,'2027-01-02 23:35 · 모유');
});
test('sleep measured on this phone becomes minutes, and undo resumes the timer',()=>{
  const w=world();w.c.openCareQuick('수면');w.pick('지금 잠들었어');assert.equal(w.c.readCareQueue().length,0);
  w.pass(95*6e4);w.c.openCareQuick('수면');w.pick('방금 깼어 · 1시간 35분');
  assert.equal(w.c.readCareQueue()[0].payload.body,'13:45 · 95분');assert.equal(w.c.sleepStart652(),0);
  w.toasts.at(-1).undo();assert.equal(w.c.readCareQueue().length,0);assert.ok(w.c.sleepStart652()>0);
  w.pass(25*36e5);assert.equal(w.c.sleepStart652(),0,'a forgotten timer expires after a day');
});
test('an unfinished full entry opens instead of being overwritten',()=>{
  const w=world();w.store.set('ilkong_nursery_v600_a',JSON.stringify({type:'수유',choice:'분유',amount:'70',date:'2027-01-02',time:'10:00'}));
  w.c.openCareQuick('수유');assert.deepEqual(w.opened,['nursery:수유']);
  w.c.openCareQuick('기저귀');assert.deepEqual(w.opened,['nursery:수유','careQuick']);
});
test('home shows elapsed time and only structured details, never a memo',()=>{
  const {c}=world();
  for(const [clock,label] of [['12:10','방금'],['11:20','50분 전'],['10:09','2시간 전'],['12:30','12:30']])assert.equal(c.careAgo652('2027-01-02',clock),label);
  assert.equal(c.careAgo652('2026-12-31','12:00'),'2일 전');
  assert.equal(c.careInfo652('06:10 · 분유 · 90mL\n비밀 메모'),'분유 · 90mL');assert.equal(c.careInfo652('06:10 · 60분'),'60분');
  assert.equal(c.careInfo652('06:10 자유롭게 쓴 메모'),'');assert.equal(c.careInfoText652('수면','60분'),'1시간 잤어');
});
test('an unsent record replaces an older shared one without hiding a newer one',()=>{
  const w=world();w.state.careHome.rows=[null,{body:'12:00',info:'소변',recordDate:'2027-01-02',authorId:'b'},null];
  w.c.openCareQuick('기저귀');w.pick('30분 전');w.pick('대변');assert.equal(w.c.careLatest652('기저귀',1).info,'소변');
  w.c.openCareQuick('기저귀');w.pick('대변');assert.equal(w.c.careLatest652('기저귀',1).info,'대변');
});
