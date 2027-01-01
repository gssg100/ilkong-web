// Synthetic measurements only. No active session, storage, or real requests.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';

const source=['life','growthreport'].map(name=>readFileSync(new URL('../src/modules/'+name+'.js',import.meta.url),'utf8')).join('\n');
const flush=()=>new Promise(resolve=>setImmediate(resolve));
function node(id,label=''){
  const classes=new Set();
  return {id,textContent:label,children:[],attrs:{},isConnected:true,
    classList:{contains:k=>classes.has(k),toggle(k,v){if(v)classes.add(k);else classes.delete(k);}},
    get options(){return this.children;},get selectedIndex(){return this.children.findIndex(x=>x.value===this.value);},
    setAttribute(k,v){this.attrs[k]=v;},replaceChildren(...values){this.children=values;this.textContent='';},
    appendChild(n){this.children.push(n);},append(...values){this.children.push(...values);},
    querySelector(){return this;},focus(){this.focused=true;},scrollIntoView(){this.scrolled=true;},
    visible(){return !classes.has('hidden');},all(){return [this.textContent,...this.children.map(n=>n.all())].join(' ');}};
}
const base={mode:'overall',anchor:'',prev:null,next:null,born:false,asOf:'2026-12-27',revision:'synthetic-revision',start:'2026-09-28',
  end:'2026-12-26',priorStart:'2026-06-30',priorEnd:'2026-09-27',warnings:['일부 기록을 제외했어.'],
  sections:[{key:'efw',title:'추정 체중',lines:['지난 기록 2회','400 → 720 g']},{key:'bpd',title:'머리 가로폭',lines:['다른 날의 기록이 필요해.']}],
  topics:['efw']};
const week={...base,mode:'week',anchor:'2026-12-20',prev:'2026-12-13',start:'2026-12-20',priorStart:'2026-12-13',priorEnd:'2026-12-19'};
function setup(){
  const elements={},requests=[],state={session:{token:'fixture'},sheetReturn:{},dialogReturnFocus:node('before')};
  const el=id=>elements[id]??=node(id);
  const hide=n=>n.classList.toggle('hidden',true),show=n=>n.classList.toggle('hidden',false);
  const c=vm.createContext({state,el,hide,show,toast:()=>{},text:(n,s)=>n.textContent=s,duoNode:node,navigator:{onLine:true},setTimeout:fn=>setImmediate(fn),
    uuid:()=>'generated',unwrap:r=>r,day:base.asOf,birth:'',today:()=>c.day,careBirth623:()=>c.birth,
    calendarDay:s=>Date.parse(s+'T00:00:00Z')/86400000,noteState:{},noteFormDirty:()=>false,
    openOverlaySheet(id){show(el(id));state.dialogReturnFocus=null;},
    callApi:(fn,args,ms)=>new Promise((resolve,reject)=>requests.push({fn,args,ms,resolve,reject}))});
  vm.runInContext(source,c);c.bindReport628();
  function click(id){el(id).onclick();}
  function open(mode='month',key='2026-12'){
    state.monthJob={key};c.openReport628(mode,key,el('monthReport628'));
  }
  async function ready(v=base){
    open(v.mode,v.anchor);requests.at(-1).resolve(structuredClone(v));await flush();
  }
  return {el,state,requests,c,click,ready,open};
}
test('only the current month sheet can open the report, and only on demand',async()=>{
  const a=setup();
  a.c.openReport628('month','2026-11',a.el('monthReport628'));
  a.state.monthJob={key:'2026-11'};
  a.c.openReport628('month','2026-12',a.el('monthReport628'));
  a.c.openReport628('month','2026-11',a.el('other'));
  a.c.hide(a.el('monthSheet'));a.c.openReport628('month','2026-11',a.el('monthReport628'));
  assert.equal(a.requests.length,0);
  a.c.show(a.el('monthSheet'));
  await a.ready();
  assert.equal(a.requests.length,1);assert.equal(a.requests[0].fn,'apiGrowthReportV628');
  assert.equal(JSON.stringify(a.requests[0].args),'["fixture",{"mode":"overall","anchor":""}]');
  assert.match(a.el('reportSections628').all(),/추정 체중 비교 가능.*400 → 720 g.*머리 가로폭 보류/);
  assert.equal(a.el('reportActions630').all(),'');
  assert.equal(a.el('reportWarnings628').all().trim(),base.warnings[0]);
});
test('late responses cannot overwrite another period or the refreshed view',async()=>{
  const a=setup();a.open();a.click('reportWeek628');a.click('reportRefresh628');
  a.requests[2].resolve(week);await flush();
  assert.equal(a.el('reportWeek628').attrs['aria-pressed'],'true');
  const text=a.el('reportSections628').all();assert.match(text,/추정 체중/);
  a.requests[1].resolve({...week,sections:[],topics:[]});a.requests[0].reject(new Error('old'));
  await flush();assert.equal(a.el('reportSections628').all(),text);
});
test('a superseded account, logout or hidden sheet cannot show delayed measurements',async()=>{
  for(const change of [a=>a.state.session=null,a=>a.state.session.token='other',a=>a.state.logoutBusy=true,
    a=>a.c.hide(a.el('reportSheet628')),a=>a.click('reportClose628'),a=>a.state.revision=2,a=>a.c.birth='2026-11-02']){
    const a=setup();a.open('week',week.anchor);change(a);
    a.requests[0].resolve(week);await flush();
    assert.equal(a.el('reportSections628').all(),'');
    assert.equal(a.el('reportData628').visible(),false);
  }
});
test('reset and invalidation remove displayed numbers, warnings and navigation',async()=>{
  for(const change of [a=>a.c.day='2026-12-28',a=>a.c.birth='2026-11-02',a=>a.state.revision=3,a=>a.state.session=null,a=>a.c.resetReport628()]){
    const a=setup();await a.ready(week);assert.ok(a.el('reportSections628').all());
    change(a);a.c.invalidateReport630();
    for(const id of ['reportSections628','reportWarnings628','reportActions630'])assert.equal(a.el(id).all(),'');
    assert.equal(a.el('reportPrev628').disabled,true);assert.equal(a.el('reportData628').visible(),false);
  }
});
test('out-of-period, stale or malformed summaries never render, even partially',async()=>{
  for(const delta of [{asOf:'2026-12-26'},{born:true},{revision:''},{mode:'month'},{anchor:'2026-12-19'},
    {end:week.asOf},{sections:[...week.sections,...week.sections]},{topics:['mystery']},{warnings:['a\nb']},
    {topics:['efw','efw']},{sections:[{...week.sections[0],extra:1}]},{prev:'broken'}]){
    const a=setup();a.open('week',week.anchor);a.requests[0].resolve({...week,...delta});await flush();
    assert.equal(a.el('reportSections628').all(),'');assert.equal(a.el('reportData628').visible(),false);
    assert.equal(a.requests.length,1);
  }
});
test('offline and failed reads wait for an explicit retry',async()=>{
  const a=setup();a.c.navigator.onLine=false;a.open('week',week.anchor);
  assert.equal(a.requests.length,0);assert.match(a.el('reportState628').all(),/인터넷/);
  a.c.navigator.onLine=true;a.click('reportRefresh628');a.requests[0].reject(new Error('failure'));await flush();
  assert.equal(a.requests.length,1);assert.match(a.el('reportState628').all(),/새로고침/);
  a.click('reportRefresh628');a.requests[1].resolve(week);await flush();
  assert.match(a.el('reportSections628').all(),/추정 체중/);
});
test('an empty prenatal report opens notes safely and re-reads the same period on return',async()=>{
  const a=setup();await a.ready({...base,sections:[],topics:[]});
  const button=a.el('reportActions630').children[0];
  let calls=0;a.c.openCheckupNotes=()=>calls++;
  a.c.noteState={owner:'fixture',busy:true};button.onclick();assert.equal(calls,0);
  a.c.noteState.busy=false;button.onclick();assert.equal(calls,1);
  assert.equal(a.state.sheetReturn.checkupNotes,'reportSheet628');
  a.c.resumeReport630('nursery');assert.equal(a.requests.length,1);
  a.c.resumeReport630('checkupNotes');assert.equal(a.requests.length,2);
  assert.equal(a.requests[1].args[1].mode,base.mode);
  button.onclick();assert.equal(calls,1);
});
test('back returns to the selected month without replacing the existing job or its draft',async()=>{
  const a=setup(),source=a.el('monthReport628'),draft={key:'2026-11',dirty:true,snapshot:'fixture'};
  a.state.monthJob=draft;a.c.openReport628('month',draft.key,source);
  assert.equal(a.requests[0].args[1].anchor,draft.key);assert.equal(a.el('monthSheet').visible(),false);
  a.click('reportClose628');assert.equal(a.el('monthSheet').visible(),true);
  assert.equal(a.state.monthJob,draft);assert.equal(a.state.monthJob.snapshot,'fixture');assert.equal(source.focused,true);
  assert.equal(a.state.dialogReturnFocus.id,'before');
});
test('week and calendar anchors survive tab changes only in this sheet',async()=>{
  const a=setup(),draft={key:'2026-11',dirty:true,snapshot:'fixture'};
  const month={...base,mode:'month',anchor:draft.key,prev:'2026-10',next:'2026-12',start:'2026-11-01',
    end:'2026-11-30',priorStart:'2026-10-01',priorEnd:'2026-10-31'};
  a.state.monthJob=draft;a.c.openReport628('month',draft.key,a.el('monthReport628'));
  a.requests.at(-1).resolve(month);await flush();
  a.click('reportWeek628');a.requests.at(-1).resolve(week);await flush();
  a.click('reportPrev628');a.click('reportMonth628');
  assert.equal(a.requests.at(-1).args[1].anchor,draft.key);
  a.requests.at(-1).resolve(month);await flush();
  a.click('reportWeek628');assert.equal(a.requests.at(-1).args[1].anchor,week.prev);
  a.click('reportClose628');assert.equal(a.state.monthJob,draft);
  a.open();a.click('reportWeek628');assert.equal(a.requests.at(-1).args[1].anchor,'');
  assert.ok(a.requests.every(req=>req.fn==='apiGrowthReportV628'));
});
test('view contains no external, local persistence or HTML interpretation path',()=>{
  assert.doesNotMatch(source,/localStorage|sessionStorage|fetch\(|innerHTML|api\.openai\.com|storageSet|postMessage/);
  assert.doesNotMatch(source,/api\w+Explain|api\w+AIStatus|reportConsent|reportSend|reportConfirm|openAIGuide|해설/);
  const html=readFileSync(new URL('../src/index.template.html',import.meta.url),'utf8');
  assert.doesNotMatch(html,/reportConsent|reportSend|reportConfirm|reportReview|aiSheet626/);
});
const infant={...base,born:true,topics:['weight','milk','sleep'],sections:[
  {key:'weight',title:'몸무게',lines:['최근 180일 중 2회 · 이번 기간 1회','생후 6일 3.45 → 22일 3.79 kg','최근 16일 +0.34 kg']},
  {key:'milk',title:'수유',lines:['이전 · 2/7일 기록 · 8회 · 600 mL','이번 · 3/7일 기록 · 12회 · 1350 mL','기록일 평균 4회 → 4회 (0회)','기록일 평균량 300 mL → 450 mL (+150 mL)']},
  {key:'sleep',title:'수면',lines:['이전 · 1/7일 기록 · 60분','이번 · 3/7일 기록 · 150분','기록일 평균 60분 → 50분 (-10분)']}]};
test('summaries separate measurement interval, logged days and amounts',async()=>{
  const a=setup();a.c.birth='2026-10-01';await a.ready(infant);
  const t=a.el('reportSections628').all();
  assert.match(t,/마지막 두 측정 사이 16일 · \+0.34 kg/);
  assert.match(t,/기록한 날 수가 달라.*기록한 날 · 입력 합계.*2\/7일 기록.*600 mL.*3\/7일 기록.*1350 mL.*300 mL → 450 mL \(\+150 mL\)/);
  assert.doesNotMatch(t,/합계 보기/);
  assert.equal(a.el('reportActions630').children.length,0);
  assert.equal(a.requests.length,1);
});
test('the birth date cuts off earlier weeks and links directly to the first entry',async()=>{
  for(const mode of ['overall','week','month']){
    const a=setup(),r={...week,mode,born:true,topics:[],sections:[],warnings:['출생 후 기록 필요']};
    if(mode==='overall')Object.assign(r,{anchor:'',prev:null});
    if(mode==='month')Object.assign(r,{anchor:'2026-12',prev:'2026-11',start:'2026-12-01'});
    a.c.birth=r.asOf;
    let opened;
    a.c.openNursery=(type,fromReport)=>{opened=[type,fromReport];};
    a.open(mode,r.anchor);
    a.requests.at(-1).resolve(r);await flush();
    assert.equal(a.el('reportPrev628').disabled,true);
    assert.match(a.el('reportState628').all(),/내일부터/);
    assert.match(a.el('reportActions630').all(),/첫 기록/);
    a.el('reportActions630').children[0].onclick();
    assert.deepEqual(opened,['성장',true]);
    assert.equal(a.requests.length,1);
  }
});
test('previous periods are available only if they could include post-birth dates',async()=>{
  for(const [birth,canGo] of [['2026-11-30',true],['2026-12-01',false],['2026-12-19',false]]){
    const a=setup();a.c.birth=birth;
    a.open();
    a.requests[0].resolve({...week,mode:'month',anchor:'2026-12',prev:'2026-11',start:'2026-12-01',born:true,sections:[],topics:[]});
    await flush();
    assert.equal(a.el('reportPrev628').disabled,!canGo);
    assert.equal(a.el('reportActions630').all().includes('이전 기간 보기'),canGo);
    a.click('reportPrev628');assert.equal(a.requests.length,canGo?2:1);
  }
});
test('weekly, monthly and overall summaries explain opposite totals and averages before both periods without mutating the input lines',()=>{
  const a=setup();
  for(const n of [7,30,90]){
    const lines=['이전 · 6/'+n+'일 기록 · 6회 · 360 mL','이번 · 2/'+n+'일 기록 · 2회 · 180 mL',
      '기록일 평균 1회 → 1회 (0회)','기록일 평균량 60 mL → 90 mL (+30 mL)'];
    const item=Object.freeze({key:'milk',title:'수유',lines:Object.freeze(lines)});
    const card=a.c.card630(item,true);
    assert.deepEqual(card.children.slice(-4).map(x=>x.textContent),lines);
    assert.match(card.all(),/양의 합계는 줄고 평균은 늘었어.*입력 합계.*360 mL.*180 mL.*기록일 평균량 60 mL → 90 mL/);
    assert.ok(card.children.every(x=>x.id!=='details'));
  }
  assert.equal(a.requests.length,0);
});
test('report cards distinguish missing amounts, partial dates, measurement sites and older label formats',()=>{
  const a=setup();
  const render=(key,lines)=>a.c.card630({key,title:key,lines},true).all();
  const limited=render('food',['이전 · 1/2일 기록 · 2회 · 0 g · 양 미입력 1회','이번 · 1/7일 기록 · 1회 · 2 g',
    '기록일 평균 2회 → 1회 (-1회)','양을 적은 날은 이전 1일, 이번 1일이야. 입력한 양만 더했어.']);
  assert.match(limited,/기간의 길이가 달라.*양 비교는 보류.*0 g.*양 미입력 1회.*2 g.*기록일 평균/);
  assert.doesNotMatch(limited,/기록일 평균량/);
  assert.match(render('diaper',['이전 · 5/7일 기록 · 6회','이번 · 1/7일 기록 · 3회','기록일 평균 1.2회 → 3회 (+1.8회)']),/횟수의 합계는 줄고 평균은 늘었어/);
  assert.match(render('sleep',['이전 · 2/7일 기록 · 80분','이번 · 1/7일 기록 · 60분','기록일 평균 40분 → 60분 (+20분)']),/시간의 합계는 줄고 평균은 늘었어/);
  assert.match(render('weight',['두 번 측정','몸무게 변화','최근 10일 +0.4 kg','측정 장소가 다르거나 빠져 있어.']),/측정 장소.*마지막 두 측정 사이/);
  const short=render('efw',['기록 2회','400 → 500 g','최근 10일 +100 g','최근 두 검진 간격이 3주 미만이라 AI 해설은 보류했어.']);
  assert.match(short,/10일.*100 g.*400 → 500 g.*3주 미만/);
  assert.doesNotMatch(short,/AI|해설/);
  const legacy=render('milk',['이전 6일 360 mL','최근 2일 180 mL']);
  assert.match(legacy,/이전 6일 360 mL.*최근 2일 180 mL/);
  assert.doesNotMatch(legacy,/기록일 평균|반대로/);
});
test('before birth and calendar day one offer a relevant period and keep unrelated warnings',async()=>{
  const a=setup();a.c.birth='2026-12-06';a.c.day='2027-01-01';
  const past={...base,mode:'month',anchor:'2026-10',start:'2026-10-01',end:'2026-10-31',asOf:a.c.day,
    prev:'2026-09',next:'2026-11',born:true,topics:[],sections:[],warnings:['출생 후 하루 이상 지난 기간을 선택해 줘.']};
  a.state.monthJob={key:past.anchor,dirty:true};a.c.openReport628('month',past.anchor,a.el('monthReport628'));
  a.requests[0].resolve(past);await flush();
  assert.match(a.el('reportState628').all(),/출생 전/);assert.equal(a.el('reportPrev628').disabled,true);
  assert.doesNotMatch(a.el('reportActions630').all(),/측정 입력/);
  assert.match(a.el('reportActions630').all(),/출생한 달 보기/);
  a.el('reportActions630').children[0].onclick();assert.equal(a.requests[1].args[1].anchor,'2026-12');
  assert.equal(a.state.monthJob.key,'2026-10');assert.ok(a.state.monthJob.dirty);
  const b=setup();b.c.birth=a.c.birth;b.c.day=a.c.day;b.open('month','2027-01');
  b.requests[0].resolve({...past,anchor:'2027-01',start:b.c.day,end:'2026-12-31',prev:'2026-12',next:null,
    warnings:['이번 달은 아직 하루가 지나지 않았어. 내일부터 볼 수 있어.','별도 안내']});await flush();
  assert.match(b.el('reportState628').all(),/내일부터/);
  assert.match(b.el('reportWarnings628').all(),/별도 안내/);assert.doesNotMatch(b.el('reportWarnings628').all(),/내일부터/);
  assert.match(b.el('reportActions630').all(),/지난달 보기/);
  b.el('reportActions630').children[0].onclick();assert.equal(b.requests[1].args[1].anchor,'2026-12');
});
test('a report with insufficient data passes only the chosen metric to the care form',async()=>{
  for(const [keys,choice,type,key] of [[['food'],'이유식','수유','food'],[['milk'],'수유','수유','milk'],
    [['milk','food','sleep','diaper'],'이유식','수유','food'],[['food','milk'],'수유','수유','milk'],
    [['milk','sleep'],'수면','수면','sleep'],[['weight','diaper'],'기저귀','기저귀','diaper']]){
    const a=setup();a.c.birth='2026-10-01';let opened;
    a.c.openNursery=(...args)=>{opened=args;};
    await a.ready({...infant,topics:[],sections:keys.map(k=>({key:k,title:k,lines:['이번 기간에만 기록함']}))});
    const actions=a.el('reportActions630').children;
    assert.equal(actions.length,keys.length);
    actions.find(b=>b.textContent===choice+' 기록하기').onclick();
    assert.deepEqual(opened,[type,true,key]);assert.equal(a.requests.length,1);
  }
});
