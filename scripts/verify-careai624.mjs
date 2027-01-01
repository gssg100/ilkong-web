import {test} from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
const moduleText=name=>readFileSync(new URL('../src/modules/'+name+'.js',import.meta.url),'utf8');
const app=readFileSync(new URL('../src/app.js',import.meta.url),'utf8');
const code=app.match(/function calendarDay\(value\)\{[\s\S]+?\n      \}/)[0]+'\n'+moduleText('duo').match(/function questionLines\(raw\)\{[\s\S]+?\n      \}/)[0]+'\n'+['growthreport','life','growth','careai'].map(moduleText).join('\n');
const later=()=>new Promise(done=>setImmediate(done));
const status={enabled:true,limit:10,remaining:10};
const result={limit:10,remaining:2,explanation:'기록한 두 번의 값이 달라.',questions:['언제 다시 잴까요?','어떤 기준을 쓰나요?']};
const rows=[
  {age:18,day:'2024-03-09',value:3.51,place:'집',note:'do not send this'},
  {age:6,day:'2024-02-26',value:3.3,place:'병원',photo:'omit-photos'},
  {age:0,day:'2024-02-20',value:2.7,place:'장소 미상',id:'omit-id'}
];
function entry(day,title,line){
  return {title:'[육아] '+title,recordDate:day,body:line+'\nexclude personal memo',authorId:'never-send'};
}
const life=[
  entry('2024-03-02','수유','09:00 · 분유 · 0mL'),entry('2024-03-09','수유','10:00 · 모유'),
  entry('2024-03-03','수유','09:00 · 분유 · 20.5mL'),entry('2024-03-09','수유','11:00 · 혼합 · 40.3mL'),
  entry('2024-03-02','수면','09:00 · 100분'),entry('2024-03-09','수면','10:00 · 120분'),
  entry('2024-03-09','수면','10:10 · 120분'),entry('2024-03-09','기저귀','11:00 · 둘 다'),
  entry('2024-03-02','기저귀','08:00 · 소변'),entry('2024-03-09','수유','10:00 · 이유식 · 16g')
];
function node(tag,textContent='',className=''){
  return {tag,textContent,className,isConnected:true,children:[],attrs:{},append(...children){this.children.push(...children);},
    prepend(item){this.children.unshift(item);},focus(){this.focused=true;},scrollIntoView(){this.scrolled=true;},
    replaceChildren(...items){this.children.forEach(n=>{n.isConnected=false;});this.children=items;},
    setAttribute(k,v){this.attrs[k]=v;},
    set innerHTML(value){throw Error('Unexpected HTML interpretation');}
  };
}
const flatten=n=>[n,...n.children.flatMap(flatten)];
function fixture(mode='growth',index=mode==='growth'?0:-1,inputs=mode==='growth'?rows:life,changes={}){
  const body=node('section'),calls=[],job={mode,end:'2024-03-10',birth:'2024-02-20',revision:'test-revision',...changes};
  const state={session:{token:'session'},nursery:{owner:'session',comparison:job}};
  let now=job.end,birth=job.birth,hidden=false;
  const ctx=vm.createContext({state,navigator:{onLine:true},duoNode:node,duoButton:(title,click)=>Object.assign(node('button',title),{click}),
    today:()=>now,careNow:()=> '20:00',careBirth623:()=>birth,careCurrent:c=>state.nursery===c&&state.session?.token===c.owner,
    el:id=>{assert.equal(id,'nursery');return {classList:{contains:()=>hidden}};},
    callApi:(name,args,timeout)=>new Promise((resolve,reject)=>calls.push({name,args:JSON.parse(JSON.stringify(args)),timeout,resolve,reject})),
    unwrap:value=>value,uuid:()=> 'request-'+calls.length});
  vm.runInContext(code,ctx);
  function paint(){
    body.replaceChildren();
    if(mode==='growth')ctx.careExplain624(body,index,inputs);
    else{
      const days=ctx.lifeDays623(inputs,birth,now).days;
      ctx.careExplain624(body,index,index===-1?[days.slice(0,7),days.slice(7)]:[[days[index-7]],[days[index]]]);
    }
  }
  function get(key){return flatten(body).find(n=>n.id==='care'+key+'624');}
  function toggle(open){const box=get('AI');box.open=open;box.ontoggle();}
  async function ready(value=status){
    toggle(true);
    const pending=calls.at(-1);assert.equal(pending.name,'apiCareAIStatusV626');
    assert.deepEqual(pending.args,[state.session.token]);assert.equal(pending.timeout,9000);
    pending.resolve(value);await later();
  }
  function confirm(){get('Confirm').checked=true;get('Confirm').onchange();}
  function change(value){get('Metric').value=value;get('Metric').onchange();}
  function send(){confirm();get('Send').click();return calls.at(-1);}
  paint();
  return {ctx,job,state,body,get,paint,toggle,calls,ready,confirm,send,change,now:v=>now=v,birth:v=>birth=v,hide:()=>hidden=true};
}
test('offline growth and life disclosures wait for a manual retry, preserving consent',async()=>{
  for(const mode of ['growth','life']){
    const f=fixture(mode);
    f.ctx.navigator.onLine=false;
    f.toggle(true);
    assert.equal(f.calls.length,0);
    assert.equal(f.get('Retry').hidden,false);
    f.ctx.navigator.onLine=true;
    f.get('Retry').click();
    f.calls[0].resolve(status);await later();
    f.confirm();
    f.ctx.navigator.onLine=false;
    f.get('Send').click();
    assert.equal(f.calls.length,1);
    assert.match(f.get('Status').textContent,/전송하지 않았어/);
    assert.ok(f.get('Confirm').checked);
    f.ctx.navigator.onLine=true;await later();
    assert.equal(f.calls.length,1);
    f.get('Send').click();
    assert.equal(f.calls[1].name,'apiCareExplainV626');
  }
});
test('care AI requires a fresh revision, two unique most recent days and a known measurement method',()=>{
  const invalid=[fixture('growth',3),fixture('growth',0,rows.slice(0,1)),fixture('growth',0,[{...rows[0],day:rows[1].day},rows[1]]),
    fixture('growth',0,[{...rows[0],duplicate:true},rows[1]]),fixture('growth',0,[rows[0],{...rows[1],duplicate:true},rows[2]]),
    fixture('growth',0,rows,{revision:''}),fixture('life',-1,[]),fixture('life',-1,life,{birth:'2024-03-08'}),fixture('life',7)];
  for(const f of invalid){assert.ok(f.get('Reason'));assert.ok(!f.get('AI'));assert.equal(f.calls.length,0);}
});
test('growth sends only the visible series and two previewed points, after consent, once',async()=>{
  for(const [i,metric] of [[0,'weight'],[1,'length'],[2,'height'],[4,'head']]){
    const f=fixture('growth',i);assert.equal(f.calls.length,0);
    const preview=f.get('Preview').textContent;
    assert.match(preview,/생후 6일 .*3\.3.*병원\n생후 18일 .*3\.51.*집/);
    assert.doesNotMatch(preview,/2024|do not|photos|2\.7/);
    await f.ready();assert.ok(f.get('Send').disabled);
    f.get('Send').click();assert.equal(f.calls.length,1);
    const call=f.send();assert.equal(call.name,'apiCareExplainV626');assert.equal(call.timeout,30000);
    assert.deepEqual(call.args,['session',{id:'request-1',revision:'test-revision',asOf:'2024-03-10',confirmed:true,metric,period:-1,
      values:[[6,3.3,'병원'],[18,3.51,'집']]}]);
    f.send();f.get('Retry').click();assert.equal(f.calls.length,2);
    call.resolve(result);await later();
    assert.equal(f.get('Output').hidden,false);
    assert.deepEqual(flatten(f.get('Output')).filter(n=>n.className==='ask638').map(x=>x.textContent),result.questions);
    f.send();assert.equal(f.calls.length,2);assert.ok(f.get('Send').hidden);
  }
});
test('weekly comparison preserves omissions and measured days, distinguishes sleep minutes and diaper counts',async()=>{
  // With Mar 10 as today, Mar 3–9 is the recent week. Mar 2 belongs to the previous one.
  for(const [key,expected] of [['milk',[[7,1,1,0,1,0],[7,2,3,60.8,2,1]]],
    ['sleep',[[7,1,100,0,0,0],[7,1,130,0,0,0]]],['diaper',[[7,1,1,0,0,0],[7,1,1,0,0,0]]]]){
    const f=fixture('life');assert.ok(f.get('Metric').children.find(x=>x.value==='food').disabled);
    assert.equal(f.get('Metric').value,'milk');await f.ready();
    f.confirm();f.change(key);assert.equal(f.get('Confirm').checked,false);assert.equal(f.get('Send').disabled,true);
    const preview=f.get('Preview').textContent;
    assert.doesNotMatch(preview,/2024|personal|never-send|이유식/);
    if(key==='milk'){assert.match(preview,/60\.8 mL .*양 기록 2일 .*양 누락 1회/);assert.match(preview,/7일 중 2일/);}
    if(key==='sleep')assert.match(preview,/130분/);
    const call=f.send();assert.equal(call.args[1].metric,key);assert.deepEqual(call.args[1].values,expected);
    assert.equal(call.args[1].period,-1);assert.equal(f.get('Metric').disabled,true);
    call.resolve(result);await later();assert.equal(f.get('Metric').disabled,false);
  }
});
test('same-day-of-week comparison distinguishes zero mL, unmeasured milk and measured grams',async()=>{
  const inputs=[life[0],life[1],life[9],entry('2024-03-02','수유','10:00 · 이유식 · 0g')];
  const f=fixture('life',13,inputs);await f.ready();const preview=f.get('Preview').textContent;
  assert.match(preview,/일주일 전.*\n0 mL/);assert.match(preview,/선택일.*\n양 미입력/);
  const call=f.send();assert.deepEqual(call.args[1].values,[[1,1,1,0,1,0],[1,1,1,0,0,1]]);assert.equal(call.args[1].period,13);
  call.resolve(result);await later();f.change('food');assert.equal(f.get('Confirm').checked,false);
  assert.equal(f.get('Output').children.length,0);assert.match(f.get('Preview').textContent,/16 g/);
  assert.equal(f.calls[2].name,'apiCareAIStatusV626');f.calls[2].resolve(status);await later();
  const next=f.send();assert.equal(next.args[1].metric,'food');
  assert.deepEqual(next.args[1].values,[[1,1,1,0,1,0],[1,1,1,16,1,0]]);next.resolve(result);await later();
});
test('unavailable status, exhausted balance and invalid responses disable sending',async()=>{
  for(const value of [{enabled:false,limit:10,remaining:1},{enabled:true,limit:10,remaining:0},null,{enabled:true,limit:10,remaining:11},{enabled:true,remaining:1},{enabled:true,limit:1.2,remaining:1},{enabled:1,limit:10,remaining:2},{enabled:true,limit:10,remaining:1.5}]){
    const f=fixture();await f.ready(value);assert.equal(f.get('Send').disabled,true);
    f.send();assert.equal(f.calls.length,1);assert.equal(f.get('Retry').hidden,false);
  }
});
test('closing invalidates status and consent; explicit retry only checks availability',async()=>{
  const f=fixture();f.toggle(true);f.toggle(false);f.calls[0].resolve(status);await later();
  assert.equal(f.get('Send').disabled,true);await f.ready();f.confirm();assert.equal(f.get('Send').disabled,false);
  f.toggle(false);assert.ok(!f.get('Confirm').checked);f.toggle(true);f.calls.at(-1).reject(Error('offline'));await later();
  assert.equal(f.get('Retry').hidden,false);f.get('Retry').click();f.calls.at(-1).resolve(status);await later();
  assert.ok(!f.get('Confirm').checked);assert.equal(f.calls.filter(x=>x.name==='apiCareExplainV626').length,0);
});
test('cancelling does not submit again, even if the user opens the same report while waiting',async()=>{
  const f=fixture();await f.ready();const req=f.send();f.get('Cancel').click();f.get('Retry').click();
  assert.equal(f.calls.length,2);assert.ok(f.get('Send').disabled);
  f.paint();f.toggle(true);assert.equal(f.calls.length,2);req.resolve(result);await later();
  assert.equal(f.get('Output').children.length,0);assert.equal(f.get('Send').disabled,true);
  f.get('Retry').click();assert.equal(f.calls.length,3);f.calls[2].resolve(status);await later();
  assert.ok(!f.get('Confirm').checked);assert.equal(f.get('Send').disabled,true);
});
test('changing the account, overlay, revision, birth date or period prevents old requests and stale results',async()=>{
  for(const change of [f=>f.paint(),f=>f.state.session=null,f=>f.state.session.token='other',f=>f.state.logoutBusy=true,
    f=>f.state.nursery.comparison={...f.job},f=>f.job.revision='new',f=>f.now('2024-03-11'),f=>f.birth('2024-02-23'),f=>f.hide(),f=>f.toggle(false)]){
    const before=fixture();await before.ready();before.confirm();const send=before.get('Send');change(before);send.click();
    assert.equal(before.calls.length,1);
    const after=fixture('life');await after.ready();const req=after.send(),out=after.get('Output');
    change(after);req.resolve(result);await later();assert.equal(out.children.length,0);assert.equal(after.get('Output').children.length,0);
  }
});
test('provider rejection, malformed replies and stale data keep the original report and clear confirmation',async()=>{
  for(const bad of [null,{},...['stale','limit','budget','billing','capacity','duplicate','busy','timeout','provider','disabled'].map(reason=>({unavailable:true,limit:10,remaining:1,reason})),
    {...result,remaining:-1},{...result,questions:['a',' a ']},{...result,questions:['a']},{...result,explanation:' '.repeat(10)},
    {...result,explanation:'a'.repeat(361)},{...result,questions:['a','b\nc']},'network']){
    const f=fixture();await f.ready();const txt=f.get('Preview').textContent,req=f.send();
    if(bad==='network')req.reject(Error('offline'));else req.resolve(bad);
    await later();assert.equal(f.get('Output').children.length,0);assert.equal(f.get('Preview').textContent,txt);
    assert.equal(f.calls.length,2);assert.ok(f.get('Send').disabled);assert.ok(!f.get('Confirm').checked);
  }
});
test('one date control, two local draft buttons and a local shortcut are interactive and provider text cannot add markup',async()=>{
  const f=fixture();await f.ready();const req=f.send();
  req.resolve({...result,explanation:'<img src="test">'});await later();
  assert.ok(flatten(f.get('Output')).find(n=>n.tag==='p'&&n.textContent==='<img src="test">'));
  const nodes=flatten(f.get('Output'));
  assert.ok(nodes.every(n=>!['img','script','a'].includes(n.tag)));
  assert.deepEqual(nodes.filter(n=>n.tag==='input').map(n=>n.type),['date']);
  assert.deepEqual(nodes.filter(x=>x.tag==='button').map(x=>x.textContent),['2024-03-10 초안에 추가','2024-03-10 초안에 추가','다음 기록 · 몸무게']);
  assert.equal(nodes.filter(x=>x.className==='why638').length,2);
  assert.equal(f.calls.length,2);
});

test('shifting a reading across the midnight between weeks affects only its own period',async()=>{
  const feeds=life.map(p=>p.recordDate==='2024-03-03'?{...p,recordDate:'2024-03-01'}:p);
  const f=fixture('life',-1,feeds);await f.ready();
  assert.match(f.get('Preview').textContent,/40\.3 mL .*양 기록 1일 .*양 누락 1회/);
  const call=f.send();
  assert.deepEqual(call.args[1].values,[[7,2,2,20.5,2,0],[7,1,2,40.3,1,1]]);
  call.resolve(result);await later();
});

test('top shortcut only opens and focuses the consent preview on the current comparison',async()=>{
  for(const mode of ['growth','life']){
    const f=fixture(mode),box=f.get('AI'),jump=f.body.children[0];
    assert.equal(jump.id,'careJump637');
    assert.equal(jump.attrs['aria-controls'],'careAI624');
    assert.equal(f.calls.length,0);
    jump.click();
    assert.ok(box.open&&box.scrolled&&box.children[0].focused);
    assert.equal(f.calls.length,0);
    await f.ready();
    assert.equal(f.calls.length,1);
    assert.equal(f.get('Confirm').checked,false);
    assert.equal(f.get('Send').disabled,true);
    f.paint();box.open=false;jump.click();
    assert.equal(box.open,false);
  }
  const f=fixture('life',-1,[]);
  assert.equal(f.body.children[0].id,'careReason624');
  assert.equal(f.get('AI'),undefined);
  assert.equal(f.calls.length,0);
});

test('a matching metric reopens at zero additional cost and never sends a second request',async()=>{
  for(const mode of ['growth','life']){
    const f=fixture(mode);await f.ready();f.send().resolve({...result,remaining:0});await later();
    f.toggle(false);assert.equal(f.get('Output').children.length,0);
    assert.match(f.body.children[0].textContent,/다시 보기/);
    f.paint();f.toggle(true);assert.equal(f.calls.length,2);
    assert.match(f.get('Status').textContent,/추가 차감 없음/);
    assert(!f.get('Output').hidden);f.send();assert.equal(f.calls.length,2);
  }
});
test('same date with changed revision, values, account or birth does not reuse a care explanation',async()=>{
  for(const update of [f=>f.job.revision='v2',f=>f.state.revision='fresh',f=>{f.state.nursery.owner=f.state.session.token='other';},
      f=>{f.job.birth='2024-02-19';f.birth(f.job.birth);},f=>{f.job.end='2024-03-11';f.now(f.job.end);}]){
    const f=fixture();await f.ready();f.send().resolve(result);await later();
    update(f);f.ctx.invalidateReport630();assert.equal(f.get('Output').children.length,0);
    f.paint();await f.ready();assert.equal(f.calls.length,3);assert(f.get('Output').hidden);
  }
  const latest=structuredClone(rows),f=fixture('growth',0,latest);await f.ready();
  f.send().resolve(result);await later();latest[0].value+=0.15;f.paint();await f.ready();
  assert.equal(f.calls.length,3);assert(f.get('Output').hidden);
});
