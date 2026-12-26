import assert from 'node:assert/strict';
import {test} from 'node:test';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const source=name=>readFileSync(new URL('../src/modules/'+name+'.js',import.meta.url),'utf8');
const document={createElement:()=>({
  children:[],append(...elements){this.children.push(...elements);},appendChild(el){this.append(el);},
  replaceChildren(){this.children=[];},setAttribute(name,v){this[name]=v;},
  get all(){return [this.textContent,...this.children.map(x=>x.all)].join(' ');}
})};
const c=vm.createContext({document,text(el,s){el.textContent=s;}});
vm.runInContext(source('nursery')+'\n'+source('duo'),c);
const key='2024-02';
const empty={days:0,feeds:0,milkMl:0,milkMissing:0,meals:0,foodGrams:0,foodMissing:0,diapers:0,wet:0,dirty:0,sleeps:0,sleepMinutes:0,legacy:0};
const totals=(care={},values={})=>({month:key,days:29,posts:1501,photos:1001,care:{...empty,...care},...values});
const render=raw=>c.monthRecapCard(raw,key).all;
test('a full leap month can exceed the page limit in both counts',()=>{
  assert.match(render(totals()),/29일.*1,501개.*1,001장/);
  assert.doesNotMatch(render(totals()),/돌봄/);
});
test('reject inconsistent or stale data while leaving the editor available',()=>{
  for(const x of [undefined,null,{},totals({},{month:'2024-03'}),totals({},{days:30}),totals({},{days:1,posts:0}),totals({},{photos:-1}),totals({days:1,feeds:1,milkMissing:2}),totals({days:31,diapers:2}),totals({sleeps:1,sleepMinutes:8})]){
    assert.match(render(x),/새로고침/);assert.doesNotMatch(render(x),/기록한 날/);
  }
});
test('no posts and no care remains distinct from a failed response',()=>{
  const text=render(totals({},{days:0,posts:0,photos:0}));
  assert.match(text,/0일.*0개.*0장.*공유한 글은 없어/);assert.doesNotMatch(text,/새로고침/);
});
test('sleep from a wake-up post next month can be the only event',()=>{
  const text=render(totals({days:1,sleeps:1,sleepMinutes:65},{days:0,posts:0,photos:0}));
  assert.match(text,/돌봄을 기록한 1일.*1시간 5분.*이달에 걸친/);
});
test('zero, unmeasured, diapers and excluded legacy posts are explicit',()=>{
  const text=render(totals({days:2,feeds:2,milkMissing:2,meals:1,diapers:1,wet:1,dirty:1,legacy:3}));
  assert.doesNotMatch(text,/0 mL/);assert.match(text,/양 미입력 2회.*0 g.*소변 1회 · 대변 1회.*3건/);
  assert.match(render(totals({legacy:1})),/돌봄 합산 기준.*1건/);
});
test('month totals use the existing monthly read rather than daily or paged requests',()=>{
  const js=source('duo').split('function monthRecapCard')[1].split('var mine=data.entries')[0];
  assert.match(js,/apiMonthV670/);assert.doesNotMatch(js,/care_day|search_posts|fetch\(/);
  assert.ok(js.indexOf('if(!active())return;')<js.indexOf('status.before'));
});
