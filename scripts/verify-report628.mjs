// Synthetic responses only. Exercise the same view jobs and consent controls as the release.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';

const source=readFileSync(new URL('../src/modules/growthreport.js',import.meta.url),'utf8');
const flush=()=>new Promise(resolve=>setImmediate(resolve));
function node(id,label=''){
  const classes=new Set();
  return {id,textContent:label,children:[],attrs:{},isConnected:true,
    classList:{contains:k=>classes.has(k),toggle(k,v){if(v)classes.add(k);else classes.delete(k);}},
    setAttribute(k,v){this.attrs[k]=v;},replaceChildren(...values){this.children=values;this.textContent='';},
    appendChild(n){this.children.push(n);},append(...values){this.children.push(...values);},
    querySelector(){return this;},focus(){this.focused=true;},scrollIntoView(){this.scrolled=true;},
    visible(){return !classes.has('hidden');},all(){return [this.textContent,...this.children.map(n=>n.all())].join(' ');}};
}
const base={mode:'overall',anchor:'',prev:null,next:null,born:false,asOf:'2026-12-27',revision:'synthetic-revision',start:'2026-09-28',
  end:'2026-12-26',priorStart:'2026-06-30',priorEnd:'2026-09-27',warnings:['일부 기록을 제외했어.'],
  sections:[{key:'efw',title:'추정 체중',lines:['지난 기록 2회','400 → 720 g']},{key:'bpd',title:'머리 가로폭',lines:['다른 날의 기록이 필요해.']}],
  topics:['efw'],enabled:true,remaining:10,limit:10,model:'gpt-6.3-astra'};
const answer={explanation:'두 번의 기록을 비교했어.',questions:['다음에 어떤 내용을 기록할까요?','다른 검사 결과와 어떻게 볼까요?'],
  nextTip:'병원에서 안내한 주수도 적어 둬.',remaining:9,limit:10,model:'gpt-6.3-astra'};
const week={...base,mode:'week',anchor:'2026-12-20',prev:'2026-12-13',start:'2026-12-20',priorStart:'2026-12-13',priorEnd:'2026-12-19'};
function setup(){
  const elements={},requests=[],state={session:{token:'fixture'},sheetReturn:{},dialogReturnFocus:node('before')};
  const el=id=>elements[id]??=node(id);
  const hide=n=>n.classList.toggle('hidden',true),show=n=>n.classList.toggle('hidden',false);
  const c=vm.createContext({state,el,hide,show,text:(n,s)=>n.textContent=s,duoNode:node,navigator:{onLine:true},setTimeout:fn=>setImmediate(fn),
    uuid:()=>'generated',unwrap:r=>r,day:base.asOf,birth:'',today:()=>c.day,careBirth623:()=>c.birth,
    calendarDay:s=>Date.parse(s+'T00:00:00Z')/86400000,aiGuide626:{back:'moreSheet'},guideActive626:()=>true,
    resetAIGuide626(){hide(el('aiSheet626'));},openAIGuide626(more){c.returned=more;show(el('aiSheet626'));},
    openOverlaySheet(id){show(el(id));state.dialogReturnFocus=null;},
    callApi:(fn,args,ms)=>new Promise((resolve,reject)=>requests.push({fn,args,ms,resolve,reject}))});
  vm.runInContext(source,c);c.bindReport628();
  function click(id){el(id).onclick();}
  function agree(){el('reportConfirm628').checked=true;el('reportConfirm628').onchange();}
  function send(){click('reportSend628');return requests.at(-1);}
  async function ready(v=base){click('aiReport628');requests.at(-1).resolve(v);await flush();}
  return {el,state,requests,c,click,agree,ready,send};
}
test('report preview starts on demand, labels exactly the allowed sections, and never sends automatically',async()=>{
  const a=setup();assert.equal(a.requests.length,0);await a.ready();
  assert.equal(a.requests.length,1);assert.equal(a.requests[0].fn,'apiGrowthReportV628');
  assert.equal(JSON.stringify(a.requests[0].args),'["fixture",{"mode":"overall","anchor":""}]');
  assert.match(a.el('reportSections628').all(),/추정 체중 전송 대상.*400 → 720 g.*머리 가로폭 앱에서만/);
  assert.match(a.el('reportScope628').all(),/임신 중 · 종합 90일.*1개/);
  assert.equal(a.el('reportSend628').disabled,true);a.send();assert.equal(a.requests.length,1);
  a.agree();assert.equal(a.requests.length,1);assert.equal(a.el('reportSend628').disabled,false);
  const request=a.send();a.send();assert.equal(a.requests.length,2);
  assert.equal(request.fn,'apiGrowthExplainV628');assert.equal(request.ms,34000);
  assert.deepEqual(JSON.parse(JSON.stringify(request.args)),['fixture',{mode:'overall',anchor:'',id:'generated',confirmed:true,
    asOf:base.asOf,revision:base.revision,sections:base.sections,born:false,topics:base.topics}]);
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
    {...answer,nextTip:' '},{...answer,questions:['one','two\nthree']},...['stale','busy','limit','budget','billing','capacity','timeout',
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
  for(const name of ['apiGrowthReportV628','apiGrowthExplainV628'])assert.ok(api.includes(name+':true'));
  assert.match(api,/if\(name==='apiGrowthReportV628'\|\|name==='apiGrowthExplainV628'\) return send\(\);/);
});
