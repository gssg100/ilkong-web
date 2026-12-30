// No network, production records, persistent storage or real timers are used here.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';

function methods(file,names){
  const src=readFileSync(new URL('../src/'+file+'.js',import.meta.url),'utf8').replace(/\r\n/g,'\n');
  return names.split(' ').map(name=>{
    const start=src.indexOf('function '+name+'(');
    assert.ok(start>=0,name);
    const indent=src.slice(src.lastIndexOf('\n',start-1)+1,start);
    const header=src.slice(start,src.indexOf('\n',start));
    if(header.endsWith('}'))return header;
    const closing='\n'+indent+'}',end=src.indexOf(closing,start);
    assert.ok(end>start,name);
    return src.slice(start,end+closing.length);
  }).join('\n');
}
const code=[
  methods('app','enterAppImmediately checkForUpdates'),
  methods('modules/home','refreshHomeAgenda'),
  methods('modules/preparation','loadPreparationPlan'),
  methods('modules/experience','latestCareEntry fetchCareType updateCareHome'),
  methods('modules/duo','duoNode duoButton openShift'),
  methods('modules/stickers','newsPreview'),
  methods('modules/newposts','newPosts holdFeed loadNewPostPhoto paintNewPosts'),
  methods('modules/conversation','openDiscussion'),
  methods('modules/pwa','onWebReturn scheduleReturnCheck'),
].join('\n');
const tick=()=>new Promise(r=>setImmediate(r));
function node(){
  return {
    textContent:'',hidden:true,children:[],dataset:{},classList:{contains(){return true;},toggle(){}},
    append(...items){items.forEach(item=>this.appendChild(item));},
    appendChild(item){item.parent=this;this.children.push(item);return item;},
    replaceChildren(...items){this.children=[];this.append(...items);},
    replaceWith(n){n.parent=this.parent;this.parent.children[this.parent.children.indexOf(this)]=n;},
    remove(){if(this.parent)this.parent.children=this.parent.children.filter(i=>i!==this);},
    setAttribute(){},focus(){},querySelector(q){return q==='.photos'?null:node();},
  };
}
const content=n=>[n.textContent,...n.children.map(content)].join(' ');
const plan=v=>({plan:{version:v,data:{tasks:[]}}});
function fixture(){
  let now=100000;
  const state={session:{token:'a'},revision:'v1',home:{app:{pregnancy:{phase:'BORN'}}},news:[],lastRefreshAt:0,openComments:{}};
  const nodes={},calls=[],timers=new Map(),marked=[],empty=[];
  const el=id=>nodes[id]??=node();
  el('shiftSheet').classList.contains=()=>false;
  function invoke(name){
    let resolve,reject;
    const promise=new Promise((r,j)=>{resolve=r;reject=j;});
    calls.push({name,resolve,reject});
    return promise;
  }
  const c=vm.createContext({
    window:{scrollY:0},document:{createElement:node},navigator:{onLine:true},el,state,
    Date:{now:()=>now,parse:Date.parse},setTimeout(fn,ms){timers.set(ms,fn);return ms;},clearTimeout(ms){timers.delete(ms);},
    hide(){},show(){},refreshNewsBadge635(){},renderSessionInfo(){},activateTab(){},renderHomeSummary(){},renderHomeRecord(){},
    scheduleCareFlush(){},startAutoRefresh(){},renderHomeAgenda(){},errorMessage:()=> 'error',
    preparationState:{owner:'a',planSeq:0},preparationOwner:()=>state.session.token,
    callApi:invoke,pagedRequest:invoke,unwrap:v=>v,currentUserId:()=> 'a',today:()=> '2026-12-25',
    careNow:()=> '10:00',openOverlaySheet(){},reactionButton:(_,label,fn)=>Object.assign(node(),{textContent:label,onclick:fn}),
    text(n,label){n.textContent=label;},syncEmptyCare:v=>empty.push(v),
    discussionNotice(){},findPost:()=>null,observeImage(){},postCard:node,
    reconcileThread(){},paintNewsSummary(){},markPostsSeen:ids=>marked.push(...ids),
    shouldPauseAutoRefresh:()=>false,newsPage:()=>null,refreshDateContext(){},feedInputIsActive:()=>false,
    refreshNews(){state.newsJob={};invoke('news');},refreshHome(){c.refreshNews(true);},syncRecords(){},AUTO_REFRESH_MS:30000,
  });
  vm.runInContext(code,c);
  const all=name=>calls.filter(x=>x.name===name);
  return {c,el,state,marked,empty,all,timers,advance:ms=>{now+=ms;},plans:()=>all('apiGetPreparationPlanV500'),search:()=>all('search_posts')};
}
test('agenda starts with the first known revision, joins matching loads and retries on request',async()=>{
  const f=fixture(),{c}=f;
  c.enterAppImmediately({});
  assert.equal(f.plans().length,0);
  const first=c.refreshHomeAgenda();
  assert.equal(c.refreshHomeAgenda(),first);
  f.plans()[0].resolve(plan(1));await first;
  c.refreshHomeAgenda();assert.equal(f.plans().length,1);
  const forced=c.refreshHomeAgenda(true);f.plans()[1].reject(Error());await forced;
  assert.ok(c.preparationState.planError);
  const retry=c.refreshHomeAgenda(true);f.plans()[2].resolve(plan(2));await retry;
  assert.equal(c.preparationState.plan.version,2);
  assert.equal(c.preparationState.planError,'');
});
test('a newer home revision while the snapshot agenda loads is checked once, unless the session changed',async()=>{
  for(const switched of [true,false]){
    const f=fixture(),{c,state}=f;
    const first=c.refreshHomeAgenda();state.revision='v2';
    const pending=[c.refreshHomeAgenda(),c.refreshHomeAgenda()];
    if(switched)state.session={token:'b'};
    f.plans()[0].resolve(plan(1));await first;await tick();
    assert.equal(f.plans().length,switched?1:2);
    if(!switched)f.plans()[1].resolve(plan(2));
    await Promise.all(pending);
    assert.equal(c.preparationState.plan?.version,switched?undefined:2);
  }
});
test('shift joins home searches and pending agenda, presenting entries before the handover arrives',async()=>{
  const f=fixture(),{c,el}=f;
  c.refreshHomeAgenda();const initial=c.updateCareHome(true);
  const pending=c.openShift();
  assert.equal(f.plans().length,1);assert.equal(f.search().length,3);
  const post={title:'[육아] 수유',recordDate:'2026-12-25',body:'09:20 sample',id:'p'};
  f.search()[0].resolve({posts:[post]});await tick();
  assert.match(content(el('shiftBody')),/09:20/);
  assert.match(content(el('shiftBody')),/메모 확인 중/);
  f.search()[1].resolve({posts:[]});f.search()[2].resolve({posts:[]});await initial;
  f.plans()[0].resolve(plan(1));await tick();
  assert.match(content(el('shiftBody')),/남은 일이 없어/);
  f.all('apiFamilyActivityV630')[0].reject(Error());await pending;
  assert.match(content(el('shiftBody')),/메모 확인 실패/);
  assert.match(content(el('shiftBody')),/40분 전/);
  assert.deepEqual(f.empty,[false,false]);
});
test('shift reuses only recent successful care in the same account, date and revision',async()=>{
  for(const kind of ['same','retry','older','revision','account','failed','day']){
    const f=fixture(),{c,state}=f;
    const p=c.updateCareHome(true);
    f.search().forEach((q,i)=>kind==='failed'&&i===0?q.reject(Error()):q.resolve({posts:[]}));
    await p;assert.equal(f.empty.at(-1),kind!=='failed');
    if(kind==='revision')state.revision='v2';
    if(kind==='account')state.session={token:'b'};
    if(kind==='day')c.today=()=> '2026-12-26';
    if(kind==='older')f.advance(10000);
    c.openShift('',kind==='retry');
    assert.equal(f.search().length,kind==='same'?3:6,kind);
  }
});
test('late care data from another session never repaints the active home or shift',async()=>{
  const f=fixture(),{c,state,el}=f;
  const p=c.updateCareHome(true),s=c.openShift();
  state.session={token:'b'};state.careHome=null;
  f.search().forEach(q=>q.resolve({posts:[]}));
  f.all('apiFamilyActivityV630')[0].resolve({events:[]});f.plans()[0].resolve(plan(1));
  await Promise.all([p,s]);
  assert.equal(el('careLastRows').children.length,0);
  assert.doesNotMatch(content(el('shiftBody')),/기록 없음|메모가 없어/);
});
test('photo card shares its request only on an immediate tap and never marks a preview as opened',async()=>{
  for(const kind of ['pending','loaded','expired','revision','logout','feed','manual','failed']){
    const f=fixture(),{c,el,state}=f;
    state.news=[{postId:'photo',type:'post',isNew:true,photos:1}];
    const data={post:{id:'photo',images:[{id:'img'}]}};
    c.paintNewPosts();
    const req=()=>f.all('apiConversationV630');
    if(kind==='failed')req()[0].reject(Error());
    else if(kind!=='pending')req()[0].resolve(data);
    await tick();assert.deepEqual(f.marked,[]);
    if(kind==='expired')f.advance(2000);
    if(kind==='revision')state.revision='v2';
    if(kind==='logout')state.session={token:'b'};
    if(kind==='feed')state.newsJob={};
    if(kind==='manual')c.openDiscussion('photo');
    else el('openNewPost').onclick();
    assert.equal(req().length,['pending','loaded'].includes(kind)?1:2,kind);
    req().at(-1).resolve(data);await tick();
    assert.deepEqual(f.marked,['photo'],kind);
  }
});
test('a visibility return checks news once whether updates changed, stayed current, or failed',async()=>{
  for(const kind of ['changed','same','failed','manual','switched','slow']){
    const f=fixture(),{c,state,timers,all}=f;
    c.onWebReturn(true);c.scheduleReturnCheck();
    assert.equal(all('news').length,0);
    timers.get(250)();
    if(kind==='manual')c.refreshNews(true);
    if(kind==='switched')state.session={token:'b'};
    if(kind==='slow'){timers.get(1200)();assert.equal(all('news').length,1);}
    const check=all('apiCheckUpdatesV240')[0];
    if(kind==='failed')check.reject(Error());else check.resolve({changed:kind==='changed',revision:'v2'});
    await tick();
    assert.equal(all('news').length,kind==='switched'?0:1,kind);
    if(kind==='switched')assert.equal(state.revision,'v1');
  }
});
test('discussion, manual foreground and recent returns do not wait on home revision',()=>{
  const f=fixture(),{c,state}=f;
  let discussions=0;c.refreshDiscussion=()=>discussions++;state.discussion={};
  c.onWebReturn(true);assert.equal(discussions,1);
  state.discussion=null;c.onWebReturn();state.lastRefreshAt=c.Date.now();c.onWebReturn(true);
  assert.equal(f.all('news').length,2);
});
