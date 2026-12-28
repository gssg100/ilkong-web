import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';

const source=readFileSync(new URL('../src/modules/whatsnew.js',import.meta.url),'utf8');
const notes=['새싹콩의 선물','꽃콩과 함께 <가상>'];
function setup(store=new Map(),version='6.33.0'){
  const top={},badge={hidden:true},root={classList:{contains:()=>false}},items=[],writes=[],dialogs=[];
  const state={activeTab:'home',session:{user:'A'}};
  const page={hidden:false,querySelector:()=>null,
    body:{appendChild(d){dialogs.push(d);}},
    createElement(tag){
      if(tag==='li')return {};
      assert.equal(tag,'dialog');
      const parts={button:{},strong:{},ul:{rows:[],appendChild(li){this.rows.push(li);}}};
      return {parts,open:false,attrs:{},querySelector(s){return parts[s];},
        setAttribute(k,v){this.attrs[k]=v;},
        showModal(){this.open=true;items.push(this);},
        set innerHTML(t){this.markup=t;parts.ul.rows=[];},
        get innerHTML(){return this.markup;},
        close(){this.open=false;items.splice(items.indexOf(this),1);if(this.onclose)this.onclose();}
      };
    }
  };
  const ctx=vm.createContext({
    state,document:page,location:{hash:''},el:id=>({versionText:top,newRelease635:badge,appPage:root})[id],
    VERSION:version,RELEASE_INFO:{notes,date:'2026-12-27'},releaseDateLabel:d=>d.replaceAll('-','.'),
    currentUserId:()=>state.session?.user||'',text:(n,t)=>{n.textContent=t;},
    unsafeToApplyHomeResponse:()=>false,hasComposerContent:()=>false,overlayOpen:()=>!!state.whatsNew633?.open,
    storageGet:k=>store.get(k),storageSet:(k,v)=>{writes.push([k,v]);store.set(k,v);}
  });
  vm.runInContext(source,ctx);
  ctx.bindWhatsNew633();
  function entry(user='A'){
    state.session={user};state.home={};ctx.offerWhatsNew633(user);
  }
  return {state,ctx,page,top,badge,root,items,writes,entry,store,dialogs};
}

test('no dialog before authenticated live home and draft recovery, regardless of arrival order',()=>{
  for(const first of ['restore','home']){
    const {ctx,state,items,writes}=setup();
    if(first==='home'){state.home={};ctx.offerWhatsNew633();}
    else ctx.offerWhatsNew633('A');
    assert.equal(items.length,0);
    state.home={};state.homeFromSnapshot=true;
    ctx.offerWhatsNew633('A');
    assert.equal(items.length,0);
    state.homeFromSnapshot=false;ctx.offerWhatsNew633();
    ctx.offerWhatsNew633();ctx.offerWhatsNew633('A');
    assert.equal(items.length,1);
    assert.equal(items[0].open,true);
    assert.equal(writes.length,0);
  }
});

test('an initial deep link, recovery, ongoing edits and foreground sheets take precedence',()=>{
  for(const block of [
    o=>o.ctx.location.hash='#conversation=mock',
    o=>o.state.pendingConversation='pending',
    o=>o.state.resumeWriting={screen:'composer'},
    o=>o.state.pendingRestored=true,
    o=>o.ctx.hasComposerContent=()=>true,
    o=>o.ctx.unsafeToApplyHomeResponse=()=>true,
    o=>o.page.activeElement={tagName:'SELECT'},
    o=>o.state.saving=true,
    o=>o.state.activeTab='records',
    o=>o.ctx.overlayOpen=()=>true,
    o=>o.page.querySelector=()=>({open:true}),
    o=>o.root.classList.contains=()=>true,
    o=>o.page.hidden=true,
    o=>o.state.logoutBusy=true,
    o=>o.state.expiring=true,
    o=>o.state.session=null
  ]){
    const o=setup();
    o.state.home={};block(o);o.ctx.offerWhatsNew633('A');
    assert.equal(o.items.length,0,String(block));
    assert.equal(o.writes.length,0);
  }
});

test('dynamic notes are plain text, other taps do not dismiss, explicit close remembers only the current version',()=>{
  const {items,entry,top,writes}=setup();
  entry();
  const d=items[0];
  assert.equal(d.attrs['aria-labelledby'],'changesTitle633');
  assert.equal(d.attrs['aria-describedby'],'changesList633');
  assert.match(d.parts.strong.textContent,/v6\.33\.0.*2026\.12\.27/);
  assert.deepEqual(d.parts.ul.rows.map(row=>row.textContent),notes);
  assert.ok(!d.innerHTML.includes('<가상>'));
  d.onclick({target:d.parts.ul});assert.equal(d.open,true);
  d.onclick({target:d.parts.button});
  assert.equal(items.length,0);
  assert.deepEqual(writes,[['ilkong_news633_A','6.33.0']]);
  entry();assert.equal(items.length,0);
  top.onclick();assert.equal(items.length,1);
  items[0].onclick({target:items[0]});assert.equal(items.length,0);
});

test('browser close and Escape persist per device, per account and per version',()=>{
  const a=setup();a.entry();a.items[0].close();
  const b=setup(a.store);b.entry();assert.equal(b.items.length,0);
  b.entry('B');assert.equal(b.items.length,1);
  b.items[0].close();assert.equal(a.store.size,2);
  const next=setup(a.store,'6.34.0');next.entry();
  assert.equal(next.items.length,1);
  const device=setup();device.entry();assert.equal(device.items.length,1);
});

test('logout or account change never records a dismissal or flashes a previous pending dialog',()=>{
  const {ctx,state,items,writes,entry}=setup();
  ctx.offerWhatsNew633('A');ctx.resetWhatsNew633();state.home={};
  state.session={user:'B'};ctx.offerWhatsNew633();assert.equal(items.length,0);
  entry();ctx.resetWhatsNew633();
  assert.equal(items.length,0);
  entry();state.session={user:'B'};items[0].close();
  assert.equal(writes.length,0);
  state.session=null;ctx.showWhatsNew633(false);
  assert.equal(items.length,0);
});

test('storage failure suppresses repeats in the same tab, unsupported modal never blocks the home',()=>{
  const o=setup();
  o.ctx.storageSet=()=>false;
  o.entry();o.items[0].close();o.entry();assert.equal(o.items.length,0);
  o.top.onclick();assert.equal(o.items.length,1);
  const unsupported=setup();
  unsupported.dialogs[0].showModal=null;
  unsupported.entry();
  assert.equal(unsupported.items.length,0);
  const broken=setup();
  broken.dialogs[0].showModal=()=>{throw Error('not ready');};
  broken.entry();
  assert.equal(broken.items.length,0);
  assert.equal(broken.writes.length,0);
});

test('the PWA observes a single stable dialog for native Back and later reopens',()=>{
  const {dialogs,entry,top,items}=setup();
  assert.equal(dialogs.length,1);
  entry();
  const d=dialogs[0],old=d.onclose;
  assert.equal(items[0],d);
  d.close();
  assert.equal(d.id,'');
  top.onclick();
  assert.equal(items[0],d);
  old();
  assert.equal(d.open,true);
  assert.equal(dialogs.length,1);
  assert.equal(d.parts.ul.rows.length,notes.length);
});

test('the private badge survives a skipped popup and clears only for the current account and release',()=>{
  const o=setup();
  o.ctx.location.hash='#conversation=example';
  o.ctx.refreshNewsBadge635();o.entry();
  assert.equal(o.badge.hidden,false);
  assert.equal(o.items.length,0);
  assert.equal(o.writes.length,0);
  o.top.onclick();o.items[0].close();
  o.ctx.refreshNewsBadge635();
  assert.equal(o.badge.hidden,true);
  o.ctx.resetWhatsNew633();
  o.state.session.user='B';o.ctx.refreshNewsBadge635();
  assert.equal(o.badge.hidden,false);
  o.ctx.resetWhatsNew633();assert.equal(o.badge.hidden,true);
  const upgrade=setup(o.store,'6.35.0');
  upgrade.ctx.refreshNewsBadge635();assert.equal(upgrade.badge.hidden,false);
});
