import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const read=name=>readFileSync(new URL('../src/'+name,import.meta.url),'utf8');
const html=read('index.template.html'), home=read('modules/home.js'), css=read('styles.css');
const at=id=>html.indexOf('id="'+id+'"');
test('birth tools, unsent records, new posts and the personal shortcut remain directly reachable',()=>{
  const order=['pregnancyText','openNews','settingsButton','heroSection','resumeLabor','pregActions','summaryChecklist','careLastRows','heroToggle','openNursery','homeShift','guideHome645','quickWrite','quickPhoto','quickLine','sharedQueue','homeHandover','partnerNew','feed'];
  order.forEach((id,i)=>assert.ok(at(id)>=0&&(!i||at(id)>at(order[i-1])),id));
  assert.match(html,/id="openNews"[^>]*aria-haspopup="dialog"/);
  assert.match(css,/#toTop:not\(\.show\)\{visibility:hidden/);
});
test('the home page has no schedule panel and retains shortcuts and manual planning',()=>{
  const app=read('app.js');
  const main=html.slice(at('heroSection'),at('views645'));
  assert.doesNotMatch(main,/homeSummary|homeAgenda|upcomingCheckup|summaryCheckup|homeAllTasks|addAgenda629|일정 추가|일정 다시 확인/);
  assert.doesNotMatch(home+app,/refreshHomeAgenda|renderHomeAgenda|homeAgendaEntries|loadPreparationPlan\(/);
  for(const id of ['summaryChecklist','homeNotes','guideHome645'])assert.ok(main.includes('id="'+id+'"'),id);
  const more=html.slice(at('moreSheet'),at('guidebook'));
  for(const id of ['homeMonthCard','weeklyPrompt','questionsMore645'])assert.ok(more.includes('id="'+id+'"')&&!main.includes('id="'+id+'"'),id);
  assert.match(html,/id="openChecklist"[\s\S]*data-prep-tab="tasks"[\s\S]*id="prepAddTask"/);
  assert.match(app,/el\('openChecklist'\)\.addEventListener\('click',openChecklist\)/);
  assert.match(app,/el\('summaryChecklist'\)\.addEventListener\('click',openHomeShortcut\)/);
});
test('nothing is inserted between posts on any tab',()=>{
  const state={activeTab:'home'},added=[];
  const feed={querySelectorAll:()=>[],appendChild:n=>added.push(n),set innerHTML(value){added.length=0;}};
  const ctx=vm.createContext({state,el:id=>id==='feed'?feed:{},hide(){},text(){},renderLibraryFilterSummary(){},
    document:{createElement:()=>({})},feedInputIsActive:()=>false,captureLoadedImageSources(){},filteredPosts:posts=>posts,feedGroupLabel:d=>d,
    appendHomeGroup:(box,rows,i)=>{box.appendChild(rows[i]);return i;},emptyStateHtml:()=>'',renderPagedFeed(){}});
  vm.runInContext(read('app.js').match(/^      function renderPosts\([^]*?^      }/m)[0],ctx);
  const rows=['오늘','어제','이번 주','2026년 12월','2026년 12월'].map(recordDate=>({recordDate}));
  ctx.renderPosts(rows);
  assert.deepEqual(added.map(n=>n.textContent||n.recordDate),['오늘','어제','이번 주','2026년 12월','2026년 12월','2026년 12월'],'only a month boundary is labelled');
  assert.equal(added[3].className,'feed-daygroup');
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
    assert.equal(el('quickLine').classList.hidden,true,'the separate line entry appears only to resume a draft');
  }
});
