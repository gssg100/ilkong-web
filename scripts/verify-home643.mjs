import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const read=name=>readFileSync(new URL('../src/'+name,import.meta.url),'utf8');
const html=read('index.template.html'), home=read('modules/home.js'), css=read('styles.css');
const at=id=>html.indexOf('id="'+id+'"');
test('birth tools, unsent records, new posts and growth remain directly reachable',()=>{
  const order=['versionText','openNews','settingsButton','heroSection','resumeLabor','heroToggle','pregActions','openNursery','careLastRows','homeShift','quickWrite','quickPhoto','quickLine','sharedQueue','homeHandover','partnerNew','aiHome626','summaryChecklist','homeExtras','feed'];
  order.forEach((id,i)=>assert.ok(at(id)>=0&&(!i||at(id)>at(order[i-1])),id));
  assert.match(html,/id="openNews"[^>]*aria-haspopup="dialog"/);
  assert.match(css,/#toTop:not\(\.show\)\{visibility:hidden/);
  assert.match(css,/homeUpdates\.compact637\) #pregActions/);
  assert.match(css,/homeUpdates\.compact637\) #babyActions/);
});
test('agenda moves next to growth without detaching the focused date or inserting into header',()=>{
  const nodes={},inserted=[],today=()=> '2027-01-01';
  const create=()=>({dataset:{},classList:{toggle(){}},children:[],setAttribute(){},
    appendChild(el){this.children.push(el);},addEventListener(){},querySelector(){return null;}});
  const el=id=>nodes[id]??=create();
  const bar={},wrap={},updates=el('homeUpdates'),summary=el('homeSummary');
  el('summaryChecklist').parentElement=bar;
  let focused=false;
  summary.contains=()=>focused;
  summary.parentElement=wrap;
  updates.insertBefore=(row,before)=>{assert.equal(before,bar);row.parentElement=updates;inserted.push('dated');};
  updates.after=row=>{row.parentElement=wrap;inserted.push('empty');};
  const data={tasks:[]};
  const ctx=vm.createContext({el,state:{session:{token:'test'}},today,renderHomeMonth(){},text(){},document:{createElement:create},
    preparationState:{owner:'test',plan:{data},planAt:1},calendarDay:s=>Date.parse(s)/86400000,formatKoreanDate:s=>s});
  vm.runInContext(home,ctx);
  ctx.renderHomeMonth=()=>{};
  ctx.renderHomeAgenda(null);
  data.tasks.push({id:'x',title:'one',dueDate:today()});
  focused=true;
  ctx.renderHomeAgenda(null);
  assert.deepEqual(inserted,[]);
  focused=false;
  ctx.renderHomeAgenda(null);
  assert.equal(el('homeAgenda').children[0].className,'home-agenda-group today643');
  data.tasks.length=0;
  ctx.renderHomeAgenda(null);
  assert.deepEqual(inserted,['dated','empty']);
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
