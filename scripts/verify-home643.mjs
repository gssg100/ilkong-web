import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const read=name=>readFileSync(new URL('../src/'+name,import.meta.url),'utf8');
const html=read('index.template.html'), home=read('modules/home.js'), css=read('styles.css');
const at=id=>html.indexOf('id="'+id+'"');
test('birth tools, unsent records, new posts and the personal shortcut remain directly reachable',()=>{
  const order=['versionText','openNews','settingsButton','heroSection','resumeLabor','heroToggle','pregActions','openNursery','careLastRows','homeShift','quickWrite','quickPhoto','quickLine','sharedQueue','homeHandover','partnerNew','summaryChecklist','homeExtras','feed'];
  order.forEach((id,i)=>assert.ok(at(id)>=0&&(!i||at(id)>at(order[i-1])),id));
  assert.match(html,/id="openNews"[^>]*aria-haspopup="dialog"/);
  assert.match(css,/#toTop:not\(\.show\)\{visibility:hidden/);
  assert.match(css,/homeUpdates\.compact637\) #pregActions/);
  assert.match(css,/homeUpdates\.compact637\) #babyActions/);
});
test('the home page has no schedule panel and retains shortcuts and manual planning',()=>{
  const app=read('app.js');
  const main=html.slice(at('heroSection'),at('views645'));
  assert.doesNotMatch(main,/homeSummary|homeAgenda|upcomingCheckup|summaryCheckup|homeAllTasks|addAgenda629|일정 추가|일정 다시 확인/);
  assert.doesNotMatch(home+app,/refreshHomeAgenda|renderHomeAgenda|homeAgendaEntries|loadPreparationPlan\(/);
  for(const id of ['summaryChecklist','homeNotes','homeMonthCard','questionsHome645','guideHome645'])assert.ok(main.includes('id="'+id+'"'),id);
  assert.match(html,/id="openChecklist"[\s\S]*data-prep-tab="tasks"[\s\S]*id="prepAddTask"/);
  assert.match(app,/el\('openChecklist'\)\.addEventListener\('click',openChecklist\)/);
  assert.match(app,/el\('summaryChecklist'\)\.addEventListener\('click',openHomeShortcut\)/);
  assert.match(read('modules/settings.js'),/el\('homeUpdates'\)\.appendChild\(extras\)/);
});
test('the original month, questions and guide controls survive an empty feed and tab changes',()=>{
  const state={activeTab:'home'}, extras={}, updates={appendChild:n=>n.parentNode=updates};
  const feed={querySelectorAll:()=>[],appendChild:n=>n.parentNode=feed,
    set innerHTML(value){assert.notEqual(extras.parentNode,feed,'move controls before replacing the feed');}};
  const nodes={homeUpdates:updates,homeExtras:extras,feed};
  const ctx=vm.createContext({state,el:id=>nodes[id],hide(){},text(){},renderLibraryFilterSummary(){},
    feedInputIsActive:()=>false,captureLoadedImageSources(){},filteredPosts:posts=>posts,feedGroupLabel:()=>null,
    appendHomeGroup:(_,rows,i)=>i,emptyStateHtml:()=>'',renderPagedFeed(){feed.innerHTML='';}});
  vm.runInContext(read('app.js').match(/^      function renderPosts\([^]*?^      }/m)[0],ctx);
  updates.appendChild(extras);
  for(const [tab,rows,container] of [['home',[{}],feed],['home',[],updates],['home',[{}],feed],
    ['records',[],updates],['home',[{}],feed],['question',[],updates]]){
    state.activeTab=tab;
    ctx.renderPosts(rows);
    assert.equal(extras.parentNode,container);
  }
});
test('photo action keeps its icon while adapting to writing, editing, and waiting states',()=>{
  const nodes={},el=id=>nodes[id]??={dataset:{},classList:{toggle(k,v){this[k]=v;},contains(k){return !!this[k];}},setAttribute(k,v){this[k]=v;},getAttribute(k){return this[k];}};
  const state={session:{},homeFromSnapshot:true};
  const ctx=vm.createContext({el,state,text:(n,t)=>n.textContent=t,today:()=> '2027-01-01'});
  vm.runInContext(home,ctx);
  const photo=el('quickPhoto'),icon={};photo.firstChild=icon;photo.lastChild={nodeValue:''};
  ctx.hasCheckinDraft=()=>false;
  for(const [draft,edit,queued,label] of [[false,false,false,'사진'],[true,false,false,'초안에 추가'],[true,true,false,'글 확인'],[false,false,true,'사진']]){
    ctx.hasComposerContent=()=>draft;
    state.composerMode=edit?'edit':'new';state.offlineQueued=queued;
    ctx.renderHomeRecord();
    assert.equal(photo.firstChild,icon);
    assert.equal(photo.lastChild.nodeValue.trim(),label);
    assert.equal(photo.classList.hidden,queued);
    assert.equal(el('writePhoto645').classList.hidden,queued);
    assert.equal(el('writePhoto645').textContent,edit?'작성 중인 글 확인':draft?'작성 중인 초안에 사진 추가':'사진 남기기');
  }
});
