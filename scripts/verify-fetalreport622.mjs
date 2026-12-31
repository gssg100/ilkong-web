import assert from 'node:assert/strict';
import {test} from 'node:test';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const lines=readFileSync(new URL('../src/modules/duo.js',import.meta.url),'utf8').match(/function questionLines\(raw\)\{[\s\S]+?\n      \}/)[0];
const src=lines+'\n'+['growthreport','fetalform','fetalreport'].map(n=>readFileSync(new URL('../src/modules/'+n+'.js',import.meta.url),'utf8')).join('\n');
const flush=()=>new Promise(resolve=>setImmediate(resolve));
function node(tag,textContent='',className=''){
  return {tag,textContent,className,children:[],value:'',dataset:{},events:0,
    classList:{contains(){return false;}},setAttribute(k,v){this[k]=v;},
    set innerHTML(v){assert.equal(v,'');this.children=[];},
    append(...c){this.children.push(...c);},appendChild(c){this.children.push(c);},
    all(){return [this,...this.children.flatMap(n=>n.all())];},
    content(){return this.all().map(n=>n.textContent).join('\n');},
    dispatchEvent(e){assert.equal(e.type,'input');this.events++;},
    toggle(value=true){this.open=value;this.ontoggle();},
    choose(value=true){this.checked=value;this.onchange();},
    select(value){this.value=value;this.onchange();}
  };
}
function note(id,checkupDate,values){
  return {id,checkupDate,fetal:JSON.stringify(values),version:'v'+id,questions:'private',result:'private visit',babySize:'private free text'};
}
const a=note('a','2026-03-01',{week:'24',day:'1',efw:'655',efwP:'<50',ref:'WHO',fl:'43.09',fhr:'141'});
const b=note('b','2026-03-29',{week:'28',day:'1',efw:'1101',efwP:'46.5',ref:'WHO',fl:'50.98',fhr:'151'});
const answer={explanation:'두 시점의 추정값이야.',questions:['배둘레도 확인할까요?','다음에 무엇을 확인하면 될까요?'],limit:10,remaining:2};
function setup(notes=[a,b]){
  const state={session:{token:'demo'}},noteState={notes,seq:1,owner:'demo',loaded:true},calls=[],toasts=[],root=node('div');
  const base={fetalReport:root,checkupNotes:node('div'),noteQuestions:node('textarea'),noteDate:node('input'),noteHistory:node('details'),noteList:node('div')};
  const get=id=>base[id]||root.all().find(n=>n.id===id);
  get('noteQuestions').value='가상 질문';get('noteDate').value='2026-04-10';
  const ctx=vm.createContext({state,noteState,navigator:{onLine:true},duoNode:node,Event,today:()=>'2026-04-30',
    calendarDay:x=>Date.parse(x)/86400000,toast:x=>toasts.push(x),el:get,noteFormData:()=>({fetal:''}),
    duoButton:(label,onclick,cls)=>Object.assign(node('button',label,cls),{onclick}),
    text:(n,t)=>n.textContent=t,uuid:()=>'synthetic',unwrap:x=>x,
    callApi:(name,args)=>new Promise((resolve,reject)=>calls.push({name,args,resolve,reject}))});
  vm.runInContext(src,ctx);ctx.renderFetalReport(notes);
  const buttons=()=>get('fetalOutput').all().filter(n=>n.tag==='button');
  async function ready(status={enabled:true,limit:10,remaining:10}){
    get('fetalAI').toggle();calls.at(-1).resolve(status);await flush();
  }
  function send(){get('fetalConfirm').choose();get('fetalSend').onclick();return calls.at(-1);}
  async function generate(){await ready();send().resolve(answer);await flush();}
  return {state,noteState,ctx,calls,toasts,root,get,buttons,ready,send,generate};
}
test('offline fetal request keeps selection, never sends on reconnect without a manual retry',async()=>{
  const {ctx,calls,get}=setup();
  ctx.navigator.onLine=false;
  get('fetalAI').toggle();
  assert.equal(calls.length,0);
  assert.equal(get('fetalRetry').hidden,false);
  ctx.navigator.onLine=true;
  get('fetalRetry').onclick();
  calls[0].resolve({enabled:true,limit:10,remaining:10});await flush();
  get('fetalConfirm').choose();
  ctx.navigator.onLine=false;
  get('fetalSend').onclick();
  assert.equal(calls.length,1);
  assert.match(get('fetalStatus').textContent,/전송하지 않았어/);
  assert.ok(get('fetalConfirm').checked);
  ctx.navigator.onLine=true;await flush();
  assert.equal(calls.length,1);
  get('fetalSend').onclick();
  assert.equal(calls[1].name,'apiFetalExplainV626');
});
test('no fetal fields inferred from free text, future dates, missing or deleted context',()=>{
  const {root,ctx,calls}=setup([{...a,fetal:''},{...b,checkupDate:'2026-05-01'},{...a,fetal:'invalid'}]);
  assert(root.hidden);assert.equal(calls.length,0);
  ctx.renderFetalReport([b]);assert.match(root.content(),/첫 기록/);
  ctx.renderFetalReport(null);assert.equal(root.children.length,0);
});
test('latest two dates per metric, signed decimal difference, never infer growth from heart rate',()=>{
  const other=note('c','2026-03-15',{week:'26',day:'1',ac:'201'});
  const {root,get,calls}=setup([b,other,a]);
  assert.match(root.content(),/28일 전보다 \+446 g/);assert(!root.content().includes('private'));
  get('fetalMetric').select('fl');assert.match(root.content(),/\+7\.89 mm/);
  get('fetalMetric').select('ac');assert.match(root.content(),/첫 기록/);assert(!get('fetalAI'));
  get('fetalMetric').select('fhr');assert.match(root.content(),/별도 관찰값/);
  assert(!get('fetalAI'));assert(!root.content().includes('+10'));assert.equal(calls.length,0);
});
test('duplicate dates, inconsistent or missing weeks, short intervals and missing versions withhold AI',()=>{
  for(const [altered,pattern] of [
    [[a,b,{...a,id:'dup'}],/같은 날/],
    [[a,note('b',b.checkupDate,{week:'25',day:'1',efw:'701'})],/주수 차이/],
    [[a,note('b',b.checkupDate,{efw:'701'})],/주수가 빠져/],
    [[a,note('b','2026-03-21',{week:'27',day:'0',efw:'701'})],/3주 미만/],
    [[a,{...b,version:null}],/원본/]
  ]){
    const {root,get,calls}=setup(altered);
    assert.match(root.content(),pattern);assert(!get('fetalAI'));assert.equal(calls.length,0);
  }
  assert(setup([a,note('b','2026-03-22',{week:'27',day:'1',efw:'701'})]).get('fetalAI'));
});
test('only compare percentiles with matching references, retaining original bounds in preview',()=>{
  const {get}=setup();assert.match(get('fetalPreview').content(),/<50백분위/);
  assert(!/private|2026|WHO|141|151|43\.09/.test(get('fetalPreview').content()));
  for(const ref of [undefined,'Hadlock']){
    const c=setup([a,note('b',b.checkupDate,{week:'28',day:'1',efw:'900',efwP:'>45',ref})]);
    assert(!c.get('fetalPreview').content().includes('백분위'));assert.match(c.root.content(),/비교는 제외/);
  }
});
test('saved source navigation does not overwrite the current unsaved note',()=>{
  const {root,get}=setup();let visited=false;
  get('noteList').children=[{dataset:{noteId:'b'},scrollIntoView(){visited=true;},querySelector(){return null;}}];
  root.all().find(n=>n.className==='fr-original').onclick();
  assert(visited&&get('noteHistory').open);assert.equal(get('noteQuestions').value,'가상 질문');
});
test('explicit consent and single flight, transport contains only metric, references and request metadata',async()=>{
  const {ready,send,get,calls}=setup();assert.equal(calls.length,0);
  await ready();assert.equal(calls[0].name,'apiFetalAIStatusV626');assert.equal(calls[0].args.length,1);
  assert(!get('fetalConfirm').checked&&get('fetalSend').disabled);
  get('fetalSend').onclick();assert.equal(calls.length,1);
  const job=send();send();assert.equal(calls.length,2);assert.equal(job.name,'apiFetalExplainV626');
  assert.deepEqual(JSON.parse(JSON.stringify(job.args)),['demo',{id:'synthetic',metric:'efw',pair:[{id:'a',version:'va'},{id:'b',version:'vb'}],confirmed:true}]);
  job.resolve(answer);await flush();assert.equal(get('noteQuestions').value,'가상 질문');
});
test('question inserted individually, pending save, no duplicate, no truncation or automatic save',async()=>{
  const {generate,get,buttons,calls,ctx,toasts}=setup();await generate();
  const field=get('noteQuestions');assert.equal(buttons().length,2);assert.match(get('fetalOutput').content(),/2026-04-10/);
  field.value='방금 쓴 질문';buttons()[0].onclick();buttons()[0].onclick();
  assert.equal(field.value,'방금 쓴 질문\n'+answer.questions[0]);assert.equal(field.events,1);assert(buttons()[0].disabled);
  field.value='가'.repeat(2999);buttons()[1].onclick();assert.equal(field.value.length,2999);assert.match(toasts.at(-1),/3,000/);
  get('noteDate').value='';ctx.syncFetalQuestionDate();assert(buttons()[1].disabled);assert.equal(calls.length,2);
});
test('closing panel or sheet, reloading, changing user, metric or sequence suppresses late results',async()=>{
  for(const invalidate of [o=>o.get('fetalAI').toggle(false),o=>o.ctx.clearFetalAI(),o=>o.ctx.renderFetalReport([b,a]),o=>o.state.session=null,o=>o.get('fetalMetric').select('fl'),o=>o.noteState.seq++,o=>o.get('fetalCancel').onclick()]){
    const o=setup();await o.ready();const r=o.send();invalidate(o);r.resolve(answer);await flush();
    assert(!o.root.content().includes(answer.explanation));assert.equal(o.calls.length,2);
  }
});
test('no retry or question copying after malformed result, stale revision, unavailable or busy provider',async()=>{
  for(const reply of [null,{...answer,remaining:11},{...answer,questions:['x\ny']},{...answer,questions:[]},{...answer,explanation:''},{unavailable:true,limit:10,remaining:2,reason:'stale'},{unavailable:true,limit:10,remaining:2,reason:'busy'}]){
    const o=setup();await o.ready();o.send().resolve(reply);await flush();
    assert(o.get('fetalOutput').hidden);assert.equal(o.calls.length,2);assert(!o.get('fetalConfirm').checked);
  }
});
test('disabled or exhausted AI, edited measurements and a conflict still preserve the local comparison',async()=>{
  for(const status of [{enabled:false,limit:10,remaining:0},{enabled:true,limit:10,remaining:0},{enabled:true,limit:10,remaining:null}]){
    const o=setup();await o.ready(status);o.send();assert.equal(o.calls.length,1);assert.match(o.root.content(),/446 g/);
  }
  const o=setup();await o.ready();o.noteState.conflict=true;o.send();assert.equal(o.calls.length,1);
  o.noteState.conflict=false;o.noteState.editingId=a.id;o.noteState.baseline=JSON.stringify(a);o.send();assert.equal(o.calls.length,1);
});
test('same signed-in session can reopen the two matching visits without spending a slot',async()=>{
  const o=setup();await o.generate();assert(!o.get('fetalOutput').hidden);
  o.ctx.clearFetalAI();assert(o.get('fetalOutput').hidden);assert(!o.root.content().includes(answer.explanation));
  o.get('fetalAI').toggle(true);await flush();
  assert.equal(o.calls.length,2);assert(o.get('fetalSend').disabled);
  assert.equal(o.buttons().length,2);assert.match(o.get('fetalStatus').content(),/추가 차감 없음/);
  o.send();assert.equal(o.calls.length,2);
  o.get('noteQuestions').value='[물어봄] '+answer.questions[0];o.buttons()[0].onclick();
  assert.equal(o.get('noteQuestions').events,0);
  o.ctx.renderFetalReport([a,{...b,version:'new'}]);await o.ready();
  assert.equal(o.calls.length,3);assert(!o.root.content().includes(answer.explanation));
  o.send().resolve(answer);await flush();assert.equal(o.calls.length,4);assert.equal(o.buttons().length,2);
});
test('changed readings and a new day remove prior fetal results and stop pending note edits',async()=>{
  for(const update of [o=>o.ctx.today=()=>'2026-05-01',o=>o.state.revision='revised']){
    const o=setup();await o.generate();const first=o.buttons()[0];
    update(o);o.ctx.invalidateReport630();first.onclick();
    assert(!o.root.content().includes(answer.explanation));assert.equal(o.get('noteQuestions').events,0);
  }
  const o=setup();await o.generate();o.noteState.editingId=b.id;o.noteState.baseline=JSON.stringify(b);
  o.ctx.syncFetalQuestionDate();assert(!o.root.content().includes(answer.explanation));
});
test('stale measurement responses do not report a false zero quota or overwrite drafts',async()=>{
  const o=setup();await o.ready();o.send().resolve({unavailable:true,reason:'stale',limit:10,remaining:0});await flush();
  assert.match(o.get('fetalStatus').content(),/최신 내용/);assert(!o.get('fetalStatus').content().includes('0회'));
  assert.equal(o.get('noteQuestions').value,'가상 질문');
});
test('cancelling in flight prevents a second automatic attempt when changing metrics',async()=>{
  const o=setup();await o.ready();const first=o.send();
  o.get('fetalCancel').onclick();o.get('fetalMetric').select('fl');o.get('fetalAI').toggle();
  assert.equal(o.calls.length,2);first.resolve(answer);await flush();assert(o.get('fetalOutput').hidden);
  o.get('fetalRetry').onclick();assert.equal(o.calls.at(-1).name,'apiFetalAIStatusV626');
  o.calls.at(-1).resolve({enabled:true,limit:10,remaining:2});await flush();assert(!o.get('fetalConfirm').checked);
});
