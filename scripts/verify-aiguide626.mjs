import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';

const source=name=>readFileSync(new URL('../src/modules/'+name+'.js',import.meta.url),'utf8');
const guide=source('aiguide');
const tick=()=>new Promise(resolve=>setImmediate(resolve));
const good={enabled:true,remaining:9,limit:10,model:'gpt-6.3-astra',
  mode:'overall',anchor:'',asOf:'2027-01-01',start:'2026-10-03',end:'2026-12-31',
  priorStart:'2026-07-05',priorEnd:'2026-10-02',prev:null,next:null,born:false,revision:'local',
  sections:[{key:'efw',title:'추정 체중',lines:['최근 180일 중 2회 · 이번 기간 1회','20주 1일 320 → 25주 1일 700 g','최근 35일 +380 g']},
    {key:'ac',title:'배둘레',lines:['이전 1회','다른 날에 같은 항목을 측정한 기록이 필요해.']}],warnings:[],topics:['efw']};
const life={...good,mode:'week',born:true,anchor:'2026-12-25',start:'2026-12-25',priorStart:'2026-12-18',priorEnd:'2026-12-24',
  sections:[{key:'weight',title:'몸무게',lines:['마지막 측정 · 3 kg','다른 날에 한 번 더 재야 해.']},
    {key:'milk',title:'수유',lines:['이전 · 3/7일 기록 · 12회 · 110 mL','이번 · 5/7일 기록 · 18회 · 180 mL']}],topics:['milk']};
function setup(born=false){
  const nodes={},requests=[],opens=[],state={session:{token:'local'},sheetReturn:{}};
  function el(id){
    return nodes[id]??={id,off:true,value:'',open:false,scrollTop:40,
      classList:{toggle(_,v){nodes[id].off=v;},contains(){return nodes[id].off;}},
      firstChild:{},lastChild:{},replaceChildren(){this.value='';},setAttribute(k,v){this[k]=v;},
      querySelector:selector=>el(selector==='b'?id+' b':selector),contains:()=>false,
      scrollIntoView(){this.scrolled=true;},focus(){this.focused=true;}};
  }
  const hide=n=>n.off=true,show=n=>n.off=false;
  const ctx=vm.createContext({state,el,hide,show,text:(n,value)=>n.value=value,
    navigator:{onLine:true},document:{activeElement:null,querySelector:el},noteState:{seq:0},unwrap:x=>x,
    careBirth623:()=>born?'2026-01-01':'',today:()=>good.asOf,
    calendarDay:s=>Date.parse(s+'T00:00:00Z')/86400000,
    openOverlaySheet(id,back){show(el(id));state.sheetReturn[id]=back;},
    closeOverlaySheet(id){hide(el(id));if(state.sheetReturn[id])show(el(state.sheetReturn[id]));},
    openCheckupNotes(){
      opens.push('check');show(el('checkupNotes'));ctx.noteState.seq++;return Promise.resolve(true);
    },
    openNursery(filter,preview){
      assert.equal(filter,'');assert.equal(preview,true);state.nursery={};show(el('nursery'));
    },
    careOpen623(mode,refresh,preview){
      assert.ok(refresh&&preview);opens.push(mode);state.nursery.comparison={};return Promise.resolve();
    },
    callApi:(fn,args,timeout)=>new Promise((resolve,reject)=>requests.push({fn,args,timeout,resolve,reject}))});
  vm.runInContext(source('growthreport')+'\n'+guide,ctx);
  ctx.bindAIGuide626();ctx.renderAIEntry626({phase:born?'BORN':'PREGNANCY'});
  return {el,ctx,state,requests,opens};
}
test('entry has no background query, opening reads one calculated report and demo sends nothing',async()=>{
  const {el,requests,opens}=setup();
  assert.equal(requests.length,0);
  el('aiHome626').onclick();
  assert.equal(requests.length,1);
  assert.equal(requests[0].fn,'apiGrowthReportV628');
  assert.deepEqual(JSON.parse(JSON.stringify(requests[0].args)),['local',{mode:'overall',anchor:''}]);
  assert.equal(requests[0].timeout,24000);
  requests[0].resolve(good);await tick();
  el('aiDemo626').open=true;
  assert.match(el('aiSample626').value,/가상 추정 체중/);
  assert.ok(el('aiAskOne626').value!==el('aiAskTwo626').value);
  assert.match(el('aiStatus626').value,/GPT-6.3 Astra.*10회 중 9회/);
  assert.equal(requests.length,1);assert.deepEqual(opens,[]);
  assert.match(el('aiChange647').value,/추정 체중.*35일.*380 g/);
  assert.match(el('aiBasis647').value,/20주 1일 320 → 25주 1일 700 g/);
  assert.match(el('aiMissing647').value,/배둘레.*다른 날/);
  assert.equal(el('aiPreview647').off,false);
  assert.ok(el('aiBars647').off);
  assert.doesNotMatch(guide,/api\w*Explain|\.click\(|\.checked\s*=|localStorage|api\.openai|innerHTML/);
});
test('late counts never appear after close, reopen, logout or account switch',async()=>{
  const {ctx,state,el,requests}=setup(true);
  el('aiMore626').onclick();el('aiDemo626').open=true;
  el('aiClose626').onclick();
  assert.equal(el('moreSheet').off,false);assert.equal(el('aiDemo626').open,false);
  el('aiMore626').onclick();requests[0].resolve(life);await tick();
  assert.doesNotMatch(el('aiStatus626').value,/9회/);
  state.session.token='second';requests[1].resolve(life);await tick();
  assert.doesNotMatch(el('aiStatus626').value,/9회/);
  ctx.resetAIGuide626(true);assert.equal(el('aiStatus626').value,'');assert.equal(el('aiSheet626').off,true);
  for(const id of ['aiSample626','aiPhase626','aiHomeHint626','aiExplain626'])assert.equal(el(id).value,'');
  for(const id of ['aiCheck626','aiGrowth626','aiLife626'])assert.ok(el(id).off);
  assert.equal(state.sheetReturn.aiSheet626,undefined);
});
test('status handles missing or invalid quota, network interruptions, disabled and exhausted keys',async()=>{
  const {ctx,el,requests}=setup();
  ctx.navigator.onLine=false;
  el('aiHome626').onclick();
  assert.equal(requests.length,0);assert.equal(el('aiRetry626').off,false);
  ctx.navigator.onLine=true;
  for(const change of [{limit:0},{remaining:2.5},{remaining:-1},{remaining:11},{enabled:'yes'},{limit:undefined}]){
    const before=requests.length;
    el('aiRetry626').onclick();el('aiRetry626').onclick();
    assert.equal(requests.length,before+1);
    requests.at(-1).resolve({...good,...change});await tick();
    assert.match(el('aiStatus626').value,/확인하지 못/);
    assert.equal(el('aiRetry626').off,false);
  }
  el('aiRetry626').onclick();requests.at(-1).reject(Error('synthetic'));await tick();
  assert.equal(el('aiRetry626').off,false);
  el('aiRetry626').onclick();requests.at(-1).resolve({...good,enabled:false});await tick();
  assert.match(el('aiStatus626').value,/꺼져/);assert.doesNotMatch(el('aiStatus626').value,/Astra/);
  el('aiRetry626').onclick();requests.at(-1).resolve({...good,remaining:0,model:'other'});await tick();
  assert.match(el('aiStatus626').value,/10회를 모두/);assert.doesNotMatch(el('aiStatus626').value,/Astra/);
});
test('pregnancy and after-birth routes open only the requested preview and preserve return to More',async()=>{
  for(const [born,button,mode] of [[false,'aiCheck626','check'],[true,'aiGrowth626','growth'],[true,'aiLife626','life']]){
    const {el,opens,state,requests}=setup(born);
    el('aiMore626').onclick();
    assert.equal(el('aiCheck626').off,born);
    assert.equal(el('aiGrowth626').off,!born);assert.equal(el('aiLife626').off,!born);
    el(born?'aiCheck626':'aiLife626').onclick();assert.deepEqual(opens,[]);
    el(button).onclick();await tick();
    assert.deepEqual(opens,[mode]);assert.equal(el('aiSheet626').off,true);
    assert.equal(state.sheetReturn[born?'nursery':'checkupNotes'],'moreSheet');
    assert.equal(el(born?'#careAI624':'#fetalAI').open,true);
    assert.equal(el('summary').focused,true);
    requests[0].resolve(good);await tick();assert.equal(el('aiStatus626').value,'');
  }
});
test('routing ignores a stale note fetch or comparison switch and respects active form input',async()=>{
  for(const born of [false,true]){
    const {el,state,ctx}=setup(born);
    el('aiHome626').onclick();el(born?'aiLife626':'aiCheck626').onclick();
    if(born)state.nursery.comparison=null;else ctx.noteState.seq++;
    await tick();assert.equal(el('summary').focused,undefined);
    const parent=el(born?'nursery':'checkupNotes');
    parent.contains=()=>true;ctx.document.activeElement=el('typing');
    el('aiHome626').onclick();el(born?'aiLife626':'aiCheck626').onclick();await tick();
    assert.equal(el('summary').focused,undefined);
  }
});
test('first visit shows a usable hint only after the notes actually load',()=>{
  const {ctx,el}=setup();
  el('fetalReport').hidden=true;
  ctx.updateCheckHint626(false);assert.ok(el('aiCheckHint626').off);
  ctx.updateCheckHint626(true);assert.equal(el('aiCheckHint626').off,false);
  assert.match(el('aiCheckHint626').value,/3주.*주수/);
  el('fetalReport').hidden=false;
  ctx.updateCheckHint626(true);assert.ok(el('aiCheckHint626').off);
});
test('growth AI options require distinct days without duplicates and separate height methods',()=>{
  const c=vm.createContext({});
  vm.runInContext(source('growth'),c);
  const a={day:'2025-03-05'},b={day:'2025-03-04'};
  for(const i of [0,1,2,4]){
    assert.ok(c.growthPair626([a,b],i));
    for(const items of [[],[a],[a,a],[a,{...b,duplicate:true}],[{...a,duplicate:true},b]])assert.ok(!c.growthPair626(items,i));
  }
  assert.ok(!c.growthPair626([a,b],3));
});

test('a missing birth date after birth routes to date review without quota, AI or write requests',()=>{
  const {ctx,state,el,requests}=setup(false);
  state.home={app:{pregnancy:{phase:'BORN',birthDate:''}}};
  const seen=[];
  ctx.openSettings=()=>seen.push('settings');
  ctx.settingsPage=k=>seen.push(k);
  ctx.renderAIEntry626(state.home.app.pregnancy);
  assert.equal(el('aiHome626').off,true);
  assert.equal(el('aiHomeHint626').value,'');
  assert.equal(el('aiDate635').off,false);
  el('aiDate635').onclick();
  assert.deepEqual(seen,['settings','dates']);
  assert.ok(el('birthStatus').focused&&el('birthStatus').scrolled);
  assert.equal(requests.length,0);
  ctx.resetAIGuide626(true);
  assert.equal(el('aiDate635').off,true);
  assert.equal(el('aiHomeHint626').value,'');
});

test('bottom growth action names its actual dialog across date and account changes',()=>{
  const {ctx,state,el,requests}=setup(false);
  const tab=el('[data-tab=growth]');
  const check=missing=>{
    assert.equal(tab['aria-controls'],missing?'settings':'aiSheet626');
    assert.equal(tab['aria-controls'],el('aiMore626')['aria-controls']);
    assert.equal(tab['aria-label'],missing?'출생일 확인':'성장·AI');
    assert.equal(tab.lastChild.value,missing?'출생일':'성장·AI');
  };
  check(false);
  state.home={app:{phase:'BORN'}};ctx.renderAIEntry626();check(true);
  ctx.careBirth623=()=> '2026-01-01';ctx.renderAIEntry626();check(false);
  ctx.careBirth623=()=> '';ctx.renderAIEntry626();check(true);
  ctx.resetAIGuide626(true);check(false);
  assert.equal(requests.length,0);
});

const app=readFileSync(new URL('../src/app.js',import.meta.url),'utf8');
const extract=(s,f)=>s.match(new RegExp('^      function '+f+'\\([^]*?^      }','m'))[0];

test('More and Guide agree on unknown birth dates and keep prenatal topics archived',()=>{
  for(const date of ['', '2026-02-30', '2026-12-29', null]){
    const {ctx,state,requests,el}=setup(false);
    state.home={app:{phase:'BORN',pregnancy:date===null?null:{phase:'BORN',birthDate:date}}};
    const parent={};
    Object.assign(ctx,{
      today:()=> '2026-12-28',
      openSettings:()=>ctx.show(el('settings')),settingsPage:k=>ctx.selected=k,
      PRENATAL_TESTS:[],NUTRITION_GUIDE:[],FOOD_SAFETY:[],DANGER_SIGNS:[],PARTNER_TIPS:[],
      renderGuideList(){},reactionButton:(cls,title,click)=>({title,click})
    });
    vm.runInContext(extract(source('carepanel'),'careBirth623')+
      ['calendarDay','pregnancyForToday','currentPregnancyWeekInfo','renderGuidebook','openGuidebook'].map(f=>extract(app,f)).join('\n'),ctx);
    el('guideWeekCard').appendChild=b=>ctx.button=b;
    el('guidePastTitle').after=n=>ctx.archived=n;
    state.dialogReturnFocus=parent;
    state.lastGuide={};
    ctx.renderAIEntry626();
    assert.equal(el('aiDate635').off,false);
    assert.equal(el('aiMore626')['aria-controls'],'settings');
    assert.match(el('aiMore626').querySelector('b').firstChild.value,/출생일 확인/);
    ctx.openGuidebook();
    assert.match(el('guidebookTitle').value,/돌봄 안내/);
    assert.equal(ctx.archived,el('guideDangerPanel637'));
    assert.equal(ctx.archived.open,false);
    assert.ok(el('guideResume').off&&!el('guidePast').open&&!el('guidePastTitle').off);
    assert.equal(ctx.button.title,'출생일 확인');
    ctx.button.click();
    assert.equal(state.dialogReturnFocus,parent);
    assert.ok(el('guidebook').off&&!el('settings').off);
    assert.equal(ctx.selected,'dates');
    ctx.closeOverlaySheet('settings');
    ctx.selected='';
    ctx.show(el('moreSheet'));el('aiMore626').onclick();
    assert.ok(el('moreSheet').off&&!el('settings').off&&el('aiSheet626').off);
    assert.equal(ctx.selected,'dates');
    assert.ok(el('birthStatus').focused&&el('birthStatus').scrolled);
    assert.equal(requests.length,0);
    ctx.closeOverlaySheet('settings');
    assert.equal(el('moreSheet').off,false);
    state.home.app.pregnancy={phase:'BORN',birthDate:'2026-12-28',valid:true};
    ctx.renderAIEntry626();
    assert.equal(el('aiMore626')['aria-controls'],'aiSheet626');
    assert.match(el('aiMore626').querySelector('b').firstChild.value,/AI 해설/);
    el('aiMore626').onclick();
    assert.equal(requests.length,1);
    assert.ok(!el('aiGrowth626').off&&el('aiCheck626').off);
  }
});

test('a stale AI hub closes when a birth date needs review and does not open prenatal data',async()=>{
  const {state,ctx,el,requests,opens}=setup(false);
  el('aiMore626').onclick();
  state.home={app:{pregnancy:{phase:'BORN',birthDate:''}}};
  ctx.renderAIEntry626();
  requests[0].resolve(good);await tick();
  assert.equal(el('aiSheet626').off,true);
  assert.equal(el('aiSample626').value,'');
  assert.equal(el('aiStatus626').value,'');
  el('aiCheck626').onclick();
  assert.deepEqual(opens,[]);
  assert.equal(requests.length,1);
  ctx.resetAIGuide626(true);
  assert.equal(el('aiMore626')['aria-controls'],'aiSheet626');
});

test('weekly overview compares recorded days only, keeps incomplete items separate and clears sensitive text',async()=>{
  for(const [counts,label] of [[['3/7','5/7'],'2일 늘었어'],[['6/7','5/7'],'1일 줄었어'],[['5/7','5/7'],'같아'],[['2/3','5/7'],'비교']]){
    const {el,ctx,requests}=setup(true);
    el('aiHome626').onclick();
    assert.equal(requests.length,1);
    assert.deepEqual(JSON.parse(JSON.stringify(requests[0].args)),['local',{mode:'week',anchor:''}]);
    const rows=structuredClone(life);
    rows.sections[1].lines=['이전 · '+counts[0]+'일 기록 · 35회','이번 · '+counts[1]+'일 기록 · 20회'];
    requests[0].resolve(rows);await tick();
    assert.equal(el('aiBars647').off,false);
    assert.equal(el('aiOld647').value,+counts[0][0]);
    assert.equal(el('aiOld647').max,+counts[0][2]);
    assert.equal(el('aiNewDays647').value,counts[1]+'일');
    assert.ok(el('aiChange647').value.includes(label));
    assert.equal(el('aiAvailable647').value,'비교 가능 · 수유');
    assert.match(el('aiMissing647').value,/몸무게.*다른 날/);
    assert.equal(el('aiPreview647').off,false);
    assert.match(el('aiHome626 b').firstChild.value,/비교 1개/);
    el('aiClose626').onclick();
    for(const id of ['aiMissing647','aiPeriod647','aiBasis647','aiChange647','aiAvailable647','aiNewDays647'])assert.equal(el(id).value,'');
    assert.equal(el('aiOld647').value,0);
    assert.equal(requests.length,1);
    ctx.resetAIGuide626(true);
    assert.doesNotMatch(el('aiHome626 b').firstChild.value,/비교 1개/);
  }
});
test('no automatic generation or fabricated rows on incomplete, disabled, exhausted or malformed overviews',async()=>{
  for(const change of [{topics:[],sections:[]},{remaining:0},{enabled:false},{model:'other'},{end:'2026-12-29'},{start:'2026-02-01'},{born:false},{topics:['unknown']}]){
    const {el,requests}=setup(true);
    el('aiHome626').onclick();requests[0].resolve({...life,...change});await tick();
    assert.ok(el('aiPreview647').off);
    el('aiPreview647').onclick();
    if(change.topics?.length===0)assert.ok(el('aiBars647').off);
    if('start' in change||'end' in change||'born' in change||change.topics?.length){
      assert.equal(el('aiRetry626').off,false);
      assert.equal(el('aiBasis647').value,'');
    }
    assert.equal(requests.length,1);
  }
});
test('stale overview responses never repopulate the summary after a new day, revision, or phase',async()=>{
  for(const update of [a=>a.state.revision='other',a=>a.ctx.today=()=> '2027-01-02',a=>a.state.home={app:{pregnancy:{phase:'BORN',birthDate:'2026-04-05'}}}]){
    for(const early of [true,false]){
      const a=setup(true);a.el('aiHome626').onclick();
      if(!early){a.requests[0].resolve(life);await tick();assert.equal(a.el('aiBars647').off,false);}
      update(a);a.ctx.invalidateReport630();
      if(early){a.requests[0].resolve(life);await tick();}
      assert.ok(a.el('aiPreview647').off&&a.el('aiBars647').off);
      assert.equal(a.el('aiAvailable647').value,'');
      assert.equal(a.el('aiRetry626').off,false);
      assert.equal(a.requests.length,1);
    }
  }
});

test('late preview errors cannot erase the replacement snapshot',async()=>{
  const a=setup(true);a.el('aiHome626').onclick();
  a.state.revision='fresh';a.ctx.invalidateReport630();a.el('aiRetry626').onclick();
  assert.equal(a.requests.length,2);
  a.requests[1].resolve(life);await tick();a.requests[0].reject(Error('late'));await tick();
  assert.equal(a.el('aiPreview647').off,false);assert.equal(a.el('aiRetry626').off,true);
  assert.equal(a.el('aiNewDays647').value,'5/7일');
});
