import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';

const read=name=>readFileSync(new URL('../src/'+name,import.meta.url),'utf8');
const app=read('app.js');
const startup=['enterAppImmediately','resumeRecordOnLogin','applyHome'].map(name=>
  app.match(new RegExp('^      function '+name+'\\([^]*?^      }','m'))[0]
).join('\n');
const source=read('modules/whatsnew.js')+'\n'+startup;
const notes=['새싹콩의 선물','꽃콩과 함께 <가상>'];
function setup(version='6.33.0',supported=true){
  const top={},root={classList:{contains:()=>false}},items=[],dialogs=[];
  const state={activeTab:'home',session:{user:'A',token:'A'}};
  const page={hidden:false,querySelector:()=>null,
    body:{appendChild(d){dialogs.push(d);}},
    createElement(tag){
      if(tag==='li')return {};
      assert.equal(tag,'dialog');
      const parts={button:{},strong:{},ul:{rows:[],appendChild(li){this.rows.push(li);}}};
      return {parts,open:false,attrs:{},querySelector(s){return parts[s];},
        setAttribute(k,v){this.attrs[k]=v;},
        showModal:supported?function(){this.open=true;items.push(this);}:undefined,
        set innerHTML(t){this.markup=t;parts.ul.rows=[];},
        get innerHTML(){return this.markup;},
        close(){this.open=false;items.splice(items.indexOf(this),1);if(this.onclose)this.onclose();}
      };
    }
  };
  const nodes={versionText:top,appPage:root,settings:{classList:{contains:()=>true}}};
  const ctx=vm.createContext({
    state,document:page,el:id=>nodes[id]??={},
    VERSION:version,RELEASE_INFO:{notes,date:'2026-12-27'},releaseDateLabel:d=>d.replaceAll('-','.'),
    currentUserId:()=>state.session?.user||'',text:(n,t)=>{n.textContent=t;},
    overlayOpen:()=>!!state.whatsNew633?.open,
    storageGet:()=>assert.fail('unexpected storage read'),storageSet:()=>assert.fail('unexpected storage write'),
    restorePendingSave:async()=>false,resumeWriting(){},renderOutbox(){},scheduleCareFlush(){},
    hide(){},show(){},renderSessionInfo(){},activateTab(){},renderHomeSummary(){},renderHomeRecord(){},startAutoRefresh(){},
    adoptRenewedSession(){},homeForToday:v=>v,fingerprintHome:v=>v.revision,today:()=>'2026-12-27',PAGE_SIZE:20,
    refreshNews(){},renderDateFreshness(){},syncHeroToggle652(){},renderWeekGuide(){},renderMilestone(){},renderWeeklyPrompt(){},
    renderDailyTip(){},renderPregProgress(){},renderTripBanner(){},renderTripSegment(){},refreshHomeSummaryChecklist(){},
    persistHomeSnapshot(){},setTimeout(){},pushWidgetState(){},renderPosts(){},renderLoadMore(){},syncRecords(){},followReactionLink(){}
  });
  vm.runInContext(source,ctx);
  ctx.bindWhatsNew633();
  async function entry(user='A',homeFirst=false){
    state.session={user,token:user};
    ctx.enterAppImmediately({name:user});
    ctx.applyHome({revision:'snapshot'},{fromSnapshot:true});
    ctx.resumeRecordOnLogin(user);
    if(!homeFirst)await Promise.resolve();
    ctx.applyHome({revision:'live'});
    await Promise.resolve();
    ctx.applyHome({revision:'refresh'});
  }
  return {state,ctx,page,top,root,items,entry,dialogs};
}

test('login, draft recovery, live home and refresh never open the release dialog in either order',async()=>{
  for(const homeFirst of [true,false]){
    const o=setup();
    assert.equal(o.items.length,0);
    await o.entry('A',homeFirst);
    assert.equal(o.items.length,0);
    assert.equal(o.dialogs[0].open,false);
  }
});

test('the title and version share one manual dialog button with no unread release badge',()=>{
  const template=read('index.template.html');
  assert.match(template,/<button id="versionText"[^>]+aria-haspopup="dialog"[^>]*>v[^<]+<strong>[^<]+<\/strong><\/button>/);
  assert.doesNotMatch(template,/newRelease635|새 안내/);
  assert.doesNotMatch(app,/offerWhatsNew633|refreshNewsBadge635/);
});

test('manual requests respect closed sessions, hidden pages and foreground dialogs',()=>{
  for(const block of [
    o=>o.ctx.overlayOpen=()=>true,
    o=>o.page.querySelector=()=>({open:true}),
    o=>o.root.classList.contains=()=>true,
    o=>o.page.hidden=true,
    o=>o.state.logoutBusy=true,
    o=>o.state.expiring=true,
    o=>o.state.session=null
  ]){
    const o=setup();
    block(o);o.top.onclick();
    assert.equal(o.items.length,0,String(block));
  }
});

test('dynamic notes are plain text, other taps do not dismiss, explicit close allows a manual revisit',()=>{
  const {items,top}=setup();
  top.onclick();top.onclick();
  assert.equal(items.length,1);
  const d=items[0];
  assert.equal(d.attrs['aria-labelledby'],'changesTitle633');
  assert.equal(d.attrs['aria-describedby'],'changesList633');
  assert.match(d.parts.strong.textContent,/v6\.33\.0.*2026\.12\.27/);
  assert.deepEqual(d.parts.ul.rows.map(row=>row.textContent),notes);
  assert.ok(!d.innerHTML.includes('<가상>'));
  d.onclick({target:d.parts.ul});assert.equal(d.open,true);
  d.onclick({target:d.parts.button});
  assert.equal(items.length,0);
  top.onclick();assert.equal(items.length,1);
  items[0].onclick({target:items[0]});assert.equal(items.length,0);
});

test('fresh installs, account switches and upgrades stay quiet even without local storage',async()=>{
  for(const version of ['6.33.0','6.34.0']){
    const o=setup(version);
    for(const user of ['A','B','A']){
      await o.entry(user);
      assert.equal(o.items.length,0);
      o.top.onclick();
      assert.ok(o.items[0].parts.strong.textContent.includes(version));
      o.items[0].close();
      o.ctx.resetWhatsNew633();
    }
  }
});

test('logout clears a visible dialog, the next account can still open it manually',async()=>{
  const o=setup();
  o.top.onclick();
  o.ctx.resetWhatsNew633();
  assert.equal(o.items.length,0);
  assert.equal(o.state.whatsNew633,null);
  await o.entry('B');
  assert.equal(o.items.length,0);
  o.top.onclick();
  assert.equal(o.items.length,1);
});

test('unsupported or broken modals never block the home and a failed open can be retried',async()=>{
  const unsupported=setup('6.33.0',false);
  await unsupported.entry();
  assert.equal(unsupported.top.onclick,undefined);
  assert.equal(unsupported.dialogs.length,0);
  const broken=setup(),dialog=broken.dialogs[0],show=dialog.showModal;
  dialog.showModal=()=>{throw Error('not ready');};
  broken.top.onclick();
  assert.equal(broken.items.length,0);
  assert.equal(broken.state.whatsNew633,null);
  dialog.showModal=show;
  broken.top.onclick();
  assert.equal(broken.items.length,1);
});

test('the PWA observes a single stable dialog for native Back and later reopens',()=>{
  const {dialogs,top,items}=setup();
  assert.equal(dialogs.length,1);
  top.onclick();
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
