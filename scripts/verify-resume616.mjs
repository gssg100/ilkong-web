import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import vm from 'node:vm';

const moduleSource=name=>readFileSync(new URL('../src/modules/'+name+'.js',import.meta.url),'utf8');
const draft={caption:'',photoId:'',penOnly:true,pen:{letter:true,lines:['가상 메모','','']}};
function fixture({canStore=false,dirty=true,visible=['monthSheet']}={}){
  const nodes={},actions=[],timers=[],active=new Set(visible);
  const el=id=>nodes[id]??={classList:{contains:()=>!active.has(id)},querySelector:()=>null,replaceChildren(){}};
  const state={session:{user:'A',token:'first'},replyTargets:{},monthJob:{
    key:'2026-11',dirty,
    persist(){actions.push('persist');return canStore;},
    snapshot(){actions.push('snapshot');return structuredClone(draft);}
  }};
  const ctx=vm.createContext({
    state,el,document:{querySelector:()=>null},setTimeout:fn=>timers.push(fn),
    stopAutoRefresh(){},clearSession(){state.session=null;},
    resetAppStateForLogout(){ctx.resetOutbox();state.monthJob=null;},
    currentUserId:()=>state.session?.user,hide(){},show(){},cssEscape:s=>s,setLoginStatus(){},
    openMonth(...args){actions.push(args);},saveDraft(){},openComposer(){actions.push('composer');},
    draftFor:()=>'',openDiscussion(id){actions.push('discussion '+id);}
  });
  vm.runInContext(moduleSource('continuity')+'\n'+moduleSource('outbox'),ctx);
  function expire(){
    ctx.handleRequestFailure('apiSaveMonthV670','first',{code:'AUTH'});
    ctx.handleRequestFailure('apiGetImageDataV283','first',{code:'AUTH'});
    assert.equal(timers.length,1);
    timers.shift()();
    assert.equal(state.session,null);
  }
  function resume(user='A'){
    state.session={user,token:'new'};
    ctx.resumeWriting(user);
  }
  return {ctx,state,actions,expire,resume};
}
test('a device write failure on expiry recovers only in memory for one same-account login',()=>{
  const f=fixture();f.expire();
  assert.deepEqual(f.actions,['persist','snapshot']);
  assert.deepEqual(f.state.resumeWriting.draft,draft);
  f.resume();f.resume();
  assert.equal(f.state.resumeWriting,null);
  assert.deepEqual(f.actions,['persist','snapshot',['2026-11','',draft]]);
});
test('a saved or clean month only needs its month key on the next login',()=>{
  for(const dirty of [true,false]){
    const f=fixture({canStore:true,dirty});f.expire();
    assert.equal('draft' in f.state.resumeWriting,false);
    f.resume();
    assert.deepEqual(f.actions,[...(dirty?['persist']:[]),['2026-11','',undefined]]);
  }
});
test('a different login cannot see the recovery or pass it back on a later login',()=>{
  const f=fixture();f.expire();f.resume('B');
  assert.equal(f.state.resumeWriting,null);
  f.resume('A');assert.deepEqual(f.actions,['persist','snapshot']);
});
test('the explicit logout cleanup clears any in-memory retry',()=>{
  const f=fixture();f.expire();
  assert.match(moduleSource('settings'),/function resetAppStateForLogout\(\)\{[^}]*resetOutbox\(\)/);
  f.ctx.resetAppStateForLogout();f.resume();
  assert.deepEqual(f.actions,['persist','snapshot']);
});
test('a visible composer or discussion has priority over the background month',()=>{
  const a=fixture({visible:['composer','monthSheet']});a.expire();a.resume();
  assert.deepEqual(a.actions,['composer']);
  const b=fixture();b.state.discussion={id:'p'};b.expire();b.resume();
  assert.deepEqual(b.actions,['discussion p']);
  const c=fixture({visible:['bookMaker']});c.expire();c.resume();assert.deepEqual(c.actions,[]);
});
test('the real month editor restores the unsaved scene, format and separate caption together',async()=>{
  const {ctx,state,expire,resume}=fixture();
  const flush=()=>new Promise(resolve=>setImmediate(resolve));
  const requests=[];
  const node=tag=>({
    tag,value:'',children:[],classList:{toggle(){}},setAttribute(){},closest(){return this;},
    before(){},replaceChildren(...nodes){this.children=nodes;},
    append(...nodes){this.children.push(...nodes);},appendChild(n){this.append(n);},
    all(){return [this,...this.children.flatMap(n=>n.all())];},
    edit(value){this.value=value;this.oninput();}
  });
  const root=node('div'),el=ctx.el;
  const field=id=>root.all().find(n=>n.id===id||n.tag===id);
  Object.assign(ctx,{
    el:id=>id==='monthBody'?root:el(id),today:()=>'2026-12-26',
    storageGet:()=>null,storageSet:()=>false,unwrap:r=>r,openOverlaySheet(){},
    text:(node,value)=>node.textContent=value,
    reactionButton:(_,label,onclick)=>Object.assign(node('button'),{textContent:label,onclick}),
    async callApi(fn,args){requests.push([fn,...args.slice(1)]);return {entries:[]};}
  });
  ctx.document.createElement=node;
  vm.runInContext(moduleSource('duo'),ctx);
  ctx.monthNavigation=ctx.monthPhotoPicker=()=>node('div');
  state.monthJob=null;
  ctx.openMonth('2026-11');await flush();
  field('monthScene1').edit('가상 장면');
  assert.equal(field('monthLetter'),undefined);
  field('textarea').edit('별도 한마디');
  expire();
  root.replaceChildren();
  resume();await flush();
  assert.equal(field('monthScene1').value,'가상 장면');
  assert.equal(field('monthPenPreview').textContent,'가상 장면');
  assert.equal(field('textarea').value,'별도 한마디');
  assert.equal(state.monthJob.dirty,true);
  assert.deepEqual(requests,[['apiMonthV670','2026-11'],['apiMonthV670','2026-11']]);
});
