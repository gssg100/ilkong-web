import { test } from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFileSync } from 'node:fs';

const read=file=>readFileSync(new URL('../src/'+file,import.meta.url),'utf8');
const source=read('modules/nursery.js');

function room(){
  const nodes=new Map(),cache=new Map(),actions=[];
  function node(){
    const names=new Set();
    return {
      classList:{contains:k=>names.has(k),toggle(k,on){if(on)names.add(k);else names.delete(k);}},
      dataset:{},value:'',textContent:'',attrs:{},add(o){if(!this.value)this.value=o.value;},
      setAttribute(k,v){this.attrs[k]=v;},replaceChildren(){this.value='';this.textContent='';},
      focus(){actions.push('focus '+this.id);},scrollIntoView(arg){actions.push(arg.block+' '+this.id);}
    };
  }
  function el(id){
    if(!nodes.has(id))nodes.set(id,Object.assign(node(),{id}));
    return nodes.get(id);
  }
  const buttons=['수유','기저귀','수면','성장','인수인계'].map(t=>Object.assign(el(t),{dataset:{care:t}}));
  el('careTypes').querySelector=selector=>selector==='[aria-pressed=true]'&&buttons.find(b=>b.attrs['aria-pressed']==='true');
  const c={owner:'test',drafts:{}},state={session:{token:'test'},nursery:c};
  const app=vm.createContext({state,el,document:{querySelectorAll:()=>buttons,addEventListener(){}},
    window:{addEventListener(){}},currentUserId:()=>state.session.token,
    Option:function(label,value){this.value=value;},openLaborTimer(){},storageGet:k=>cache.get(k),
    storageSet:(k,v)=>!!cache.set(k,v),removeDeviceDraft:k=>{cache.delete(k);return true;},
    text:(n,v)=>{n.textContent=v;},today:()=>'2026-12-27',calendarDay:Date.parse});
  vm.runInContext(source,app);
  app.careNow=()=>'12:30';
  app.renderFamilyActions=()=>{};
  app.bindNursery();
  app.fillCare(c,null,'수유');
  return {app,el,c,actions};
}

test('new care entry, confirmation and sharing stay together, before the recent list',()=>{
  const html=read('index.template.html');
  const controls=['careTypes','careMemoDetails629','careStatus','carePreview','careSave','careQueue','careSummary','careDaily','careReturn629'];
  let last=-1;
  for(const id of controls){
    const index=html.indexOf('id="'+id+'"');
    assert.ok(index>last,id);
    last=index;
  }
  assert.ok(html.includes('id="careSave" aria-describedby="carePreview"'));
  assert.equal((html.slice(html.indexOf('id="careFields"'),html.indexOf('id="careStatus"')).match(/enterkeyhint="done"/g)||[]).length,3);
});

test('optional memo starts folded, returns with the right draft and is not disclosed in the preview',()=>{
  const {app,c,el}=room();
  const folded=el('careMemoDetails629');
  assert.equal(folded.open,false);
  assert.match(el('carePreview').textContent,/양 미입력/);
  folded.open=true;el('careMemo').value='synthetic';el('careValue').value='0';
  app.rememberCare();
  folded.open=false;
  const preview=el('carePreview').textContent;
  assert.match(preview,/0 mL.*메모 포함/);
  assert.doesNotMatch(preview,/양 미입력|synthetic/);
  app.switchCare(c,'기저귀');
  assert.equal(folded.open,false);
  assert.equal(el('careMemo').value,'');
  assert.doesNotMatch(el('carePreview').textContent,/메모 포함/);
  app.switchCare(c,'수유');
  assert.equal(folded.open,true);
  assert.equal(el('careMemo').value,'synthetic');
  assert.equal(el('careValue').value,'0');
  assert.equal(el('carePreview').textContent,preview);
  app.clearCareType(c,true);
  assert.equal(folded.open,false);
  assert.equal(el('careMemo').value,'');
  assert.match(el('carePreview').textContent,/양 미입력/);
});

test('handover requires an open memo on entry and reopens it after invalid submission',()=>{
  const {app,c,el}=room();
  app.switchCare(c,'인수인계');
  const memo=el('careMemoDetails629');
  assert.ok(memo.open);
  assert.match(el('careMemoTitle629').textContent,/필수/);
  memo.open=false;
  app.saveCare();
  assert.ok(memo.open);
  assert.match(el('careStatus').textContent,/메모/);
  assert.equal(app.readCareQueue().length,0);
});

test('day jump returns focus to the current tab without changing the draft',()=>{
  const {app,el,c,actions}=room();
  app.switchCare(c,'수면');
  el('careValue').value='90';
  el('careTime').value='11:10';
  app.rememberCare();
  const draft=JSON.stringify(c.drafts);
  el('careShowDay').onclick();el('careReturn629').onclick();
  assert.deepEqual(actions,['focus careDailyTitle','start careDaily','focus 수면','start careFields']);
  assert.equal(JSON.stringify(c.drafts),draft);
  assert.match(el('carePreview').textContent,/11:10 기상.*90 분/);
});

test('decimal Done reveals the preview without sharing, memo Enter and IME composition pass through',()=>{
  const {app,el,actions}=room();
  const enter={key:'Enter',target:{inputMode:'decimal'},preventDefault(){actions.push('prevent');}};
  const press=el('careFields').onkeydown;
  for(const extra of [{isComposing:true},{keyCode:229},{target:el('careMemo')},{key:'Tab'}])press({...enter,...extra});
  assert.deepEqual(actions,[]);
  press(enter);
  assert.deepEqual(actions,['prevent','focus carePreview','center carePreview']);
  assert.equal(app.readCareQueue().length,0);
});
