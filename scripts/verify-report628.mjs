// Synthetic responses only. Exercise the same view jobs and consent controls as the release.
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
  topics:['efw'],enabled:true,remaining:10,limit:10,model:'gpt-6.3-astra'};
const answer={caution:'간격이 달라.',explanation:'두 번의 기록을 비교했어.',questions:['다음에 어떤 내용을 기록할까요?','다른 검사 결과와 어떻게 볼까요?'],
  nextTip:'병원에서 안내한 주수도 적어 둬.',remaining:9,limit:10,model:'gpt-6.3-astra'};
const week={...base,mode:'week',anchor:'2026-12-20',prev:'2026-12-13',start:'2026-12-20',priorStart:'2026-12-13',priorEnd:'2026-12-19'};
function setup(){
  const elements={},requests=[],state={session:{token:'fixture'},sheetReturn:{},dialogReturnFocus:node('before')};
  const el=id=>elements[id]??=node(id);
  const hide=n=>n.classList.toggle('hidden',true),show=n=>n.classList.toggle('hidden',false);
  const c=vm.createContext({state,el,hide,show,toast:()=>{},text:(n,s)=>n.textContent=s,duoNode:node,navigator:{onLine:true},setTimeout:fn=>setImmediate(fn),
    uuid:()=>'generated',unwrap:r=>r,day:base.asOf,birth:'',today:()=>c.day,careBirth623:()=>c.birth,
    calendarDay:s=>Date.parse(s+'T00:00:00Z')/86400000,aiGuide626:{back:'moreSheet'},guideActive626:()=>true,
    resetAIGuide626(){hide(el('aiSheet626'));},openAIGuide626(more){c.returned=more;show(el('aiSheet626'));},
    openOverlaySheet(id){show(el(id));state.dialogReturnFocus=null;},
    callApi:(fn,args,ms)=>new Promise((resolve,reject)=>requests.push({fn,args,ms,resolve,reject}))});
  vm.runInContext(source,c);c.bindReport628();
  function click(id){el(id).onclick();}
  function pick(i=0){el('reportOptions630').children[i].onclick();}
  function agree(){if(!c.reportJob628?.selected?.length&&el('reportOptions630').children.length)pick();el('reportConfirm628').checked=true;el('reportConfirm628').onchange();}
  function send(){click('reportSend628');return requests.at(-1);}
  async function ready(v=base){click('aiReport628');requests.at(-1).resolve(structuredClone(v));await flush();}
  return {el,state,requests,c,click,pick,agree,ready,send};
}
test('report preview starts on demand, requires active topic selection, and never sends automatically',async()=>{
  const a=setup();assert.equal(a.requests.length,0);await a.ready();
  assert.equal(a.requests.length,1);assert.equal(a.requests[0].fn,'apiGrowthReportV628');
  assert.equal(JSON.stringify(a.requests[0].args),'["fixture",{"mode":"overall","anchor":""}]');
  assert.match(a.el('reportSections628').all(),/추정 체중 비교 가능.*400 → 720 g.*머리 가로폭 보류/);
  assert.equal(a.el('reportConsent628').visible(),false);
  assert.equal(a.el('reportScope628').all(),'');
  a.pick();
  assert.match(a.el('reportScope628').all(),/임신 중 · 종합 90일.*추정 체중/);
  assert.doesNotMatch(a.el('reportScope628').all(),/머리 가로폭/);
  assert.match(a.el('reportSend628').all(),/선택 1개만 보내기/);
  assert.equal(a.el('reportSend628').disabled,true);a.send();assert.equal(a.requests.length,1);
  a.agree();assert.equal(a.requests.length,1);assert.equal(a.el('reportSend628').disabled,false);
  const request=a.send();a.send();assert.equal(a.requests.length,2);
  assert.equal(request.fn,'apiGrowthExplainV630');assert.equal(request.ms,34000);
  assert.deepEqual(JSON.parse(JSON.stringify(request.args)),['fixture',{mode:'overall',anchor:'',id:'generated',confirmed:true,
    asOf:base.asOf,revision:base.revision,sections:[base.sections[0]],born:false,topics:base.topics,focus:'change'}]);
  request.resolve(answer);await flush();a.agree();a.send();
  assert.equal(a.requests.length,2);assert.match(a.el('reportResult628').all(),/비교했어.*진료 때.*다른 검사.*주수도/);
  assert.match(a.el('reportBalance628').all(),/9회/);
});
test('late previews and explanations are discarded on period changes, cancellation and refresh',async()=>{
  const a=setup();a.click('aiReport628');a.click('reportWeek628');a.requests[1].resolve(week);await flush();
  a.requests[0].resolve(base);await flush();assert.match(a.el('reportPeriod628').all(),/12\.20/);
  a.agree();const req=a.send();a.click('reportPrev628');
  assert.equal(a.requests.at(-1).args[1].anchor,week.prev);
  assert.equal(a.el('reportConfirm628').checked,false);req.resolve(answer);await flush();
  assert.equal(a.el('reportResult628').all(),'');
  const b=setup();await b.ready();b.agree();const pending=b.send();b.click('reportCancel628');
  pending.resolve(answer);await flush();assert.equal(b.el('reportResult628').all(),'');
  assert.match(b.el('reportBalance628').all(),/취소/);assert.equal(b.requests.length,2);
  b.click('reportRefresh628');b.requests.at(-1).resolve({...base,remaining:9});await flush();
  assert.equal(b.el('reportConfirm628').checked,false);assert.equal(b.el('reportSend628').disabled,true);
});
test('late results do not cross logout, changed account or hidden view; cleanup erases health data',async()=>{
  for(const callback of [a=>a.c.resetReport628(),a=>a.state.session.token='other',a=>a.click('reportClose628')]){
    const a=setup();await a.ready();a.agree();const req=a.send();callback(a);req.resolve(answer);await flush();
    assert.equal(a.el('reportResult628').all(),'');a.c.resetReport628();
    assert.equal(a.el('reportSections628').all(),'');assert.equal(a.el('reportBalance628').all(),'');
    assert.equal(a.el('reportSheet628').visible(),false);assert.equal(a.el('reportConfirm628').checked,false);
  }
});
test('invalid, disabled, stale and exhausted previews do not permit a request',async()=>{
  for(const change of [{enabled:false},{model:'other'},{remaining:0},{remaining:11},{remaining:0.5},{limit:1},
    {topics:[]},{topics:['efw','efw']},{topics:['food']},{revision:''},{asOf:'2026-12-25'},{born:true},
    {sections:[{...base.sections[0],memo:'forbidden'}]},{sections:[{...base.sections[0],lines:[]}]},{sections:[]},{warnings:[false]}]){
    const a=setup();await a.ready({...base,...change});assert.equal(a.el('reportConsent628').visible(),false);
    a.agree();a.send();assert.equal(a.requests.length,1);
  }
});
test('offline, changed phase and KST rollover invalidate active consent without outbound generation',async()=>{
  for(const change of [a=>a.c.day='2026-12-28',a=>a.c.birth='2026-12-15',a=>a.c.navigator.onLine=false]){
    const a=setup();await a.ready();a.agree();change(a);a.send();assert.equal(a.requests.length,1);
    assert.equal(a.el('reportConfirm628').checked,false);assert.match(a.el('reportBalance628').all(),/전송하지/);
  }
  const a=setup();a.c.navigator.onLine=false;a.click('aiReport628');assert.equal(a.requests.length,0);
  assert.match(a.el('reportState628').all(),/인터넷/);
});
test('unavailable, malformed and failed replies cannot trigger automatic retries or render partial advice',async()=>{
  for(const reply of [null,{}, {...answer,questions:['같은 질문','같은 질문 ']},{...answer,explanation:''},{...answer,remaining:11},
    {...answer,caution:''},{...answer,nextTip:' '},{...answer,questions:['one','two\nthree']},...['stale','busy','limit','budget','billing','capacity','timeout',
    'provider','invalid','duplicate','disabled','setup'].map(reason=>({...answer,unavailable:true,reason}))]){
    const a=setup();await a.ready();a.agree();const req=a.send();
    if(reply===null)req.reject(Error('synthetic private'));else req.resolve(reply);await flush();
    a.agree();a.send();assert.equal(a.requests.length,2);assert.equal(a.el('reportResult628').all(),'');
    assert.doesNotMatch(a.el('reportBalance628').all(),/synthetic/);
  }
});
test('back returns to the selected month without replacing the existing job or its draft',async()=>{
  const a=setup(),source=a.el('monthReport628'),draft={key:'2026-11',dirty:true,snapshot:'fixture'};
  a.state.monthJob=draft;a.c.openReport628('month',draft.key,source);
  assert.equal(a.requests[0].args[1].anchor,draft.key);assert.equal(a.el('monthSheet').visible(),false);
  a.click('reportClose628');assert.equal(a.el('monthSheet').visible(),true);
  assert.equal(a.state.monthJob,draft);assert.equal(a.state.monthJob.snapshot,'fixture');assert.equal(source.focused,true);
  const b=setup();await b.ready();b.click('reportClose628');await flush();assert.equal(b.c.returned,true);
  assert.equal(b.el('aiReport628').focused,true);assert.equal(b.state.dialogReturnFocus.id,'before');
});
test('week and calendar anchors survive tab changes in this sheet only, never restoring consent',async()=>{
  const a=setup(),draft={key:'2026-11',dirty:true,snapshot:'fixture'};
  const month={...base,mode:'month',anchor:draft.key,prev:'2026-10',next:'2026-12',start:'2026-11-01',
    end:'2026-11-30',priorStart:'2026-10-01',priorEnd:'2026-10-31'};
  a.state.monthJob=draft;a.c.openReport628('month',draft.key,a.el('monthReport628'));
  a.requests.at(-1).resolve(month);await flush();a.agree();
  a.click('reportWeek628');a.requests.at(-1).resolve(week);await flush();
  assert.equal(a.el('reportConfirm628').checked,false);
  a.click('reportPrev628');a.click('reportMonth628');
  assert.equal(a.requests.at(-1).args[1].anchor,draft.key);
  a.requests.at(-1).resolve(month);await flush();
  assert.equal(a.el('reportConfirm628').checked,false);assert.equal(a.el('reportSend628').disabled,true);
  a.click('reportWeek628');assert.equal(a.requests.at(-1).args[1].anchor,week.prev);
  a.click('reportClose628');assert.equal(a.state.monthJob,draft);
  a.click('aiMonth628');assert.equal(a.requests.at(-1).args[1].anchor,'');
  assert.ok(a.requests.every(req=>req.fn==='apiGrowthReportV628'));
});
test('view contains no external, local persistence or HTML interpretation path',()=>{
  assert.doesNotMatch(source,/localStorage|sessionStorage|fetch\(|innerHTML|api\.openai\.com|storageSet|postMessage/);
  const api=readFileSync(new URL('../src/modules/api.js',import.meta.url),'utf8');
  for(const name of ['apiGrowthReportV628','apiGrowthExplainV628','apiGrowthExplainV630'])assert.ok(api.includes(name+':true'));
  assert.match(api,/if\(name==='apiGrowthReportV628'\|\|name==='apiGrowthExplainV628'\|\|name==='apiGrowthExplainV630'\) return send\(\);/);
});

const infant={...base,born:true,topics:['weight','milk','sleep'],sections:[
  {key:'weight',title:'몸무게',lines:['최근 180일 중 2회 · 이번 기간 1회','생후 6일 3.45 → 22일 3.79 kg','최근 16일 +0.34 kg']},
  {key:'milk',title:'수유',lines:['이전 · 2/7일 기록 · 8회 · 600 mL','이번 · 3/7일 기록 · 12회 · 1350 mL','기록일 평균 4회 → 4회 (0회)','기록일 평균량 300 mL → 450 mL (+150 mL)']},
  {key:'sleep',title:'수면',lines:['이전 · 1/7일 기록 · 60분','이번 · 3/7일 기록 · 150분','기록일 평균 60분 → 50분 (-10분)']}]};
test('preview separates measurement interval, logged days and amounts before a paid choice',async()=>{
  const a=setup();a.c.birth='2026-10-01';await a.ready(infant);
  const t=a.el('reportSections628').all();
  assert.match(t,/마지막 두 측정 사이 16일 · \+0.34 kg/);
  assert.match(t,/기록한 날 수가 달라.*기록한 날 · 입력 합계.*2\/7일 기록.*600 mL.*3\/7일 기록.*1350 mL.*300 mL → 450 mL \(\+150 mL\)/);
  assert.doesNotMatch(t,/합계 보기/);
  a.el('reportActions630').children[0].onclick();
  assert.equal(a.el('reportReview630').scrolled,true);
  assert.equal(a.el('reportConsent628').visible(),false);
  assert.equal(a.requests.length,1);
});
test('focus and topic switches clear consent; two selections use preview order and exact lines only',async()=>{
  const a=setup();a.c.birth='2026-10-01';await a.ready(infant);
  a.pick(2);a.agree();
  const select=a.el('reportFocus630');select.value='feeding';select.onchange();
  assert.equal(a.el('reportConfirm628').checked,false);
  assert.equal(a.el('reportConsent628').visible(),false);
  assert.equal(a.el('reportOptions630').children[0].disabled,true);
  a.pick(1);a.agree();a.pick(2);a.send();
  assert.equal(a.requests.length,1);
  a.pick(2);a.agree();assert.equal(a.el('reportOptions630').children[0].disabled,true);
  const req=a.send(),body=req.args[1];
  assert.equal(body.focus,'feeding');assert.deepEqual(Array.from(body.topics),['milk','sleep']);
  assert.equal(JSON.stringify(body.sections),JSON.stringify(infant.sections.slice(1)));
  assert.doesNotMatch(JSON.stringify(body),/weight|몸무게/);
  req.resolve(answer);await flush();
  assert.match(a.el('reportResult628').all(),/달라진 점.*주의할 점.*간격이 달라.*진료 때/);
});
test('same-session reentry shows a verified answer even without allowance, never silently sends',async()=>{
  const a=setup();await a.ready();a.agree();a.send().resolve({...answer,remaining:0});await flush();
  a.click('reportClose628');await a.ready({...base,remaining:0});
  assert.equal(a.el('reportResult628').all(),'');
  const btn=a.el('reportActions630').children[1];assert.match(btn.all(),/다시 보기/);btn.onclick();
  assert.match(a.el('reportResult628').all(),/간격이 달라/);
  assert.match(a.el('reportBalance628').all(),/추가 차감 없음/);
  assert.equal(a.el('reportConfirm628').checked,false);
  assert.equal(a.requests.length,3);
  a.c.resetReport628();assert.equal(a.c.reportCache630.length,0);
});
test('changing the session, day, revision, measurements, focus or phase never reuses the earlier answer',async()=>{
  for(const kind of ['session','day','revision','measurement','focus','phase','logout']){
    const a=setup();await a.ready();a.agree();a.send().resolve(answer);await flush();
    a.click('reportClose628');let next={...base};
    if(kind==='session')a.state.session.token='different';
    if(kind==='day')next.asOf=a.c.day='2026-12-28';
    if(kind==='revision')next.revision='changed';
    if(kind==='measurement')next.sections=[{...base.sections[0],lines:['changed']}];
    if(kind==='phase'){a.c.birth='2026-10-01';next=infant;}
    if(kind==='logout')a.c.resetReport628();
    await a.ready(next);
    if(kind==='focus'){
      const sel=a.el('reportFocus630');sel.value='quality';sel.onchange();
    }else assert.equal(a.el('reportActions630').children.length,1);
    a.pick();assert.equal(a.el('reportResult628').all(),'');
    assert.equal(a.requests.length,3);
    assert.equal(a.el('reportConfirm628').checked,false);
  }
});
test('a known home revision change clears even an open answer and its controls',async()=>{
  const a=setup();await a.ready();a.agree();a.send().resolve(answer);await flush();
  a.state.revision='new';a.c.invalidateReport630();
  assert.equal(a.c.reportCache630.length,0);assert.equal(a.el('reportResult628').all(),'');
  assert.equal(a.el('reportOptions630').all(),'');assert.equal(a.el('reportConfirm628').checked,false);
});

test('the birth date cuts off earlier weeks and links directly to the first entry',async()=>{
  for(const mode of ['overall','week','month']){
    const a=setup(),r={...week,mode,born:true,topics:[],sections:[],warnings:['출생 후 기록 필요']};
    if(mode==='overall')Object.assign(r,{anchor:'',prev:null});
    if(mode==='month')Object.assign(r,{anchor:'2026-12',prev:'2026-11',start:'2026-12-01'});
    a.c.birth=r.asOf;
    let opened;
    a.c.openNursery=(type,fromReport)=>{opened=[type,fromReport];};
    a.click(mode==='week'?'aiWeek628':mode==='month'?'aiMonth628':'aiReport628');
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
    a.click('aiMonth628');
    a.requests[0].resolve({...week,mode:'month',anchor:'2026-12',prev:'2026-11',start:'2026-12-01',born:true,sections:[],topics:[]});
    await flush();
    assert.equal(a.el('reportPrev628').disabled,!canGo);
    assert.equal(a.el('reportActions630').all().includes('이전 기간 보기'),canGo);
    a.click('reportPrev628');assert.equal(a.requests.length,canGo?2:1);
  }
});
test('no offline send or stale consent, explicit reconfirmation sends exactly once',async()=>{
  const a=setup();a.c.birth='2026-10-01';await a.ready(infant);
  const focus=a.el('reportFocus630');focus.value='feeding';focus.onchange();a.pick(1);a.agree();
  a.c.navigator.onLine=false;a.send();
  assert.equal(a.requests.length,1);assert.equal(focus.disabled,false);
  assert.equal(a.el('reportOptions630').children[1].disabled,false);
  assert.equal(a.el('reportConfirm628').checked,false);
  assert.doesNotMatch(a.el('reportActions630').all(),/해설로 이동/);
  a.click('reportRefresh628');assert.equal(a.requests.length,1);
  assert.equal(a.el('reportConfirm628').disabled,true);
  a.c.navigator.onLine=true;a.c.resumeUnsent636();a.send();assert.equal(a.requests.length,1);
  assert.equal(a.el('reportConfirm628').disabled,false);
  assert.equal(a.el('reportConfirm628').checked,false);
  a.click('reportRefresh628');a.requests.at(-1).resolve(structuredClone(infant));await flush();
  assert.equal(focus.value,'feeding');
  assert.equal(a.el('reportOptions630').children[1].attrs['aria-pressed'],'true');
  assert.equal(a.el('reportConfirm628').checked,false);assert.equal(a.el('reportSend628').disabled,true);
  a.agree();const request=a.send();a.send();
  assert.equal(request.fn,'apiGrowthExplainV630');
  assert.deepEqual([...request.args[1].topics],['milk']);assert.equal(a.requests.length,3);
  request.resolve(answer);await flush();
  assert.match(a.el('reportResult628').all(),/달라진 점/);
});
test('an unsent selection never moves to changed observations, revisions or a new day',async()=>{
  for(const change of ['revision','data','day','phase','home']){
    const a=setup();a.c.birth='2026-10-01';await a.ready(infant);a.pick(1);a.agree();
    a.c.navigator.onLine=false;a.send();a.c.navigator.onLine=true;
    const next=structuredClone(infant);
    if(change==='revision')next.revision='new';
    if(change==='data')next.sections[1].lines[0]='새 값';
    if(change==='day')a.c.day=next.asOf='2026-12-28';
    if(change==='phase')a.c.birth='2026-10-02';
    if(change==='home')a.state.revision='live-2';
    a.click('reportRefresh628');a.requests.at(-1).resolve(next);await flush();
    assert.equal(a.el('reportOptions630').children[1].attrs['aria-pressed'],'false');
    assert.equal(a.el('reportConfirm628').checked,false);
    assert.equal(a.requests.length,2);
  }
});

test('weekly, monthly and overall summaries explain opposite totals and averages before both periods without mutating the send scope',()=>{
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
  const legacy=render('milk',['이전 6일 360 mL','최근 2일 180 mL']);
  assert.match(legacy,/이전 6일 360 mL.*최근 2일 180 mL/);
  assert.doesNotMatch(legacy,/기록일 평균|반대로/);
});

test('each proposed question cites only the topics actually sent, with the right measure',async()=>{
  const a=setup(),milk=infant.sections.find(s=>s.key==='milk'),sleep=infant.sections.find(s=>s.key==='sleep');
  const why=(q,p=[milk,sleep])=>a.c.evidence638(p,q);
  assert.match(why('수유의 기록일 평균량과 횟수를 함께 볼까요?'),/^수유 · 기록일 평균량 300 mL → 450 mL/);
  assert.match(why('수유 횟수는 어떻게 비교할까요?'),/^수유 · 기록일 평균 4회 → 4회/);
  assert.match(why('자정을 넘긴 수면은요?'),/^수면 · 기록일 평균 60분 → 50분/);
  assert.doesNotMatch(why('다음 진료에서는요?'),/몸무게/);
  const gaps={...milk,lines:['이전 · 2/7일 기록 · 3회 · 양 미입력 1회','이번 · 2/7일 기록 · 4회 · 양 미입력 2회','기록일 평균 1.5회 → 2회','입력한 양만 더했어.']};
  assert.match(why('양을 모르는 수유 기록은요?',[gaps]),/양 미입력 3회 · 양 비교 보류/);
});
test('a superseded local report action cannot open a stale result or insert a question',async()=>{
  const a=setup();await a.ready();a.agree();a.send().resolve(answer);await flush();
  const actions=a.el('reportActions630'),result=a.el('reportResult628');
  assert.match(actions.all(),/이번 해설 다시 보기/);
  const old=actions.children[0],button=result.children.find(n=>n.id==='ol').children[0].children.at(-1);
  a.state.revision='different';a.c.invalidateReport630();old.onclick();button.onclick();
  assert.equal(result.all(),'');assert.equal(a.c.reportCache630.length,0);
  assert.equal(a.requests.length,2);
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
  const b=setup();b.c.birth=a.c.birth;b.c.day=a.c.day;b.click('aiMonth628');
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
test('cancel drops late answers and rechecks remaining calls only on explicit request, even if still pending',async()=>{
  for(const early of [false,true]){
    const a=setup();await a.ready();a.agree();const req=a.send();a.click('reportCancel628');
    assert.doesNotMatch(a.el('reportActions630').all(),/해설로 이동/);
    assert.match(a.el('reportBalance628').all(),/취소.*다시 선택/);
    assert.equal(a.el('reportPick630').visible(),false);
    const check=a.el('reportBalance628').children[0];
    if(early){check.onclick();a.click('reportRefresh628');}
    assert.equal(a.requests.length,2);req.resolve(answer);await flush();
    if(!early){assert.equal(a.requests.length,2);check.onclick();}
    assert.equal(a.requests.length,3);assert.equal(a.requests[2].fn,'apiGrowthReportV628');
    assert.equal(a.c.reportCache630.length,0);
    a.requests[2].resolve({...base,remaining:6});await flush();
    assert.match(a.el('reportBalance628').all(),/6회/);
    assert.equal(a.el('reportResult628').all(),'');assert.equal(a.el('reportFocus630').disabled,false);
    a.pick();a.send();assert.equal(a.requests.length,3);
    assert.equal(a.el('reportConfirm628').checked,false);assert.equal(a.el('reportSend628').disabled,true);
  }
});
test('pending quota recheck cannot cross account or sheet changes and cannot replay a generation',async()=>{
  for(const next of [a=>a.click('reportClose628'),a=>a.state.session.token='other',a=>a.c.resetReport628(),a=>{a.state.revision='new';a.c.invalidateReport630();}]){
    const a=setup();await a.ready();a.agree();const req=a.send();a.click('reportCancel628');
    a.el('reportActions630').children[0].onclick();next(a);
    req.reject(Error('fixture'));await flush();
    assert.equal(a.requests.length,2);assert.equal(a.c.reportCache630.length,0);
    if(a.state.revision==='new'){a.click('reportRefresh628');assert.equal(a.requests[2].fn,'apiGrowthReportV628');}
  }
});
test('new topic after success clears consent, allows cached recall and needs a fresh explicit send',async()=>{
  const a=setup();a.c.birth='2026-10-01';await a.ready(infant);
  a.agree();a.send().resolve(answer);await flush();
  const result=a.el('reportResult628'),buttons=a.el('reportActions630').children;
  assert.match(result.all(),/다른 항목 선택/);assert.match(buttons[1].textContent,/다른 항목 선택/);
  const pick=result.children.find(n=>n.children.some(x=>x.type==='date')).children.find(n=>n.type==='date');
  pick.value='2027-01-10';buttons[0].onclick();assert.ok(result.children.some(n=>n.children.includes(pick)));
  result.children.at(-1).onclick();assert.equal(result.all(),'');assert.equal(a.c.reportJob628.selected.length,0);
  buttons[0].onclick();assert.match(result.all(),/진료 때/);assert.match(a.el('reportBalance628').all(),/추가 차감 없음/);
  buttons[1].onclick();a.pick(1);a.send();assert.equal(a.requests.length,2);
  assert.equal(a.el('reportConfirm628').checked,false);assert.equal(a.el('reportSend628').disabled,true);
  a.agree();const next=a.send();a.send();assert.equal(a.requests.length,3);assert.deepEqual([...next.args[1].topics],['milk']);
  next.resolve({...answer,remaining:0});await flush();
  assert.doesNotMatch(result.all(),/다른 항목 선택/);assert.match(a.el('reportBalance628').all(),/0회 남음/);
});

test('guide preview shares its read only with the same period and live revision',async()=>{
  const a=setup();
  function useGuide(ctx,change){
    Object.assign(ctx.aiGuide626,{mode:'overall',at:Date.now(),context:ctx.context638(),request:Promise.resolve(structuredClone(base))},change);
  }
  useGuide(a.c);
  a.c.openReport628('overall','',a.el('aiPreview647'));await flush();
  assert.equal(a.requests.length,0);
  assert.ok(a.el('reportReview630').scrolled);assert.equal(a.el('reportConfirm628').checked,false);
  assert.equal(a.el('reportConsent628').visible(),false);
  a.click('reportRefresh628');assert.equal(a.requests.length,1);assert.equal(a.requests[0].fn,'apiGrowthReportV628');
  for(const change of [{mode:'week'},{at:Date.now()-40000},{context:'stale'}]){
    const b=setup();useGuide(b.c,change);b.click('aiReport628');assert.equal(b.requests.length,1);
  }
  const c=setup();let done;
  useGuide(c.c,{request:new Promise(resolve=>done=resolve)});
  c.click('aiReport628');c.state.revision='new';done(structuredClone(base));await flush();
  assert.equal(c.el('reportSections628').all(),'');assert.equal(c.requests.length,0);
});
