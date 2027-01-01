import {test} from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
const read=name=>readFileSync(new URL('../src/'+name+'.js',import.meta.url),'utf8');
const source=[
  read('app').match(/function calendarDay\(value\)\{[\s\S]+?\n      \}/)[0],
  read('modules/duo').match(/function questionLines\(raw\)\{[\s\S]+?\n      \}/)[0],
  read('modules/nursery'),read('modules/growthreport')
].join('\n');
function node(id,textContent=''){
  const classes=new Set();
  return {id,textContent,children:[],attrs:{},isConnected:true,value:'',dataset:{},
    classList:{contains:k=>classes.has(k),toggle(k,v){if(v)classes.add(k);else classes.delete(k);}},
    get options(){return this.children;},get selectedIndex(){return this.children.findIndex(x=>x.value===this.value);},
    setAttribute(k,v){this.attrs[k]=v;},replaceChildren(...values){this.children=values;this.textContent='';},
    appendChild(n){this.children.push(n);},append(...values){this.children.push(...values);},
    add(o){if(!this.children.length)this.value=o.value;this.children.push(o);},
    focus(){this.focused=true;},dispatchEvent(e){this.changed=e.type;}};
}
function setup(){
  const elements={},state={session:{token:'fixture'},revision:'a',home:{app:{pregnancy:{valid:true,checkupDate:'2027-01-04'}}}};
  const el=id=>elements[id]??=node(id);
  const hide=n=>n.classList.toggle('hidden',true),show=n=>n.classList.toggle('hidden',false);
  const ctx=vm.createContext({state,el,hide,show,toast:()=>{},text:(n,s)=>n.textContent=s,duoNode:node,
    navigator:{onLine:true},today:()=> '2027-01-01',document:{querySelectorAll:()=>[]},Option:function(n){this.value=n;},Event,
    noteState:{owner:'fixture',date:'2026-12-20',editingId:'',seq:1},noteForDate:()=>null,
    callApi:()=>assert.fail('unexpected network call')});
  vm.runInContext(source,ctx);
  Object.assign(ctx,{careNow:()=> '09:00',careCurrent:u=>state.nursery===u,renderFamilyActions:()=>{},
    storageSet:(k,v)=>{if(ctx.fail)return false;ctx.saved=JSON.parse(v);return true;},
    nurseryKey:()=> 'synthetic',removeDeviceDraft:()=>true,careBirth623:()=> '2026-11-01',
    card630:()=>node('article'),reportCurrent628:()=>true});
  const c=state.nursery={drafts:{},owner:'fixture'};
  return {ctx,el,state,c};
}
test('feed units keep separate dates, times, amounts and memos on toggle, reload, failed discard and share',()=>{
  const {ctx,el,c}=setup();
  const ids=['careDate','careTime','careValue','careMemo'];
  const milk=['2026-12-23','07:15','120','milk only'],food=['2026-12-25','11:30','60','food only'];
  const enter=values=>{ids.forEach((id,i)=>el(id).value=values[i]);assert.ok(ctx.rememberCare());};
  const choose=v=>{el('careChoice').value=v;assert.ok(ctx.rememberCare());};
  const fields=()=>ids.map(id=>el(id).value);
  ctx.fillCare(c,null,'수유');enter(milk);choose('이유식');
  assert.deepEqual(fields(),[milk[0],milk[1],'','']);
  enter(food);choose('분유');assert.deepEqual(fields(),milk);assert.match(el('carePreview').textContent,/120 mL/);
  c.drafts=ctx.drafts643(ctx.saved);choose('이유식');assert.deepEqual(fields(),food);assert.match(el('carePreview').textContent,/60 g/);
  ctx.fail=true;assert.equal(ctx.clearCareType(c,false),false);assert.deepEqual(fields(),food);
  assert.equal(c.drafts['이유식'].memo,food[3]);ctx.fail=false;
  assert.ok(ctx.clearCareType(c,true));assert.equal(el('careMemo').value,'');
  assert.deepEqual(Object.keys(ctx.drafts643(ctx.saved)),['수유']);choose('분유');assert.deepEqual(fields(),milk);
});
test('legacy dual feed migrates once, never resurrecting the cleared amount',()=>{
  for(const choice of ['분유','이유식']){
    const {ctx,c}=setup(),old=Object.freeze({type:'수유',choice,date:'2026-12-28',time:'07:13',amount:'70',memo:'original',otherFeed:'23'});
    const key=choice==='분유'?'이유식':'수유';
    c.drafts=ctx.drafts643({...old,drafts:{'수유':old}});
    assert.equal(c.drafts[key].amount,'23');assert.equal(c.drafts[key].memo,'');
    ctx.fillCare(c,c.drafts[key]);assert.ok(ctx.clearCareType(c,false));
    const restored=ctx.drafts643(ctx.saved);
    assert.equal(restored[key],undefined);assert.equal(Object.values(restored)[0].memo,'original');
    assert.equal(old.otherFeed,'23');
  }
});
test('visit question picker defaults to next checkup and accepts only a valid date and same-owner shortcuts',()=>{
  const {ctx,state}=setup(),pick=ctx.visitPick643(),b=pick.add(node('button'));
  assert.match(b.textContent,/다음 검진 2027-01-04/);
  pick.root.children[2].onclick();assert.equal(pick.field.value,'2026-12-20');assert.match(b.textContent,/2026-12-20/);
  pick.root.children[3].onclick();assert.equal(pick.field.value,'2027-01-04');
  pick.field.value='';pick.field.oninput();assert.equal(b.disabled,true);
  pick.field.value='2027-01-09';pick.field.onchange();assert.equal(b.disabled,false);assert.match(b.textContent,/2027-01-09/);
  ctx.noteState.owner='other';state.home.app.pregnancy.checkupDate='2026-12-30';
  const fallback=ctx.visitPick643();assert.equal(fallback.field.value,ctx.today());assert.equal(fallback.root.children.length,2);
});
test('WebKit change after date input preserves the pressed button text node',()=>{
  const pick=setup().ctx.visitPick643(),button=pick.add(node('button'));
  pick.field.value='2027-01-10';pick.field.oninput();
  assert.match(button.textContent,/2027-01-10/);
  Object.freeze(button);
  assert.doesNotThrow(()=>pick.field.onchange());
});
test('question appends once to the chosen local draft, never after a date, account or request change',async()=>{
  for(const mode of ['same','date','account','request','loading','failed']){
    const {ctx,el,state}=setup(),target='2027-01-04',box=el('noteQuestions');
    box.value='기존';el('noteDate').value=target;
    ctx.openCheckupNotes=day=>{assert.equal(day,target);return Promise.resolve(mode!=='failed');};
    const add=()=>ctx.prepare638('fixture','질문?',()=>true,target);
    add();
    if(mode==='date')el('noteDate').value=ctx.today();
    if(mode==='account')state.session.token='other';
    if(mode==='request')ctx.noteState.seq++;
    if(mode==='loading')ctx.noteState.loading=true;
    await new Promise(resolve=>setImmediate(resolve));
    if(mode==='same'){
      assert.equal(box.changed,'input');assert.equal(box.focused,true);
      add();await new Promise(resolve=>setImmediate(resolve));assert.equal(box.value,'기존\n질문?');
    }else{assert.equal(box.value,'기존');assert.equal(box.changed,undefined);}
  }
});
function report(remaining){
  const {ctx,el}=setup(),topics=['weight','diaper','sleep','milk'];
  const job=ctx.reportJob628={owner:'fixture',phase:'2026-11-01',data:{start:'2026-12-25',end:'2026-12-31',
    priorStart:'2026-12-18',priorEnd:'2026-12-24',asOf:ctx.today(),revision:'a',enabled:true,remaining,limit:10,
    model:'gpt-6.3-astra',born:true,mode:'week',anchor:'',warnings:[],topics,
    sections:topics.map(key=>({key,title:key,lines:['1','2','3']}))}};
  ctx.renderReport628(job);return {ctx,el,job};
}
test('zero remaining still shows comparisons and cannot send',()=>{
  const {job,el}=report(0);
  assert.match(el('reportBalance628').textContent,/0회 남음/);assert.equal(el('reportSections628').children.length,4);
  assert.equal(job.ready,false);assert.ok(el('reportConfirm628').disabled);assert.ok(el('reportSend628').disabled);
});
test('changing report focus requires explicit replacement and fresh consent without losing another selection',()=>{
  for(const [focus,key,label] of [['sleep','sleep','수면으로'],['feeding','milk','수유로']]){
    const {job,el}=report(1),select=el('reportFocus630'),check=el('reportConfirm628');
    job.buttons[0].b.onclick();job.buttons[1].b.onclick();assert.ok(job.ready);check.checked=true;
    select.value=focus;select.onchange();
    assert.deepEqual([...job.selected],['weight','diaper']);assert.equal(job.ready,false);
    assert.ok(el('reportHow630').textContent.includes(label));assert.equal(check.checked,false);assert.ok(check.disabled);
    job.buttons[1].b.onclick();
    assert.deepEqual([...job.selected],['weight',key]);assert.ok(job.ready);assert.equal(check.disabled,false);
    assert.equal(check.checked,false);assert.ok(el('reportSend628').disabled);
  }
});

test('report entry separates food and milk drafts and refuses a switch if the current draft cannot be saved',()=>{
  const {ctx,el,c}=setup();
  el('careTypes').querySelector=()=>node('button');el('careFields').scrollIntoView=()=>{};
  ctx.fillCare(c,null,'수유');ctx.record638('food');
  const check=(choice,unit,value,memo)=>{
    assert.equal(el('careChoice').value,choice);assert.ok(el('careValueLabel').textContent.includes('('+unit+','));
    assert.equal(el('careSave').textContent,(unit==='g'?'이유식':'수유')+' 공유');
    assert.equal(el('careValue').value,value);assert.equal(el('careMemo').value,memo);
  };
  check('이유식','g','','');el('careValue').value='45';el('careMemo').value='first';ctx.rememberCare();
  ctx.fail=true;ctx.record638('milk');check('이유식','g','45','first');
  ctx.fail=false;ctx.record638('milk');check('분유','mL','','');
  el('careChoice').value='모유';el('careValue').value='91';el('careMemo').value='second';ctx.rememberCare();
  ctx.record638('food');check('이유식','g','45','first');
  ctx.record638('milk');check('모유','mL','91','second');
  assert.equal(ctx.saved.drafts['이유식'].memo,'first');
});
