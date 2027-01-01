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
test('retiring the counter leaves historical categories, health changes and the labor timer available',()=>{
  assert.doesNotMatch(html,/quickKick|openKickMore|kickCounter|kickStorageKey|openKickCounter|saveKickRecord|kickTap/);
  assert.match(html,/<option value="CAT:태동">👣 태동<\/option>/);
  assert.match(html,/<option>태동<\/option>/);
  assert.match(html,/kickTenMinutes:'태동 시간'/);
  assert.match(html,/id="laborTap" class="labor-tap"/);
  assert.match(html,/id="homeLabor"/);
  assert.match(html,/id="openLaborMore"/);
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
test('legacy counter drafts are private and available only for explicit device cleanup',()=>{
  const keys=['ilkong_health_drafts_A','ilkong_checkup_draft_B_2026-11-12','ilkong_checkup_draft_A_2026-12-12','ilkong_kick_v290_B','ilkong_kick_v290_A'];
  const c=run(['scopedDraftKeys','logoutDraftKeys'],{window:{localStorage:{length:keys.length,key:i=>keys[i]}},hasLocalDraft:k=>keys.includes(k)});
  assert.deepEqual([...c.scopedDraftKeys('A')],[keys[0],keys[2]]);
  assert.deepEqual([...c.logoutDraftKeys('A')],[keys[0],keys[2],keys[4]]);
  assert.deepEqual([...c.logoutDraftKeys('B')],[keys[1],keys[3]]);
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
