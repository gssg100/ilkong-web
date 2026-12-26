import assert from 'node:assert/strict';
import {test} from 'node:test';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';

const src=readFileSync(new URL('../src/modules/expenses.js',import.meta.url),'utf8');
const key='2026-12',now='2026-12-26',uid='8c823414-3132-4521-8d90-02c242f69f98';
const draft=extra=>({id:uid,kind:'purchase',day:now,payer:'JISU',label:'테스트',amount:'12,300',pct:'60',source:'',prep:'',...extra});
const month=extra=>({month:key,gross:180000,refunded:20000,net:160000,
  jisuPaid:120000,hakongPaid:40000,jisuShare:80000,hakongShare:80000,jisuSent:0,hakongSent:0,toJisu:40000,priorToJisu:0,
  entries:[],refundable:[{id:'old',day:'2026-11-30',label:'테스트',remaining:10000,payer:'JISU'}],prepItems:[{id:'item',amount:88000,label:'가상 품목'}],...extra});
const plain=x=>JSON.parse(JSON.stringify(x));
const tick=()=>new Promise(resolve=>setImmediate(resolve));
function node(tag,label='',className=''){
  const classes=new Set(className.split(' '));
  return {tag,textContent:label,className,children:[],value:'',parentNode:null,inert:false,
    classList:{toggle(k,v){if(v)classes.add(k);else classes.delete(k);},contains:k=>classes.has(k),add:k=>classes.add(k)},
    add(n){this.append(n);},appendChild(n){this.append(n);return n;},
    append(...items){for(const n of items){n.parentNode=this;this.children.push(n);}},
    replaceChildren(...items){this.children=[];this.append(...items);},
    flat(){return [this,...this.children.flatMap(x=>x.flat())];},
    closest(){return {};},querySelectorAll(){return [];},querySelector(){return node('div');},
    focus(){},scrollIntoView(){},setAttribute(k,v){this[k]=v;}};
}
function world(){
  const root=node('div'),sheet=node('div'),store=new Map(),calls=[];
  const state={session:{token:'test-a',user:'JISU'}};
  const el=k=>k==='expenseBody'?root:k==='expenseSheet'?sheet:root.flat().find(n=>n.id===k);
  const c=vm.createContext({
    state,el,uuid:()=>uid,today:()=>now,calendarDay:d=>{
      const n=Date.parse(d);return Number.isFinite(n)&&new Date(n).toISOString().slice(0,10)===d?n:NaN;},
    currentUserId:()=>state.session.user,duoNode:node,duoButton:(label,onclick,cls)=>Object.assign(node('button',label,cls),{onclick}),
    monthNavigation:(key,now,go)=>Object.assign(node('nav'),{go}),Option:function(name,value){return Object.assign(node('option',name),{value});},
    hide(){},toast(){},openOverlaySheet(){},closeOverlaySheet(){},text:(n,s)=>n.textContent=s,confirm:()=>true,
    askDraftExit:(id,label,keep,discard,finish)=>{if(keep())finish();},
    storageGet:k=>store.get(k),canWrite:true,storageSet(k,v){if(!c.canWrite)return false;store.set(k,v);return true;},
    removeDeviceDraft:k=>store.delete(k),unwrap:x=>x,errorMessage:e=>e.message,
    callApi(name,args){return new Promise((resolve,reject)=>calls.push({name,args,resolve,reject}));}
  });
  vm.runInContext(src,c);
  function fill(id,value){
    const n=el('expense'+id);assert(n,id);n.value=value;(n.oninput||n.onchange)();
  }
  const click=id=>el('expense'+id).onclick();
  async function open(row=month()){
    c.openExpenses(row.month);
    calls.at(-1).resolve(row);await tick();
  }
  function enter(){
    click('Add');fill('Payer','JISU');fill('Label','가상 결제');fill('Amount','120000');fill('Pct','50');
  }
  return {c,state,root,store,el,fill,click,calls,open,enter};
}
test('ledger totals distinguish payments from transfers, including negative refund-only months',()=>{
  const {c}=world();
  assert(c.expenseBalanceValid(month(),key));
  assert.equal(c.expenseDirection(40000),'하콩 → 지수  40,000원');
  assert.equal(c.expenseDirection(-15000),'지수 → 하콩  15,000원');
  assert(c.expenseBalanceValid(month({hakongSent:40000,toJisu:0}),key));
  assert(c.expenseBalanceValid(month({jisuSent:10000,toJisu:50000}),key));
  assert(c.expenseBalanceValid(month({gross:0,refunded:50,net:-50,jisuPaid:0,hakongPaid:-50,jisuShare:-25,hakongShare:-25,toJisu:25}),key));
  for(const row of [null,{},month({refunded:-123}),month({jisuPaid:NaN}),month({gross:1.5}),month({month:'2026-11'}),month({toJisu:0}),month({entries:null})])assert(!c.expenseBalanceValid(row,key));
});
test('a later payment cancels the prior balance without reversing who owes money',async()=>{
  const {el,open,c}=world();
  const paid=month({priorToJisu:60000,hakongSent:100000,toJisu:-60000});
  await open(paid);
  assert.equal(el('expenseBalance').textContent,'남은 정산금 없음');
  assert(el('expenseSummary').flat().some(n=>n.textContent.includes('60,000원 줄었어')));
  assert(!c.expenseBalanceValid({...paid,priorToJisu:null},key));
  assert(!c.expenseBalanceValid(month({priorToJisu:Number.MAX_SAFE_INTEGER}),key));
  await open({...paid,priorToJisu:80000});
  assert.equal(el('expenseBalance').textContent,'하콩 → 지수  20,000원');
  await open({...paid,priorToJisu:40000});
  assert(el('expenseSummary').flat().some(n=>n.textContent.includes('정산 방향이 바뀌었어')));
  assert.equal(el('expenseBalance').textContent,'지수 → 하콩  20,000원');
});
test('won and percent are whole, exact and explicitly chosen, not guessed',()=>{
  const {c}=world();
  const result=c.expensePayload(draft(),key,month());
  assert.deepEqual(plain(result),{action:'add',id:uid,kind:'purchase',day:now,payer:'JISU',label:'테스트',amount:12300,jisuPct:60});
  assert.equal(c.expensePayload(draft({pct:'0'}),key,month()).jisuPct,0);
  assert.equal(c.expensePayload(draft({amount:'999,999,999',pct:'100'}),key,month()).amount,999999999);
  for(const amount of ['','1.1','0','3,00','98,','1e3','1000000000','000','1,01,200','-500','+500'])assert.throws(()=>c.expensePayload(draft({amount}),key,month()));
  for(const pct of ['',' ','1.5','101','-1'])assert.throws(()=>c.expensePayload(draft({pct}),key,month()));
  for(const day of ['2026-12-27','2026-11-30','2026-12-32',''])assert.throws(()=>c.expensePayload(draft({day}),key,month()));
});
test('refund links its original payment, limits remaining amount, and uses the actual recipient',()=>{
  const {c}=world();
  const pay=extra=>c.expensePayload(draft({kind:'refund',source:'old',amount:'10000',payer:'HAKONG',...extra}),key,month());
  assert.deepEqual(plain(pay()),{action:'add',id:uid,kind:'refund',purchaseId:'old',amount:10000,payer:'HAKONG',day:now});
  assert.throws(()=>pay({amount:'10001'}));assert.throws(()=>pay({source:'missing'}));
  const transfer=c.expensePayload(draft({kind:'transfer',label:'',payer:'HAKONG'}),key,month());
  assert.equal(transfer.payer,'HAKONG');assert(!('jisuPct' in transfer));
});
test('a preparation record is only linked by choice and cannot be reused when absent',async()=>{
  const {el,fill,open,calls,click,c}=world();
  await open();click('Add');assert.equal(el('expenseAmount').value,'');assert.equal(calls.length,1);
  fill('Prep','item');assert.equal(el('expenseAmount').value,'88000');assert.equal(el('expenseLabel').value,'가상 품목');
  fill('Payer','JISU');fill('Pct','50');click('Save');
  assert.equal(calls[1].args[1].prepItemId,'item');
  assert.throws(()=>c.expensePayload(draft({prep:'item'}),key,month({prepItems:[]})));
});
test('no duplicate send, lost response freezes the request and retries the same ID',async()=>{
  const {c,state,store,open,calls,click,el,enter}=world();
  await open();enter();click('Save');click('Save');c.closeExpenses();c.refreshExpenses();
  assert.equal(calls.length,2);assert.equal(calls[1].name,'apiExpenseChangeV618');
  calls[1].reject(Error('timeout'));await tick();
  assert.equal(el('expenseAmount').disabled,true);assert(state.expenseJob.dirty);
  assert(JSON.parse(store.get(state.expenseJob.storage)).pending);
  click('Save');assert.deepEqual(plain(calls[2].args),plain(calls[1].args));
  calls[2].resolve({saved:true,id:uid,month:key,reused:true});await tick();
  assert.equal(store.size,0);assert.equal(calls[3].name,'apiExpenseMonthV618');
});
test('server validation leaves draft editable, malformed or stale totals are never presented',async()=>{
  const {c,open,enter,click,el,calls}=world();
  await open();enter();click('Save');calls[1].reject(Object.assign(Error('changed'),{code:'CONFLICT'}));await tick();
  assert.equal(el('expenseAmount').disabled,false);assert.equal(el('expenseAmount').value,'120000');
  c.refreshExpenses();calls[2].resolve(month({toJisu:100}));await tick();assert(!el('expenseBalance'));
  c.refreshExpenses();calls[3].resolve(month());await tick();assert.equal(el('expenseLabel').value,'가상 결제');
});
test('draft belongs to one account and month, and navigation respects storage failure',async()=>{
  const {c,state,open,enter,el,calls,root,store}=world();
  await open();c.canWrite=false;enter();const recovery=state.expenseJob.snapshot();
  root.children[0].go('2026-11');c.closeExpenses();assert.equal(calls.length,1);assert.equal(store.size,0);
  c.resetExpenses();c.openExpenses(key,'',recovery);calls[1].resolve(month());await tick();
  assert.equal(el('expenseLabel').value,'가상 결제');
  c.canWrite=true;c.closeExpenses();assert(store.has('ilkong_expense_draft_JISU_2026-12'));
  state.session={token:'test-b',user:'HAKONG'};await open();assert(!el('expenseLabel'));
  state.session={token:'test-c',user:'JISU'};await open(month({month:'2026-11'}));assert(!el('expenseLabel'));
  await open();assert.equal(el('expenseLabel').value,'가상 결제');
});
test('void button appears solely on own entries and requires confirmation',async()=>{
  const {root,c,open,calls}=world();
  const row={kind:'purchase',id:uid,day:now,payer:'HAKONG',label:'sample',amount:10,jisuPct:0};
  await open(month({entries:[{...row,authorId:'HAKONG'},{...row,id:'own',authorId:'JISU'}]}));
  const buttons=root.flat().filter(n=>n.className.includes('expense-void'));assert.equal(buttons.length,1);
  c.confirm=()=>false;buttons[0].onclick();assert.equal(calls.length,1);
  c.confirm=()=>true;buttons[0].onclick();assert.deepEqual(plain(calls[1].args[1]),{action:'void',id:'own'});
});
test('slow earlier month and post-logout response cannot repopulate private details',async()=>{
  const {c,el,calls}=world();
  c.openExpenses('2026-11');c.openExpenses(key);
  calls[1].resolve(month());await tick();
  calls[0].resolve(month({month:'2026-11',hakongSent:40000,toJisu:0}));await tick();
  assert.equal(el('expenseBalance').textContent,'하콩 → 지수  40,000원');
  c.refreshExpenses();c.resetExpenses();calls[2].resolve(month());await tick();
  assert(!el('expenseBalance'));
});
