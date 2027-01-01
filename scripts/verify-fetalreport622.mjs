import assert from 'node:assert/strict';
import {test} from 'node:test';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const src=['fetalform','fetalreport'].map(n=>readFileSync(new URL('../src/modules/'+n+'.js',import.meta.url),'utf8')).join('\n');
function node(tag,textContent='',className=''){
  return {tag,textContent,className,children:[],value:'',dataset:{},events:0,
    classList:{contains(){return false;}},setAttribute(k,v){this[k]=v;},
    set innerHTML(v){assert.equal(v,'');this.children=[];},
    append(...c){this.children.push(...c);},appendChild(c){this.children.push(c);},
    all(){return [this,...this.children.flatMap(n=>n.all())];},
    content(){return this.all().map(n=>n.textContent).join('\n');},
    dispatchEvent(e){assert.equal(e.type,'input');this.events++;},
    select(value){this.value=value;this.onchange();}
  };
}
function note(id,checkupDate,values){
  return {id,checkupDate,fetal:JSON.stringify(values),version:'v'+id,questions:'private',result:'private visit',babySize:'private free text'};
}
const a=note('a','2026-03-01',{week:'24',day:'1',efw:'655',efwP:'<50',ref:'WHO',fl:'43.09',fhr:'141'});
const b=note('b','2026-03-29',{week:'28',day:'1',efw:'1101',efwP:'46.5',ref:'WHO',fl:'50.98',fhr:'151'});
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
  return {state,noteState,ctx,calls,toasts,root,get};
}
test('all measurement selections render offline without sending records or adding generated questions',()=>{
  const {ctx,calls,get,root}=setup();
  for(const online of [false,true]){
    ctx.navigator.onLine=online;
    ctx.renderFetalReport([a,b]);
    for(const option of get('fetalMetric').children){
      get('fetalMetric').select(option.value);
      assert.doesNotMatch(root.content(),/AI|해설|전송|private/);
      for(const key of ['AI','Preview','Send','Retry','Confirm','Output'])assert.equal(get('fetal'+key),undefined);
      assert.equal(get('noteQuestions').value,'가상 질문');assert.equal(get('noteQuestions').events,0);
      assert.equal(calls.length,0);
    }
  }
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
test('duplicate dates, inconsistent or missing weeks and missing original versions retain warnings',()=>{
  for(const [altered,pattern] of [
    [[a,b,{...a,id:'dup'}],/같은 날/],
    [[a,note('b',b.checkupDate,{week:'25',day:'1',efw:'701'})],/주수 차이/],
    [[a,note('b',b.checkupDate,{efw:'701'})],/주수가 빠져/],
    [[a,{...b,version:null}],/원본/]
  ]){
    const {root,get,calls}=setup(altered);
    assert.match(root.content(),pattern);assert(!get('fetalAI'));assert.equal(calls.length,0);
  }
});
test('comparisons display saved values for both short and longer intervals',()=>{
  for(const [day,age,gap] of [['21','0',20],['22','1',21]]){
    const {root,calls}=setup([a,note('b','2026-03-'+day,{week:'27',day:age,efw:'701'})]);
    assert.ok(root.content().includes(gap+'일 전보다 +46 g'));assert.equal(calls.length,0);
  }
});
test('percentiles keep hospital bounds and missing or mismatched references are marked',()=>{
  const {root,ctx}=setup();
  assert.match(root.content(),/<50백분위 · WHO/);assert.match(root.content(),/46\.5백분위 · WHO/);
  assert.equal(ctx.fetalSeries([a,b],'efw').ranks,true);
  for(const ref of [undefined,'Hadlock']){
    const notes=[a,note('b',b.checkupDate,{week:'28',day:'1',efw:'900',efwP:'>45',ref})];
    const c=setup(notes);
    assert.equal(c.ctx.fetalSeries(notes,'efw').ranks,false);
    assert.match(c.root.content(),/>45백분위/);assert.match(c.root.content(),/비교는 제외/);
  }
});
test('saved source navigation does not overwrite the current unsaved note',()=>{
  const {root,get}=setup();let visited=false;
  get('noteList').children=[{dataset:{noteId:'b'},scrollIntoView(){visited=true;},querySelector(){return null;}}];
  root.all().find(n=>n.className==='fr-original').onclick();
  assert(visited&&get('noteHistory').open);assert.equal(get('noteQuestions').value,'가상 질문');
});
test('a refresh preserves a valid metric for the same account and clears readings on logout or account change',()=>{
  for(const session of [null,{token:'other'}]){
    const {ctx,state,root,get,calls}=setup();
    get('fetalMetric').select('fl');ctx.renderFetalReport([b,a]);
    assert.equal(get('fetalMetric').value,'fl');assert.match(root.content(),/7\.89 mm/);
    state.session=session;ctx.renderFetalReport([a,b]);
    assert.equal(root.hidden,true);assert.equal(root.children.length,0);
    assert.equal(ctx.fetalReportJob,null);assert.equal(calls.length,0);
  }
});
test('a missing original note only shows a notice and preserves draft fields',()=>{
  const {root,get,calls,toasts}=setup();
  root.all().find(n=>n.className==='fr-original').onclick();
  assert.match(toasts.at(-1),/원본/);assert.equal(get('noteQuestions').value,'가상 질문');
  assert.equal(get('noteDate').value,'2026-04-10');assert.equal(calls.length,0);
});
