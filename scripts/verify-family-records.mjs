import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import vm from 'node:vm';
import {buildPage} from './build-web.mjs';
const html=buildPage({compact:false});
function run(names,context){
  const env=vm.createContext(context);
  for(const name of names){
    const fn=html.match(new RegExp('^      function '+name+'\\([^]*?^      }','m'));
    assert.ok(fn,name);vm.runInContext(fn[0],env);
  }
  return env;
}
test('the 10th tap survives later taps, undo and session restoration',()=>{
  let now=60000, raw;
  const state={kick:{count:0}};
  const c=run(['kickTap','kickUndo','persistKickSession','loadKickSession','kickMinutes','buildKickBody'],{
    state,Date:{now:()=>now},formatClock:String,toast(){},navigator:{},renderKickCounter(){},
    kickStorageKey:()=>'key',storageGet:()=>raw,storageSet:(_,v)=>{raw=v}
  });
  for(let i=0;i<10;i++){now=60000+Math.round(i*480000/9);c.kickTap();}
  now=780000;c.kickTap();state.kick=c.loadKickSession();
  assert.match(c.buildKickBody(state.kick),/12분[^]*10회까지 8분/);
  c.kickUndo();assert.equal(state.kick.lastTapAt,540000);
  c.kickUndo();assert.equal(c.kickMinutes(state.kick),0);
  c.kickTap();assert.equal(c.kickMinutes(state.kick),12);
  assert.equal(c.kickMinutes({count:11,lastTapAt:now,startAt:60000}),0);
});
test('shared checklist shows a held decision without recommending it as complete',()=>{
  const nodes={};
  const c=run(['preparationReady','preparationSummary','renderPreparationHomeSummary'],{el:id=>nodes[id]??={},text:(el,t)=>el.value=t});
  const i={priority:'essential',timing:'before',prepState:'hold',content:'보류한 항목'};
  c.renderPreparationHomeSummary([i]);
  assert.equal(nodes.summaryChecklistDesc.value,'구매 보류 1개');
  c.renderPreparationHomeSummary([i,{...i,prepState:'planned',content:'먼저 준비'}]);
  assert.equal(nodes.summaryChecklistDesc.value,'먼저 준비 · 구매 보류 1개');
});
test('account-scoped inbox never offers another account’s health, note or counter keys',()=>{
  const keys=['ilkong_health_drafts_A','ilkong_checkup_draft_B_2026-11-12','ilkong_checkup_draft_A_2026-12-12','ilkong_kick_v290_B'];
  const c=run(['scopedDraftKeys'],{window:{localStorage:{length:keys.length,key:i=>keys[i]}},hasLocalDraft:k=>keys.includes(k)});
  assert.deepEqual([...c.scopedDraftKeys('A')],[keys[0],keys[2]]);
});
test('same-week birth corrections never rewrite earlier scheduled questions',()=>{
  const state={home:{app:{pregnancy:{phase:'BORN',birthDate:'2027-01-19'},birthEvents:[{birth:'2027-01-02',on:'2027-01-02'},{birth:'2027-01-19',on:'2027-01-20'}]}}};
  const c=run(['calendarDay','weeklyQuestion'],{state,today:()=> '2027-01-21'});
  vm.runInContext(html.match(/^      var PUBLISHED_QUESTIONS_START=[^]*?(?=^      function weeklyQuestion)/m)[0],c);
  const before=c.weeklyQuestion('2027-01-18');
  assert.equal(c.weeklyQuestion(),before);
  assert.equal(c.weeklyQuestion('2027-01-04'),c.FIRST_MEETING_QUESTION);
  assert.equal(c.weeklyQuestion('2027-01-25'),c.FIRST_MEETING_QUESTION);
  assert.ok(before);
});
