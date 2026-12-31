import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
const source=file=>readFileSync(new URL('../src/'+file,import.meta.url),'utf8');
const app=source('app.js');
const fn=name=>app.match(new RegExp('function '+name+'\\([^)]*\\)\\s*\\{[\\s\\S]+?\\n      \\}'))[0];
const widgetCode=['calendarDay','afterBirth642','pushWidgetState','pregnancyLabelFor'].map(fn).join('\n');

function widget(pregnancy,phase){
  const packets=[];
  const ctx=vm.createContext({
    window:{IlkongWidget:{update:s=>packets.push(JSON.parse(s))}},
    today:()=> '2024-03-01',el:id=>({textContent:id}),
    state:{session:{},home:{app:{pregnancy,phase}}}
  });
  vm.runInContext(widgetCode,ctx);
  return {ctx,packets,send:()=>{ctx.pushWidgetState();return packets.at(-1);}};
}
test('born widget preserves day-zero and leap-day age instead of showing a pregnancy countdown',()=>{
  for(const [birthDate,days] of [['2024-03-01',0],['2024-02-29',1],['2024-02-01',29]]){
    const {send,ctx}=widget({born:true,birthDate,valid:true,week:0,day:0,dday:-days});
    const row=send();
    assert.deepEqual([row.week,row.day,row.dday],[-1,-1,-9999]);
    assert.equal(row.line1,'일콩 생후 '+days+'일');
    assert.ok(row.line2.includes(ctx.today()));
    for(const d of ['2024-03-01','2024-02-15'])assert.equal(ctx.pregnancyLabelFor(d),d);
  }
});
test('missing, invalid or future birth dates suppress both gestational age and unsupported age claims',()=>{
  for(const p of [{phase:'BORN'},{birthDate:'2024-02-31'},{birthDate:'2024-03-03'},{birthDate:'2024-03-01',valid:false}]){
    const {send,ctx}=widget({...p,week:0,day:0},'BORN');
    const row=send();
    assert.equal(row.week,-1);
    assert.match(row.line1,/출생일 확인/);
    assert.equal(ctx.pregnancyLabelFor(ctx.today()),ctx.today());
  }
});
test('prenatal dates use calendar days and keep the original widget fields, skipping inactive sessions',()=>{
  const {ctx,send,packets}=widget({phase:'PREGNANT',week:32,day:0,dday:56});
  const row=send();
  assert.deepEqual([row.line1,row.line2,row.week,row.day,row.dday],['pregnancyText','ddayText',32,0,56]);
  assert.equal(ctx.pregnancyLabelFor(ctx.today()),'32주 0일');
  assert.equal(ctx.pregnancyLabelFor('2024-02-29'),'31주 6일');
  assert.equal(ctx.pregnancyLabelFor('2024-02-31'),'2024-02-31');
  ctx.state.logoutBusy=true;send();
  ctx.state.logoutBusy=false;ctx.state.session=null;send();
  assert.equal(packets.length,1);
});
test('legacy Android settings show only supported switches and keep saved web choices intact',async()=>{
  const nodes={},store=new Map(),writes=[];
  const el=id=>nodes[id]??={parentElement:{},classList:{toggle(){}},checked:false};
  const ctx=vm.createContext({
    state:{session:{token:'fixture'}},window:{IlkongNotify:{setPrefs:s=>writes.push(JSON.parse(s))}},
    storageGet:k=>store.get(k),storageSet:(k,v)=>{store.set(k,v);return true;},storageRemove:k=>store.delete(k),
    el,text:(o,v)=>o.textContent=v,hide:o=>o.hidden=true,currentUserId:()=> 'fixture',
    NOTIFY_KEY:'local',document:{querySelectorAll:()=>[]}
  });
  vm.runInContext(source('modules/push.js')+'\n'+['notifyPrefs','saveNotifyPrefs','renderNotifySettings'].map(fn).join('\n'),ctx);
  const original={post:true,comment:true,care:false,handover:false,reaction:true,quiet:true,hidePreview:true};
  store.set('local_fixture',JSON.stringify(original));
  ctx.renderNotifySettings();
  for(const name of ['Care','Handover','Reaction','HidePreview'])assert.equal(el('notify'+name).parentElement.hidden,true);
  for(const name of ['Post','Comment','Quiet'])assert.ok(!el('notify'+name).parentElement.hidden);
  assert.ok(el('previewNote').hidden);
  assert.match(el('notifyStatus').textContent,/공감은 댓글 설정/);
  el('notifyComment').checked=false;
  await ctx.collectNotifyPrefs();
  assert.deepEqual(JSON.parse(store.get('local_fixture')),{...original,comment:false});
  assert.deepEqual(writes.at(-1),{...original,comment:false});
  ctx.window.IlkongNotify.setPrefs=()=>{throw Error('fixture');};
  await ctx.collectNotifyPrefs();
  assert.equal(ctx.state.pushLocalError,true);
});
