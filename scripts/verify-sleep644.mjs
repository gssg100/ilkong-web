import {test} from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
import {compactDomCalls} from './build-web.mjs';

function node(tag) {
  return {tag,children:[],dataset:{},value:'',selectedIndex:0,append(...nodes){this.children.push(...nodes);},
    replaceChildren(...nodes){this.children=nodes;},appendChild(n){this.append(n);},setAttribute(){},
    get words(){return [this.textContent,...this.children.map(n=>n.words)].join(' ');},
    add(n){this.append(n);},addEventListener(){}};
}
const c=vm.createContext({today:()=> '2027-01-01',document:{createElement:node},text:(n,s)=>n.textContent=s,
  calendarDay:d=>Date.parse(d)/86400000,Option:function(label,value){this.textContent=label;this.value=value;}});
for(const m of ['nursery','duo','year','life'])vm.runInContext(readFileSync(new URL('../src/modules/'+m+'.js',import.meta.url),'utf8'),c);
c.careNow=()=> '12:00';
const day='2026-12-30';
const summary=(n,t,e)=>({day,feeds:0,milkMissing:0,milkMl:0,meals:0,foodMissing:0,foodGrams:0,diapers:0,wet:0,dirty:0,legacy:0,sleeps:n,sleepMinutes:t,sleepOverlapMinutes:e});
test('same minute may belong to multiple real entries, but never more than once to the total',()=>{
  const body=node('div'),row=summary(3,1,2);
  assert.ok(c.validCareDay(row,day));
  c.renderCareTotals(row,body,false);
  assert.match(body.words,/수면.*3건 · 1분.*중복 2분 제외/);
  assert.ok(c.validCareDay(summary(2,1440,1440),day));
  for(const args of [[1,1441,0],[2,0,2],[2,1,0],[1,5,1],[2,20,-1],[3,1,3],[2,1,0.5],[2,1,null],[0,1,0],[0,0,1],[2,1440,1441]]){
    assert.equal(c.validCareDay(summary(...args),day),false,String(args));
  }
  assert.equal(c.validCareDay(summary(0,0,0),day),true);
});
test('past server responses and partial month care render without making up excluded minutes',()=>{
  const body=node('div'),old=summary(2,240);
  delete old.sleepOverlapMinutes;
  assert.ok(c.validCareDay(old,day));
  c.renderCareTotals(old,body,false);
  assert.match(body.words,/2회 · 4시간/);
  assert.doesNotMatch(body.words,/중복/);
  const entry={month:'2024-02',days:0,posts:0,photos:0,care:{...summary(2,180,60),days:1}};
  assert.ok(c.validMonthRecap(entry,entry.month));
  assert.match(c.monthRecapCard(entry,entry.month).words,/2건 · 3시간.*중복 1시간 제외/);
  const bad={...entry,care:{...summary(31,29*1440+1,0),days:29}};
  assert.equal(c.validMonthRecap(bad,entry.month),false);
});
test('the sum of days agrees with monthly and yearly chart inputs at the calendar boundary',()=>{
  const dates=['2026-12-30','2026-12-31'];
  const data=c.lifeDays623(['00:30','01:00'].map((t,i)=>({id:i+1,title:'[육아] 수면',body:t+' · 120분',recordDate:dates[1]})),'2026-01-01','2027-01-01');
  assert.equal(data.overlap,true);
  const values=data.days.slice(-2).map(d=>d.sleep);
  assert.deepEqual([...values],[90,60]);
  const months=[{care:summary(2,150,90)},{care:summary(0,0,0)}];
  assert.deepEqual([...c.yearMonths(months,'sleepMinutes')],[values[0]+values[1],null]);
  assert.equal(c.yearAmount(150,'분'),c.sleepDuration644(150));
});
test('packed member reads keep their owner, digit suffix and release guards',()=>{
  const lines=[
    "    (function () {","      'use strict';",
    "var state={session:{token:'mock'},draft629:3,querySelectorAll:function(){return this.draft629;}};",
    "var upgradedSession=state.session;",
    "var oldSession=state.session,previous=oldSession.token;",
    "return [state.querySelectorAll(),state.session.token===previous,state.draft629];","    })();"];
  const raw=lines.join('\n'),out=compactDomCalls(raw);
  assert.ok(out.includes(lines[3])&&out.includes(lines[4]));
  assert.equal(JSON.stringify(vm.runInNewContext(out)),JSON.stringify(vm.runInNewContext(raw)));
});
