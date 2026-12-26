import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';

const src=['monthai','duo'].map(n=>readFileSync(new URL('../src/modules/'+n+'.js',import.meta.url),'utf8')).join('\n');
const flush=()=>new Promise(resolve=>setImmediate(resolve));
function node(tag){
  return {tag,value:'',children:[],focus(){},classList:{toggle(){}},setAttribute(){},
    append(...items){this.children.push(...items);},appendChild(child){this.children.push(child);},
    all(){return [this,...this.children.flatMap(n=>n.all())];},
    change(v){this.value=v;this.oninput();},
    choose(checked=true){this.checked=checked;this.onchange();},
    toggle(v=true){this.open=v;this.ontoggle();}
  };
}
function setup(){
  const state={session:{token:'one'}},calls=[],writes=[],job={persist:()=>writes.push(out.notes())};
  state.monthJob=job;
  const ctx=vm.createContext({state,document:{createElement:node},text:(n,s)=>n.textContent=s,
    uuid:()=>String(calls.length),reactionButton:(cls,textContent,onclick)=>Object.assign(node('button'),{textContent,onclick}),
    unwrap:x=>x,callApi(name,args,timeout){return new Promise((resolve,reject)=>calls.push({name,args,timeout,resolve,reject}));}});
  vm.runInContext(src,ctx);
  const body=node('textarea');body.value='한마디 원본';
  const out=ctx.monthPen('2026-05',null,body,job,()=>state.session?.token==='one'&&state.monthJob===job);
  const get=key=>[out.undo,...out.panel.all()].find(n=>n.id==='month'+key);
  out.panel.open=true;
  get('Scene1').change('  첫눈이 왔어  ');get('Scene2').change('보내지 않을 글');get('Scene3').change('함께 걸었어');
  function click(key){get(key).onclick();}
  async function connect(remaining=3,enabled=true){
    get('AI').toggle();calls.at(-1).resolve({enabled,remaining});await flush();
  }
  function select(){get('AIChoose1').choose();get('AIChoose3').choose();get('AIConfirm').choose();}
  function send(){select();click('AISend');return calls.at(-1);}
  return {state,calls,writes,get,body,job,click,connect,send,select};
}
test('monthly AI is optional, the status check has no scenes, and consent starts empty',async()=>{
  const {get,click,calls,connect}=setup();
  assert.equal(calls.length,0);assert.equal(get('AIChoose1').checked,false);
  await connect();
  assert.equal(calls[0].name,'apiMonthAIStatusV619');
  assert.deepEqual(Array.from(calls[0].args),['one']);
  assert.equal(get('AIConfirm').checked,false);
  assert(get('AISend').disabled);click('AISend');
  get('AIChoose2').choose();click('AISend');assert.equal(calls.length,1);
  assert.match(get('AIPreview').textContent,/2026년 5월 · 우리의 일기\n보내지 않을 글/);
  get('AIConfirm').choose();assert(!get('AISend').disabled);
  get('AIChoose1').choose();assert(get('AISend').disabled);
});
test('send exactly once using only the selected trimmed scenes, then append and undo without publishing',async()=>{
  const {get,body,click,connect,calls,writes,send}=setup();
  click('Letter');await connect();
  const r=send();click('AISend');assert.equal(calls.length,2);
  assert.equal(r.name,'apiPolishMonthV619');assert.equal(r.timeout,27000);
  assert.deepEqual(JSON.parse(JSON.stringify(r.args)),['one',{month:'2026-05',letter:true,lines:['첫눈이 왔어','함께 걸었어'],id:'1',confirmed:true}]);
  const count=writes.length;
  r.resolve({draft:'다듬은 문장',remaining:2});await flush();
  assert.equal(get('AIResult').textContent,'다듬은 문장');
  assert.equal(writes.length,count);assert.equal(body.value,'한마디 원본');
  click('AIApply');click('AIApply');
  assert.equal(body.value,'한마디 원본\n\n다듬은 문장');
  assert.equal(get('Scene1').value,'');assert.equal(get('Scene3').value,'');
  assert.equal(get('Scene2').value,'보내지 않을 글');
  click('PenUndo');
  assert.equal(body.value,'한마디 원본');assert.equal(get('Scene1').value,'  첫눈이 왔어  ');
  assert.equal(get('Scene2').value,'보내지 않을 글');assert.equal(get('Scene3').value,'함께 걸었어');
  assert.equal(calls.length,2);
});
test('late replies after cancel, scene or tone change, month change, sign-out or closing the panel have no effect',async()=>{
  for(const change of [x=>x.click('AICancel'),x=>x.get('Scene1').change('새 문장'),x=>x.click('Letter'),
    x=>x.state.monthJob={},x=>x.state.session=null,x=>x.get('AI').toggle(false)]){
    const x=setup();await x.connect();const r=x.send();change(x);
    r.resolve({draft:'오래된 결과',remaining:1});await flush();
    x.click('AIApply');assert.equal(x.body.value,'한마디 원본');
    assert(!x.get('AIResult').textContent);
  }
});
test('check the single-scene and combined size limits without modifying local inputs',async()=>{
  const x=setup();await x.connect();
  x.get('Scene1').change('가'.repeat(201));x.send();assert.equal(x.calls.length,1);
  x.get('Scene1').change('가'.repeat(200));x.get('Scene3').change('나'.repeat(200));
  x.get('Scene2').change('다'.repeat(51));x.select();x.get('AIChoose2').choose();
  x.get('AIConfirm').choose();x.click('AISend');
  assert.equal(x.calls.length,1);assert.equal(x.get('Scene2').value.length,51);
  x.get('Scene2').change('다'.repeat(50));x.select();x.get('AIChoose2').choose();
  x.get('AIConfirm').choose();x.click('AISend');assert.equal(x.calls.length,2);
});
test('text typed during generation survives; oversized combinations never truncate it; results are plain text',async()=>{
  const x=setup();await x.connect();const r=x.send();
  x.body.change('가'.repeat(290));r.resolve({draft:'<em>가상 초안</em>',remaining:0});await flush();
  assert.equal(x.get('AIResult').textContent,'<em>가상 초안</em>');
  assert(x.get('AIRefresh').hidden);x.click('AIRefresh');assert.equal(x.calls.length,2);
  assert(x.get('AIApply').disabled);x.click('AIApply');assert.equal(x.body.value,'가'.repeat(290));
  x.body.change('짧은 한마디');x.click('AIApply');assert.equal(x.body.value,'짧은 한마디\n\n<em>가상 초안</em>');
  x.body.change('고친 글');x.click('PenUndo');assert.equal(x.body.value,'고친 글');
});
test('disabled and exhausted accounts keep local preview without AI calls',async()=>{
  for(const [n,on] of [[0,true],[0,false],[3,false]]){
    const x=setup();await x.connect(n,on);x.send();assert.equal(x.calls.length,1);
    assert.match(x.get('AIStatus').textContent,on?/모두 썼어/:/연결/);
    x.click('PenApply');assert(x.body.value.includes('첫눈이 왔어'));
  }
});
test('failed and malformed replies never cause an automatic retry or replace existing drafts',async()=>{
  for(const reason of ['disabled','duplicate','busy','provider','setup','capacity','timeout','invalid','limit','malformed','network']){
    const x=setup();await x.connect();const r=x.send();
    if(reason==='network')r.reject(Error('offline'));
    else if(reason==='malformed')r.resolve({draft:'가'.repeat(301),remaining:1});
    else r.resolve({unavailable:true,reason,remaining:reason==='limit'?0:2});
    await flush();x.click('AIApply');x.click('AISend');
    assert.equal(x.calls.length,2);assert.equal(x.body.value,'한마디 원본');assert(!x.get('AIConfirm').checked);
    assert.equal(x.get('Scene2').value,'보내지 않을 글');
  }
});
test('a status failure only retries by request; editing a scene invalidates the preceding consent and result',async()=>{
  const x=setup();x.get('AI').toggle();x.calls[0].reject(Error());await flush();
  assert.equal(x.calls.length,1);x.click('AIRefresh');x.calls[1].resolve({enabled:true,remaining:3});await flush();
  x.select();x.get('Scene1').change('다른 장면');x.click('AISend');assert.equal(x.calls.length,2);
  const r=x.send();r.resolve({draft:'test',remaining:2});await flush();x.click('Letter');x.click('AIApply');
  assert.equal(x.body.value,'한마디 원본');assert.equal(x.get('AIResult').textContent,'');
});
