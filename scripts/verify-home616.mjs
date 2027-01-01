import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';

const source=readFileSync(new URL('../src/modules/home.js',import.meta.url),'utf8');
const app=readFileSync(new URL('../src/app.js',import.meta.url),'utf8');
const clock=app.slice(app.indexOf('var KST_OFFSET_MIN='),app.indexOf('function uuid()'));
function fixture(store=new Map(),io=true){
  const elements={},opened=[],observers=[];
  let now=Date.parse('2026-12-31T15:00:00Z');
  class Clock extends Date {
    constructor(...args){super(...(args.length?args:[now]));}
  }
  class Observer {
    constructor(fn){this.fn=fn;observers.push(this);}
    observe(node){this.target=node;}
    disconnect(){this.disconnected=true;}
    report(intersectionRatio){this.fn([{intersectionRatio}]);}
  }
  const el=id=>elements[id]??={focus(){this.focused=true;}};
  const state={owner:'A',activeTab:'home',loginAttemptGeneration:1};
  const c=vm.createContext({
    Date:Clock,document:{hidden:false},state,el,IntersectionObserver:io?Observer:undefined,
    show:n=>n.hidden=false,hide:n=>n.hidden=true,text:(n,value)=>n.textContent=value,
    overlayOpen:()=>state.overlay,currentUserId:()=>state.owner,
    storageGet:key=>store.get(key),storageSet(key,value){store.set(key,value);return true;},
    openMonth:month=>opened.push(month)
  });
  vm.runInContext(clock+'\n'+source,c);
  const render=()=>c.renderHomeMonth(c.today());
  render();
  return {c,store,opened,observers,render,state,el,card:el('homeMonthCard'),
    open:el('homeMonthOpen'),later:el('homeMonthLater'),label:el('homeMonthLabel'),
    time:stamp=>now=Date.parse(stamp)};
}

test('previous month uses the Korean day, including new year and leap February',()=>{
  const f=fixture();
  assert.equal(f.label.textContent,'2026년 12월 · 우리의 한 달');
  f.open.onclick();
  assert.deepEqual(f.opened,['2026-12']);
  f.time('2028-02-29T14:59:59Z');f.render();
  assert.equal(f.label.textContent,'2028년 1월 · 우리의 한 달');
  f.time('2028-02-29T15:00:00Z');f.render();f.open.onclick();
  assert.deepEqual(f.opened,['2026-12','2028-02']);
  assert.equal(f.store.size,1);
});
test('a home card is counted on screen, never while hidden, in another tab or behind a dialog',()=>{
  const f=fixture(),obs=f.observers[0];
  assert.equal(obs.target,f.card);
  f.c.document.hidden=true;obs.report(1);f.c.document.hidden=false;
  f.state.activeTab='records';obs.report(1);f.state.activeTab='home';
  f.state.overlay=true;obs.report(1);f.state.overlay=false;
  obs.report(0.2);assert.equal(f.store.size,0);
  assert.equal(fixture(f.store).card.hidden,false);
  obs.report(0.75);
  assert.equal(obs.disconnected,true);
  f.render();
  assert.equal(f.card.hidden,false);
  assert.equal(f.observers.length,1);
  assert.deepEqual([...f.store.values()],['2026-12']);
  assert.equal(fixture(f.store).card.hidden,true);
  f.state.loginAttemptGeneration++;f.render();
  assert.equal(f.card.hidden,true);
  assert.deepEqual(f.opened,[]);
});
test('later folds this month for this user and leaves the next account independent',()=>{
  const f=fixture();
  f.later.onclick();
  assert.equal(f.el('questionsHome645').focused,true);
  f.render();assert.ok(f.card.hidden);
  f.state.owner='B';f.render();assert.equal(f.card.hidden,false);
  f.state.owner='A';f.render();assert.ok(f.card.hidden);
  f.time('2027-01-31T15:00:00Z');f.render();assert.equal(f.card.hidden,false);
  assert.deepEqual(f.opened,[]);
});
test('a stale observer or button cannot act for another account or month',()=>{
  const f=fixture(),oldOpen=f.open.onclick,oldLater=f.later.onclick;
  f.state.owner='B';oldOpen();f.render();oldLater();f.observers[0].report(1);
  assert.ok(f.observers[0].disconnected);
  assert.equal(f.store.size,0);
  f.time('2027-02-02T12:01:00Z');f.open.onclick();
  assert.equal(f.label.textContent,'2027년 1월 · 우리의 한 달');
  f.state.logoutBusy=true;f.open.onclick();
  f.state.owner='';f.render();assert.ok(f.card.hidden);
  assert.deepEqual(f.opened,[]);
  assert.equal(f.store.size,0);
});
test('if storage and visibility tracking are unavailable, later still folds the current card',()=>{
  const f=fixture(new Map(),false);
  f.c.storageSet=()=>false;
  f.later.onclick();f.render();
  assert.equal(f.card.hidden,true);
  assert.equal(f.store.size,0);
});
test('the home invitation stays in home-only shortcuts, independently of the month entry menu',()=>{
  const html=readFileSync(new URL('../src/index.template.html',import.meta.url),'utf8');
  const updates=html.slice(html.indexOf('id="homeUpdates"'),html.indexOf('id="views645"'));
  assert.match(updates,/id="homeMonthCard" class="hidden"/);
  assert.match(updates,/id="homeMonthOpen" type="button" aria-haspopup="dialog"/);
  assert.match(updates,/id="homeMonthLater"/);
  assert.match(html,/id="monthMore"/);
  assert.match(app,/renderHomeMonth\(today\(\)\);/);
});
