import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';

const src=['duo'].map(n=>readFileSync(new URL('../src/modules/'+n+'.js',import.meta.url),'utf8')).join('\n');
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
function setup(saved=null){
  const state={session:{token:'one'}},calls=[],writes=[],job={persist:()=>writes.push(out.notes())};
  state.monthJob=job;
  const ctx=vm.createContext({state,document:{createElement:node},text:(n,s)=>n.textContent=s,
    uuid:()=>String(calls.length),reactionButton:(cls,textContent,onclick)=>Object.assign(node('button'),{textContent,onclick}),
    unwrap:x=>x,callApi(name,args,timeout){return new Promise((resolve,reject)=>calls.push({name,args,timeout,resolve,reject}));}});
  vm.runInContext(src,ctx);
  const body=node('textarea');body.value='한마디 원본';
  const out=ctx.monthPen('2026-05',saved,body,job,()=>state.session?.token==='one'&&state.monthJob===job);
  const get=key=>[out.undo,...out.panel.all()].find(n=>n.id==='month'+key);
  out.panel.open=true;
  if(!saved){get('Scene1').change('  첫눈이 왔어  ');get('Scene2').change('보내지 않을 글');get('Scene3').change('함께 걸었어');}
  function click(key){get(key).onclick();}
  return {ctx,get,body,job,out,state,calls,writes,click};
}
test('month editor has no AI generation or tone selection after upgrade',()=>{
  const {get,out,calls}=setup();
  for(const k of ['AI','AIChoose1','AIConfirm','AISend','AIResult','Diary','Letter'])assert.equal(get(k),undefined);
  assert.equal(out.panel.all().some(n=>/OpenAI|문장 다듬기|초안 만들기/.test(n.textContent)),false);
  assert.equal(calls.length,0);
});
test('old device-only letter drafts remain recoverable, no automatic greeting or signature',()=>{
  const old={lines:['나의 말','', '다음 줄!'],letter:true};
  const {get,out,body,click,calls}=setup(old);
  assert.deepEqual(JSON.parse(JSON.stringify(out.notes())),old);
  assert.equal(get('PenPreview').textContent,'나의 말\n다음 줄!');
  click('PenApply');assert.equal(body.value,'한마디 원본\n\n나의 말\n다음 줄!');
  assert.equal(calls.length,0);
});
test('scene whitespace and punctuation are not rewritten',()=>{
  const {get,calls}=setup();
  assert.equal(get('PenPreview').textContent,'  첫눈이 왔어  \n보내지 않을 글\n함께 걸었어');
  assert.equal(calls.length,0);
});
test('an unfinished historical letter can be inserted and undone without uploading',()=>{
  const old={lines:['첫 줄','두 번째','끝'],letter:true},s=setup(old);
  s.click('PenApply');s.click('PenUndo');
  assert.deepEqual(JSON.parse(JSON.stringify(s.out.notes())),old);
  assert.equal(s.body.value,'한마디 원본');assert.equal(s.calls.length,0);
});
test('signing out prevents stale controls from inserting private scenes',async()=>{
  const {state,click,body,calls}=setup();state.session=null;click('PenApply');await flush();
  assert.equal(body.value,'한마디 원본');assert.equal(calls.length,0);
});
test('historical long scenes cannot overwrite the existing caption',()=>{
  const {body,click,get}=setup({letter:true,lines:['가'.repeat(350)]});click('PenApply');
  assert.equal(body.value,'한마디 원본');assert.equal(get('Scene1').value.length,350);
});
test('manual scenes and old captions cannot reach any provider route',()=>{
  const app=readFileSync(new URL('../src/app.js',import.meta.url),'utf8');
  const api=readFileSync(new URL('../src/modules/api.js',import.meta.url),'utf8');
  assert.doesNotMatch(app+src+api,/monthAIEditor|apiPolishMonthV619|apiMonthAIStatusV619|include modules\/monthai/);
  assert.doesNotMatch(src,/apiFetalExplainV626|apiFetalAIStatusV626/);
});
test('prenatal status and explanation calls are rejected without session exchange, fallback or retries',async()=>{
  const api=readFileSync(new URL('../src/modules/api.js',import.meta.url),'utf8');
  const direct=api.slice(api.indexOf('      var SUPABASE_DIRECT_FUNCTIONS='),api.indexOf('      function callLegacyApi('));
  for(const primary of [false,true])for(const rollout of [false,true])for(const read of [false,true]){
    const attempts=[];
    const blocked=(...args)=>{attempts.push(args);throw Error('unexpected transport');};
    const c=vm.createContext({SUPABASE_READ_ROLLOUT:read,SUPABASE_PRIMARY_WRITE_CUTOVER:primary,SUPABASE_DIRECT_ROLLOUT:rollout,
      ensureSupabaseSession:blocked,supabaseRequest:blocked,callLegacyApi:blocked,callSupabaseLegacyApi:blocked});
    vm.runInContext(direct,c);
    for(const fn of ['apiFetalExplainV626','apiFetalAIStatusV626']){
      assert.equal(c.SUPABASE_DIRECT_FUNCTIONS[fn],undefined);
      for(const stale of [false,true]){
        if(stale)c.SUPABASE_DIRECT_FUNCTIONS[fn]=true;
        await assert.rejects(c.callApi(fn,['test-token',{confirmed:true,metric:'efw'}]),/종료/);
      }
    }
    assert.deepEqual(attempts,[]);
  }
});
