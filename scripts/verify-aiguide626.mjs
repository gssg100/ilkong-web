import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';

const source=name=>readFileSync(new URL('../src/modules/'+name+'.js',import.meta.url),'utf8');
const guide=source('aiguide');
const tick=()=>new Promise(resolve=>setImmediate(resolve));
const good={enabled:true,remaining:9,limit:10,model:'gpt-6.3-astra'};
function setup(born=false){
  const nodes={},requests=[],opens=[],state={session:{token:'local'},sheetReturn:{}};
  function el(id){
    return nodes[id]??={id,off:true,value:'',open:false,scrollTop:40,
      classList:{toggle(_,v){nodes[id].off=v;},contains(){return nodes[id].off;}},
      firstChild:{},lastChild:{},setAttribute(k,v){this[k]=v;},
      querySelector:selector=>el(selector),contains:()=>false,
      scrollIntoView(){this.scrolled=true;},focus(){this.focused=true;}};
  }
  const hide=n=>n.off=true,show=n=>n.off=false;
  const ctx=vm.createContext({state,el,hide,show,text:(n,value)=>n.value=value,
    navigator:{onLine:true},document:{activeElement:null,querySelector:el},noteState:{seq:0},unwrap:x=>x,
    careBirth623:()=>born?'2026-01-01':'',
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
  vm.runInContext(guide,ctx);
  ctx.bindAIGuide626();ctx.renderAIEntry626({phase:born?'BORN':'PREGNANCY'});
  return {el,ctx,state,requests,opens};
}
test('entry has no background query, example sends no data and reads no family records',async()=>{
  const {el,requests,opens}=setup();
  assert.equal(requests.length,0);
  el('aiHome626').onclick();
  assert.equal(requests.length,1);
  assert.equal(requests[0].fn,'apiCareAIStatusV626');
  assert.deepEqual(Array.from(requests[0].args),['local']);
  assert.equal(requests[0].timeout,9000);
  requests[0].resolve(good);await tick();
  el('aiDemo626').open=true;
  assert.match(el('aiSample626').value,/가상 추정 체중/);
  assert.ok(el('aiAskOne626').value!==el('aiAskTwo626').value);
  assert.match(el('aiStatus626').value,/GPT-6.3 Astra.*10회 중 9회/);
  assert.equal(requests.length,1);assert.deepEqual(opens,[]);
  assert.doesNotMatch(guide,/api\w*Explain|\.click\(|\.checked\s*=|localStorage|api\.openai|innerHTML/);
});
test('late counts never appear after close, reopen, logout or account switch',async()=>{
  const {ctx,state,el,requests}=setup(true);
  el('aiMore626').onclick();el('aiDemo626').open=true;
  el('aiClose626').onclick();
  assert.equal(el('moreSheet').off,false);assert.equal(el('aiDemo626').open,false);
  el('aiMore626').onclick();requests[0].resolve(good);await tick();
  assert.doesNotMatch(el('aiStatus626').value,/9회/);
  state.session.token='second';requests[1].resolve(good);await tick();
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
