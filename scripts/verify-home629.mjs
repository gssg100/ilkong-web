// Synthetic DOMs only. Exercise the same functions used by the release.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import vm from 'node:vm';
const read=file=>readFileSync(new URL('../'+file,import.meta.url),'utf8').replace(/\r\n/g,'\n');
const app=read('src/app.js'),html=read('src/index.template.html');
function load(names,extra={},code=app){
  const ctx=vm.createContext(extra);
  for(const name of names){
    const start=code.indexOf('      function '+name+'(');
    assert.ok(start>=0,name);
    vm.runInContext(code.slice(start,code.indexOf('\n      }',start)+8),ctx);
  }
  return ctx;
}
function node(){
  return {children:[],hidden:false,focus(){this.focused=true;},classList:{toggle(name,v){this[name]=v;}},
    appendChild(n){this.children.push(n);},replaceChildren(){this.children=[];},
    querySelector(){return this.children[1];},querySelectorAll(){return this.children.map(n=>n.children[0]);},
    set innerHTML(v){this.replaceChildren();},addEventListener(k,v){this[k]=v;}};
}
function setup(phase='BORN',stored=null){
  const state={home:{app:{pregnancy:{phase}}}},nodes={},el=id=>nodes[id]??=node();
  const ctx=load(['shortcutOptions','shortcutPreferences','normalizeShortcutPreferences','renderShortcutSettings','saveShortcutPreferences'],{
    el,state,currentUserId:()=> 'A',storageGet:()=>stored,storageSet:(k,v)=>{assert.equal(k,'ilkong_shortcuts_v1_A');stored=v;return true;},
    document:{createElement:node,createTextNode:textContent=>({textContent})},
    hide:n=>n.hidden=true,show:n=>n.hidden=false,toast(){},renderFavoriteShortcuts(){},renderHomeSummary(){},
    duoButton:(name,click)=>({name,click,focus(){this.focused=true;}})
  });
  return ctx;
}
test('phase defaults and legacy preferences keep valid favorites and filter the retired counter',()=>{
  const c=setup();
  assert.deepEqual([...c.shortcutPreferences().favorites],['shift','health','memories']);
  assert.equal(c.shortcutPreferences().home,'month');
  c.state.home.app.pregnancy.phase='PREGNANCY';
  assert.equal(c.shortcutPreferences().home,'checklist');
  assert.deepEqual([...c.shortcutPreferences().favorites],['notes','checklist','memories']);
  for(const phase of ['PREGNANCY','BORN']){
    const d=setup(phase,JSON.stringify({home:'kick',favorites:['kick','notes','health']}));
    assert.deepEqual([...d.shortcutPreferences().favorites],['notes','health']);
    assert.equal(d.shortcutPreferences().home,'checklist');
  }
});
test('a full favorites list requires explicit choice, preserves order and restores focus',()=>{
  const c=setup();
  c.renderShortcutSettings();
  const swap=c.el('swap629'),list=c.el('shortcutChoices'),check=list.children[1].children[0];
  check.checked=true;check.change();
  assert.equal(check.checked,false);assert.equal(swap.hidden,false);
  assert.equal(swap.children.length,5);
  assert.deepEqual([...c.shortcutPreferences().favorites],['shift','health','memories']);
  swap.children[2].click();
  assert.deepEqual([...c.shortcutPreferences().favorites],['shift','notes','memories']);
  assert.equal(c.shortcutPreferences().home,'month');
  assert.ok(list.children[1].children[0].focused&&swap.hidden);
});
test('cancelling replacement, failed writes and stale lists never overwrite saved choices',()=>{
  const c=setup();c.renderShortcutSettings();
  const swap=c.el('swap629'),box=c.el('shortcutChoices').children[1].children[0];
  box.checked=true;box.change();swap.children[4].click();
  assert.ok(box.focused&&swap.hidden);
  box.checked=true;box.change();
  const write=c.storageSet;c.storageSet=()=>false;
  swap.children[1].click();
  assert.deepEqual([...c.shortcutPreferences().favorites],['shift','health','memories']);
  c.storageSet=write;
  c.saveShortcutPreferences('month',['month','tasks','shift']);
  swap.children[1].click();
  assert.deepEqual([...c.shortcutPreferences().favorites],['month','tasks','shift']);
});
test('news stays in the header, the personal shortcut keeps its retry action, recurring items travel with first entry',()=>{
  const header=html.slice(html.indexOf('<header class="topbar"'),html.indexOf('</header>'));
  const actions=html.slice(html.indexOf('class="home-pair629"'),html.indexOf('id="homeExtras"'));
  const extras=html.slice(html.indexOf('id="homeExtras"'),html.indexOf('id="views645"'));
  assert.match(header,/versionText[\s\S]*openNews[\s\S]*settingsButton/);
  assert.match(actions,/id="summaryChecklist"[\s\S]*id="retryItems"/);
  assert.doesNotMatch(actions,/aiHome626|aiDate635/);
  assert.doesNotMatch(extras,/summaryChecklist/);
  assert.match(extras,/homeMonthCard[\s\S]*weeklyPrompt/);
  assert.match(app,/first&&extras&&state.activeTab==='home'/);
});
test('shared outbox alone does not need the legacy banner, active offline draft stays accessible',()=>{
  const nodes={},el=id=>nodes[id]??=node(),state={offlineQueued:false,saving:false,offlineFlushBusy:false};
  const c=load(['renderOfflineBanner'],{state,el,text(){},hide(){},navigator:{onLine:false},firstQueuedPost:()=>({kind:'post'}),renderHomeRecord(){}});
  c.renderOfflineBanner();assert.ok(el('offlineBanner').classList.hidden);
  state.offlineQueued=true;c.renderOfflineBanner();
  assert.equal(el('offlineBanner').classList.hidden,false);
  assert.ok(el('offlineRetry').disabled);assert.equal(!!el('offlineOpen').disabled,false);
  c.navigator.onLine=true;c.renderOfflineBanner();assert.equal(el('offlineRetry').disabled,false);
});
test('two tabs select pages while write and more open dialogs and guide remains accessible',()=>{
  const nav=html.match(/<nav class="tabbar"[\s\S]*?<\/nav>/)[0];
  assert.equal(nav.match(/role="tab"/g).length,2);
  assert.equal(nav.match(/aria-haspopup="dialog"/g).length,2);
  assert.deepEqual(Array.from(nav.matchAll(/data-tab="(\w+)"/g),m=>m[1]),['home','records','write','more']);
  for(const key of ['Home','More']){
    assert.ok(html.includes('id="guide'+key+'645" aria-haspopup="dialog" aria-controls="guidebook"'));
    assert.ok(html.includes('id="questions'+key+'645"'));
  }
  assert.ok(html.includes('id="guidebook" class="overlay hidden" role="dialog"'));
  for(const id of ['moreSheet','write645']){
    assert.ok(nav.includes('aria-controls="'+id+'"'));
    assert.ok(html.includes('id="'+id+'" class="overlay hidden" role="dialog"'));
  }
});
test('previous release notes are linked and the archived versions have no duplicates',()=>{
  const archive=read('updates-6.9.1.html');
  const versions=Array.from(archive.matchAll(/<h2>v([\d.]+)<time/g),m=>m[1]);
  assert.equal(versions[0],'6.36.0');
  assert.ok(versions.includes('6.22.0')&&versions.includes('6.19.0'));
  assert.ok(versions.includes('6.11.0')&&versions.includes('6.9.1'));
  assert.equal(new Set(versions).size,versions.length);
  assert.match(app,/updates-6\.9\.1\.html/);
  assert.match(app,/v6\.36\.0까지/);
});
