import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';

const code=readFileSync(new URL('../src/modules/nursery.js',import.meta.url),'utf8');
const plain=v=>JSON.parse(JSON.stringify(v));
const tick=()=>new Promise(resolve=>setImmediate(resolve));
function elStub(){
  const names=new Set();
  return {classList:{contains:k=>names.has(k),add:k=>names.add(k),remove:k=>names.delete(k),
    toggle(k,on){if(on)names.add(k);else names.delete(k);}},
    children:[],textContent:'',value:'',dataset:{},add(opt){if(!this.value)this.value=opt.value;},
    replaceChildren(){this.children=[];this.textContent='';this.value='';},
    append(...list){this.children.push(...list);},appendChild(node){this.append(node);}};
}
const day='2026-12-26';
const draft={type:'수유',choice:'분유',date:day,time:'09:15',amount:'',length:'',memo:'기록'};
function totals(key=day,props={}){
  return {day:key,feeds:0,milkMl:0,milkMissing:0,meals:0,foodGrams:0,foodMissing:0,
    diapers:0,wet:0,dirty:0,sleeps:0,sleepMinutes:0,legacy:0,...props};
}
function world(){
  const nodes={},events={},jobs=[],requests=[],store=new Map(),el=id=>nodes[id]||=elStub();
  const care={owner:'a',drafts:{},posts:[],seq:0},state={nursery:care,session:{token:'a'}};
  const c=vm.createContext({
    el,state,navigator:{onLine:true},Date,clearTimeout,
    today:()=>day,calendarDay:d=>Date.parse(d)/86400000,toKst:()=>new Date(day+'T10:00Z'),uuid:()=>'id',
    currentUserId:()=>state.session.token,toast(){},unwrap:v=>v,openLaborTimer(){},
    document:{createElement:elStub,querySelectorAll:()=>[],addEventListener:(event,f)=>events[event]=f},
    window:{addEventListener:(event,f)=>events[event]=f},
    hide:n=>n.classList.add('hidden'),show:n=>n.classList.remove('hidden'),
    text:(n,value)=>n.textContent=value,Option:function(label,value){this.value=value;},
    pagedRequest(op,params){return new Promise((resolve,reject)=>jobs.push({op,params,resolve,reject}));},
    storageGet:k=>store.get(k),storageSet(k,v){store.set(k,v);return true;},
    removeDeviceDraft(k){store.delete(k);return true;},
    callApi:async(name,args)=>{requests.push([name,args]);return {postId:'p'};},loadHome:async()=>{}
  });
  vm.runInContext(code,c);
  c.careListAnchor=()=>()=>{};
  c.renderCareQueue=c.renderFamilyActions=c.loadCare=()=>{};
  c.fillCare(care,draft);
  c.bindNursery();
  const rows=()=>el('careDailyBody').children.map(row=>row.children.map(n=>n.textContent));
  return {c,el,care,state,events,jobs,requests,rows};
}
test('the first measurement on a clean form follows the current KST minute and the new day',()=>{
  const {c,care,el,jobs}=world();
  c.fillCare(care,null,'수유');
  c.loadCareDay(care,day);
  c.today=()=> '2026-12-27';c.careNow=()=> '00:01';
  el('careValue').value='40';
  el('careFields').oninput({target:el('careValue')});
  const record=c.carePayload(c.careSnapshot());
  assert.equal(record.recordDate,'2026-12-27');
  assert.equal(record.care.time,'00:01');
  assert.equal(record.care.amount,40);
  assert.equal(el('careDate').max,'2026-12-27');
  assert.equal(jobs.at(-1).params.day,'2026-12-27');
  c.refreshCareClock();assert.equal(jobs.length,2);
});
test('a resumed draft keeps the original date and time while the current day moves forward',()=>{
  const {c,care,el,events,jobs}=world();c.loadCareDay(care,day);
  c.today=()=> '2026-12-27';c.careNow=()=> '00:05';events.visibilitychange();
  assert.equal(el('careDate').value,day);
  assert.equal(el('careTime').value,draft.time);
  assert.equal(el('careDate').max,'2026-12-27');
  assert.equal(jobs.at(-1).params.day,'2026-12-27');
  assert.equal(el('careMemo').value,draft.memo);
});
test('future limits advance without moving historical summaries on reconnect or resume',()=>{
  const {c,care,el,events,jobs}=world();
  c.loadCareDay(care,'2026-12-21');
  c.today=()=> '2026-12-27';events.online();events.visibilitychange();
  assert.equal(jobs.length,2);assert.equal(jobs.at(-1).params.day,'2026-12-21');
  assert.equal(el('careSummaryDay').max,'2026-12-27');
  c.loadCareDay(care,'2026-12-27');c.today=()=> '2026-12-28';
  events.online();assert.equal(jobs.at(-1).params.day,'2026-12-28');
});
test('manually entered dates and times are kept, including the first edit after midnight',()=>{
  for(const id of ['careDate','careTime']){
    const {c,care,el}=world();
    c.fillCare(care,null,'수유');
    c.today=()=> '2026-12-27';c.careNow=()=> '00:05';
    const manual=id==='careDate'?'2026-12-20':'00:02';
    el(id).value=manual;el('careFields').oninput({target:el(id)});
    c.refreshCareClock();
    assert.equal(el(id).value,manual);
    if(id==='careTime')assert.equal(el('careDate').value,'2026-12-27');
  }
});
test('a hidden sheet cannot switch dates or request a day summary',()=>{
  const {c,care,el,events,jobs}=world();
  c.loadCareDay(care,day);c.hide(el('nursery'));
  c.today=()=> '2026-12-27';events.visibilitychange();c.refreshCareClock();
  assert.equal(jobs.length,1);assert.equal(el('careSummaryDay').value,day);
});
test('feeding records retain the difference between zero and a missing amount, with units and a readable header',()=>{
  const {c}=world();
  for(const [choice,unit] of [['모유','mL'],['혼합','mL'],['분유','mL'],['이유식','g']]){
    for(const [raw,num] of [['',null],['0',0],['00.000',0],['09.250',9.25]]){
      const p=c.carePayload({...draft,choice,amount:raw});
      assert.deepEqual(plain(p.care),{type:'수유',time:'09:15',choice,amount:num,unit,length:null});
      assert.equal(p.body,'09:15 · '+choice+(num===null?'':' · '+num+unit)+'\n기록');
    }
  }
});
test('sleep uses the wake-up time, growth accepts length alone and handovers stay as ordinary posts',()=>{
  const {c,el,care}=world();
  for(const [type,choice,quantity,length,unit,head] of [
    ['수면','','1440','','분','1440분'],
    ['기저귀','둘 다','','','','둘 다'],
    ['성장','','','52.5','kg','52.5cm'],
    ['성장','','3.55','52.5','kg','3.55kg · 52.5cm']
  ]){
    const d={...draft,type,choice,amount:quantity,length};
    c.fillCare(care,d);
    const p=c.carePayload(c.careSnapshot());
    assert.equal(p.body,'09:15 · '+head+'\n기록');
    assert.deepEqual(plain(p.care),{type,choice,time:'09:15',amount:quantity?+quantity:null,length:length?+length:null,unit});
    assert.equal(el('careTimeLabel').textContent,type==='수면'?'깬 시각':'시각');
    assert.equal(el('careDateLabel').textContent,type==='수면'?'깬 날짜 (한국)':'날짜 (한국)');
  }
  const handover=c.carePayload({...draft,type:'인수인계',choice:''});
  assert.equal('care' in handover,false);assert.equal(handover.body,'09:15\n기록');
});
test('invalid decimal, date, duration and growth inputs are rejected before enqueueing',()=>{
  const {c}=world();
  for(const amount of ['-1','1e-8','1.2345','123456789','01,25','0.','+1','Infinity']){
    assert.throws(()=>c.carePayload({...draft,amount}));
  }
  for(const amount of ['','0','0.1','1441']){
    assert.throws(()=>c.carePayload({...draft,type:'수면',choice:'',amount}));
  }
  for(const changes of [{amount:'0'},{length:'0'},{length:'-1'},{length:'1.0001'},{}]){
    assert.throws(()=>c.carePayload({...draft,type:'성장',choice:'',...changes}));
  }
  for(const changes of [{date:'2026-12-27'},{time:'24:00'},{time:'15:73'},{time:'21:00'}]){
    assert.throws(()=>c.carePayload({...draft,...changes}));
  }
});
test('daily totals keep units, missing entries, both diaper categories and the included sleep interval separate',async()=>{
  const {c,el,care,jobs,rows}=world();
  const done=c.loadCareDay(care,day);
  assert.equal(jobs[0].op,'care_day');assert.deepEqual(plain(jobs[0].params),{day});
  jobs[0].resolve(totals(day,{feeds:3,milkMl:105.6,milkMissing:1,meals:1,foodGrams:0,
    diapers:1,wet:1,dirty:1,sleeps:2,sleepMinutes:91,legacy:3}));
  await done;
  assert.deepEqual(rows(),[['수유','3회 · 105.6 mL','양 미입력 1회'],['이유식','1회 · 0 g'],
    ['기저귀','1회','소변 1회 · 대변 1회'],['수면','2회 · 1시간 31분']]);
  assert.match(el('careDailyNote').textContent,/입력한 기록.*걸친 시간.*3건/);
  const next=c.loadCareDay(care,day);
  jobs[1].resolve(totals(day,{feeds:2,milkMissing:2,meals:1,foodMissing:1}));
  await next;
  assert.deepEqual(rows()[0],['수유','2회','양 미입력 2회']);
  assert.deepEqual(rows()[1],['이유식','1회','양 미입력 1회']);
});
test('empty results show a hint; malformed, negative and wrong-date results show retry instead of zero',async()=>{
  const {c,el,care,jobs,rows}=world();
  const run=async(data)=>{
    const p=c.loadCareDay(care,day);
    jobs.at(-1).resolve(data);await p;
  };
  for(const malformed of [null,{},totals('2026-10-03'),totals(day,{wet:2}),totals(day,{feeds:-1}),
    totals(day,{foodGrams:3}),totals(day,{milkMissing:1}),totals(day,{sleepMinutes:30})]){
    await run(malformed);assert.equal(rows().length,0);
    assert.match(el('careDailyNote').textContent,/불러오지 못했어/);
    assert.equal(el('careDayRetry').classList.contains('hidden'),false);
  }
  await run(totals(day,{legacy:1}));assert.equal(rows().length,0);
  assert.match(el('careDailyNote').textContent,/합산할 공유 기록이 없어.*1건/);
  assert.equal(el('careDayRetry').classList.contains('hidden'),true);
});
test('day controls have independent limits and do not modify the form, draft, or list filter',async()=>{
  const {c,el,care,jobs}=world();
  el('careFilter').value='기저귀';el('careMemo').value='메모';
  c.rememberCare();
  const saved=plain(care.drafts);
  c.loadCareDay(care,day);
  assert(el('careNextDay').disabled);assert(el('careToday').disabled);
  el('carePrevDay').onclick();assert.equal(jobs.at(-1).params.day,'2026-12-25');
  el('careSummaryDay').value='2024-03-01';el('careSummaryDay').onchange();
  el('carePrevDay').onclick();assert.equal(jobs.at(-1).params.day,'2024-02-29');
  el('careNextDay').onclick();assert.equal(jobs.at(-1).params.day,'2024-03-01');
  c.loadCareDay(care,'2000-01-01');assert(el('carePrevDay').disabled);
  el('careSummaryDay').value='2026-12-27';el('careSummaryDay').onchange();
  assert.equal(el('careSummaryDay').value,'2000-01-01');
  el('careToday').onclick();
  assert.equal(jobs.at(-1).params.day,day);
  assert.equal(el('careDate').value,day);assert.equal(el('careMemo').value,'메모');
  assert.equal(el('careFilter').value,'기저귀');assert.deepEqual(plain(care.drafts),saved);
});
test('stale responses never change another date, closed sheet or session',async()=>{
  const {c,care,jobs,state,el,rows}=world();
  const older=c.loadCareDay(care,day),newer=c.stepCareDay(-1);
  jobs[1].resolve(totals('2026-12-25',{feeds:2,milkMl:60}));await newer;
  jobs[0].resolve(totals(day,{feeds:1,milkMl:20}));await older;
  assert.equal(rows()[0][1],'2회 · 60 mL');
  const closed=c.loadCareDay(care,day);
  assert.equal(rows().length,0);
  c.hide(el('nursery'));jobs[2].resolve(totals(day,{feeds:1,milkMl:20}));await closed;
  assert.equal(rows().length,0);
  c.show(el('nursery'));const changing=c.loadCareDay(care,day);
  state.session={token:'other'};jobs[3].resolve(totals(day,{feeds:1,milkMl:25}));await changing;
  assert.equal(rows().length,0);
});
test('offline open, reconnect, failed refresh and retry do not pass stale totals off as complete',async()=>{
  const {c,care,jobs,events,rows,el}=world();
  c.navigator.onLine=false;c.loadCareDay(care,day);
  assert.equal(jobs.length,0);assert.match(el('careDailyNote').textContent,/연결되면/);
  c.navigator.onLine=true;events.online();
  jobs[0].resolve(totals(day,{diapers:1}));await tick();
  assert.equal(rows()[2][1],'1회');
  el('careRefresh').onclick();jobs[1].reject(new Error());await tick();
  assert.equal(rows()[2][1],'1회');assert.match(el('careDailyNote').textContent,/마지막으로 확인/);
  el('careDayRetry').onclick();jobs[2].resolve(totals(day,{diapers:2}));await tick();
  assert.equal(rows()[2][1],'2회');
  assert.equal(el('careDayRetry').classList.contains('hidden'),true);
});
test('a flushed queue preserves old payloads and request ids and refreshes the selected summary after acknowledgement',async()=>{
  const {c,care,jobs,requests,rows}=world();
  const opened=c.loadCareDay(care,'2026-12-25');
  jobs[0].resolve(totals('2026-12-25'));await opened;
  const p=c.carePayload({...draft,date:'2026-12-25',amount:'0'});
  const old={...p,requestId:'old'};delete old.care;
  c.queueCare(old,draft);c.queueCare(p,draft);
  assert.equal(await c.flushCareQueue(),'done');
  assert.equal(requests[0][1][1].requestId,'old');assert.equal('care' in requests[0][1][1],false);
  assert.deepEqual(plain(requests[2][1][1]),plain(p));
  assert.equal(jobs.length,2);assert.equal(jobs[1].params.day,'2026-12-25');
  jobs[1].resolve(totals('2026-12-25',{feeds:1,legacy:1}));await tick();
  assert.equal(rows()[0][1],'1회 · 0 mL');
});
