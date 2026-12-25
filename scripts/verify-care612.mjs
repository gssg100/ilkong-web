import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import vm from 'node:vm';

const read=name=>readFileSync(new URL('../src/'+name+'.js',import.meta.url),'utf8');
const app=read('app');
const scope=['renderCheckupSettings','editCheckupDate','applyCheckupSuggestion','setCheckupAction'].map(name=>
  app.match(new RegExp('^      function '+name+'\\([^]*?^      }','m'))[0]);
function element(tag){
  return {tag,value:'',textContent:'',dataset:{},children:[],classList:{toggle(){}},setAttribute(){},
    append(...nodes){this.children.push(...nodes);},appendChild(node){this.append(node);},
    replaceChildren(){this.children=[];this.value='';},add(option){if(!this.value)this.value=option.value;}};
}
function fixture(){
  const nodes={},store=new Map(),el=id=>nodes[id]||=(element(id)),prompts=[];
  const pregnancy={checkupDate:'2027-01-02',checkupDday:8};
  const state={session:{token:'mock',user:{id:'A'}},home:{app:{pregnancy}},nursery:{owner:'mock',drafts:{}}};
  const c=vm.createContext({state,el,document:{createElement:element,querySelectorAll:()=>[]},
    noteState:{date:'2026-12-25',scheduleBase:pregnancy.checkupDate},currentUserId:()=>state.session.user.id,
    today:()=>'2026-12-25',calendarDay:d=>Date.parse(d)/86400000,uuid:()=>'test',
    show(){},hide(){},toast(){},invalidateHomeResponses(){},renderHomeSummary(){},errorMessage:()=>'',unwrap:v=>v,
    callApi:async()=>({}),refreshHome:async()=>{},navigator:{onLine:false},renderOfflineBanner(){},clearTimeout,
    text:(n,s)=>n.textContent=s,Option:function(label,value){this.value=value;},
    reactionButton:(cls,label,click)=>({...element('button'),textContent:label,click}),confirm:msg=>{prompts.push(msg);return true;},
    storageGet:k=>store.get(k),storageSet:(k,v)=>{store.set(k,v);return true;},removeDeviceDraft:k=>store.delete(k)
  });
  for(const src of [...scope,...['duo','nursery','outbox'].map(f=>read('modules/'+f))])vm.runInContext(src,c);
  c.renderFamilyActions=()=>{};
  c.careNow=()=>'23:59';
  return {c,state,el,pregnancy,prompts};
}

test('appointment saved in notes updates an untouched settings field, including deletion',async()=>{
  const {c,el}=fixture(),input=el('checkupDateInput');
  c.renderCheckupSettings();
  assert.equal(input.value,'2027-01-02');
  assert.equal(await c.setCheckupAction('2027-01-03'),true);
  assert.equal(input.value,'2027-01-03');
  assert.equal(await c.setCheckupAction('',true),true);
  assert.equal(input.value,'');
});
test('changed date survives a background update, failed clear and note save but never crosses accounts',async()=>{
  const {c,el,pregnancy,state}=fixture(),input=el('checkupDateInput');
  c.renderCheckupSettings();
  input.value='2027-01-10';c.editCheckupDate();
  pregnancy.checkupDate='2027-01-03';c.renderCheckupSettings();
  assert.match(el('checkupStatus').textContent,/2027-01-03.*편집 중 2027-01-10/);
  assert.equal(await c.setCheckupAction('2027-01-09'),true);
  assert.equal(input.value,'2027-01-10');
  c.callApi=async()=>{throw Error('offline');};
  assert.equal(await c.setCheckupAction('',true),false);
  assert.equal(input.value,'2027-01-10');
  state.session.user.id='B';c.renderCheckupSettings();
  assert.equal(input.value,'2027-01-09');
  state.checkupSuggestion='2027-01-11';c.applyCheckupSuggestion();
  pregnancy.checkupDate='';c.renderCheckupSettings();
  assert.equal(input.value,'2027-01-11');
  assert.match(el('checkupStatus').textContent,/저장된 날짜 없음/);
});
test('a delayed save cannot replace another user’s date',async()=>{
  const {c,el,pregnancy,state}=fixture();
  const pending=c.setCheckupAction('2027-01-12',true);
  state.session={token:'other',user:{id:'B'}};
  pregnancy.checkupDate='2027-01-07';c.renderCheckupSettings();
  assert.equal(await pending,false);
  assert.equal(el('checkupDateInput').value,'2027-01-07');
});
test('automatic question destination follows a date change while a chosen destination stays put',()=>{
  const {c,el}=fixture();
  el('noteQuestions').value='[다음에] A';
  function render(){
    c.renderNoteActions(false);
    return el('noteActions').children[0].children.at(-1).children;
  }
  assert.equal(render()[0].value,'2027-01-02');
  c.renderNoteActions(true);c.noteState.scheduleBase='2027-01-03';
  const [input,button]=render();
  assert.equal(input.value,'2027-01-03');
  assert.match(button.textContent,/2027-01-03.*1개 복사/);
  input.value='2027-01-10';input.oninput();
  assert.match(button.textContent,/2027-01-10/);
  c.renderNoteActions(true);c.noteState.scheduleBase='2027-01-06';
  assert.equal(render()[0].value,'2027-01-10');
  c.noteState.date='2026-12-26';
  assert.equal(render()[0].value,'2027-01-06');
  c.noteState.scheduleBase='';
  assert.equal(render()[0].value,'');
});
test('feeding swaps mL and g drafts independently including reopen, and only sends the active amount',()=>{
  const {c,el,state}=fixture(),care=state.nursery,choice=el('careChoice'),amount=el('careValue');
  c.fillCare(care,{type:'수유',choice:'분유',time:'08:10',amount:'120'});
  choice.value='모유';assert(c.rememberCare());assert.equal(amount.value,'120');
  choice.value='이유식';assert(c.rememberCare());assert.equal(amount.value,'');
  assert.match(el('carePreview').textContent,/08:10.*이유식.*양 미입력/);
  assert.doesNotMatch(c.carePayload(c.careSnapshot()).body,/120/);
  amount.value='45';assert(c.rememberCare());
  assert.match(el('carePreview').textContent,/이유식.*45 g/);
  assert.match(c.carePayload(c.careSnapshot()).body,/이유식.*45g/);
  c.fillCare(care,c.readNursery());
  choice.value='혼합';assert(c.rememberCare());
  assert.equal(amount.value,'120');assert.match(el('carePreview').textContent,/120 mL/);
  choice.value='이유식';assert(c.rememberCare());assert.equal(amount.value,'45');
  assert(c.clearCareType(care));choice.value='이유식';assert(c.rememberCare());assert.equal(amount.value,'');
});
test('offline queue disambiguates equal clocks, hides notes and sends only uncancelled items once',async()=>{
  const {c,el,prompts}=fixture();
  ['08:10','09:20','09:20'].forEach((time,i)=>{
    const d={type:'수유',date:c.today(),time,choice:'분유',amount:'120',length:'',memo:'private'};
    const payload={...c.carePayload(d),requestId:'q'+i};
    assert(c.queueCare(payload,d));
  });
  c.renderCareQueue();
  const rows=el('queueList').children;
  const labels=rows.slice(0,3).map(r=>r.children[0].textContent);
  assert.match(labels[0],/2026-12-25 08:10.*분유/);
  assert.match(labels[1],/09:20.*1번째/);assert.match(labels[2],/09:20.*2번째/);
  assert.doesNotMatch(labels.join(''),/private/);
  rows[1].children.at(-1).click();
  assert.match(prompts[0],/09:20.*1번째/);assert.doesNotMatch(prompts[0],/private/);
  assert.equal(c.readCareQueue().map(r=>r.id).join(','),'q0,q2');
  const completed=[];
  c.loadHome=async()=>{};
  c.callApi=async(name,args)=>{
    if(name==='apiStartPostV221')return {postId:args[1].requestId};
    assert.equal(name,'apiFinishPostV221');completed.push(args[1]);return {};
  };
  c.state.nursery=null;c.navigator.onLine=true;
  await Promise.all([c.flushCareQueue(),c.flushCareQueue()]);
  assert.deepEqual(completed,['q0','q2']);assert.equal(c.readCareQueue().length,0);
});
