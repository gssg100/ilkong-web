// 상대의 새 글 카드, 본 표시, 홈에서 사진 남기기, 메뉴 정리를 가상 화면에서 검사한다.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import vm from 'node:vm';
const read=file=>readFileSync(new URL('../src/'+file,import.meta.url),'utf8').replace(/\r\n/g,'\n');
const module=read('modules/newposts.js'),app=read('app.js'),template=read('index.template.html'),conversation=read('modules/conversation.js');
const tick=()=>new Promise(r=>setImmediate(r));
function node(){
  return {dataset:{},children:[],hidden:true,textContent:'',attributes:{},classList:{toggle:null},
    append(...c){this.children.push(...c);},replaceChildren(...c){this.children=c;},setAttribute(k,v){this.attributes[k]=v;}};
}
function fixture(news,over={}){
  const nodes={},calls=[],opened=[];let now=1e6,clicks=0,composer=0,added=[];
  const el=id=>{if(!nodes[id]){const n=nodes[id]=node();n.classList={toggle:(_,on)=>{n.hidden=on;},contains:()=>n.hidden,add(){n.hidden=true;}};n.querySelectorAll=()=>[];n.querySelector=()=>over.card||null;n.click=()=>clicks++;}return nodes[id];};
  const c=vm.createContext({state:{session:{token:'t'},news,...over.state},el,text:(n,v)=>{n.textContent=String(v??'');},hide:n=>{n.hidden=true;},
    window:{scrollY:0},navigator:{onLine:over.online!==false},innerHeight:800,
    document:{hidden:false,createElement:node,querySelector:()=>null,elementFromPoint:()=>'x'},Date:{now:()=>now},requestAnimationFrame:f=>f(),
    findPost:id=>(over.posts||[]).find(p=>p.id===id),observeImage:(id,box)=>{box.image=id;},shortDateTime:()=>'09:20',openDiscussion:id=>opened.push(id),
    callApi:(name,args)=>{calls.push([name,...args]);return over.fail&&over.fail()?Promise.reject(Error('x')):Promise.resolve({ok:1});},unwrap:v=>v,
    paintNewsSummary(){c.paintNewPosts();},overlayOpen:()=>!!c.overlay,cssEscape:v=>v,composerDraftLocked:()=>false,
    openHomeComposer:()=>composer++,openComposer:()=>{composer++;el('composer').hidden=false;},addFiles:f=>added.push(...f)});
  vm.runInContext(read('modules/stickers.js')+module,c);
  return {c,el,calls,opened,later:ms=>{now+=ms;},get clicks(){return clicks;},get composer(){return composer;},added};
}
const fresh=(id,extra={})=>({type:'post',postId:id,title:'새 기록',preview:id+' 글',authorName:'하콩',createdAt:1,isNew:true,...extra});

test('the newest unseen record is on the home card, with its first photo, and opens on tap',()=>{
  const f=fixture([fresh('a',{title:'사진 2장',photos:2}),fresh('b'),{...fresh('c'),isNew:false}],{posts:[{id:'a',images:[{id:'i1'},{id:'i2'}]}]});
  f.c.paintNewPosts();
  assert.equal(f.el('partnerNew').hidden,false);
  const [photo,words]=f.el('openNewPost').children;
  assert.equal(photo.image,'i1');assert.equal(words.children[0].textContent,'하콩의 새 글 · 사진 2장 · 09:20');assert.equal(words.children[1].textContent,'a 글');
  assert.equal(f.el('allNewPosts').textContent,'새 글 2개 모두 보기 ›');
  f.el('openNewPost').onclick();assert.deepEqual(f.opened,['a']);
});
test('the home card reads the post label while keeping the full post token for later',()=>{
  const n=fresh('a',{preview:'앞 \u2063[푹 자]\u2063 뒤'}),f=fixture([n]);
  const before=JSON.stringify(n);
  f.c.paintNewPosts();
  assert.equal(f.el('openNewPost').children[0].children[1].textContent,'앞 [푹 자] 뒤');
  assert.equal(JSON.stringify(n),before);
});
test('nothing new shows no card, and an old server without the mark changes nothing',()=>{
  const f=fixture([{...fresh('a'),isNew:undefined}]);f.c.paintNewPosts();
  assert.equal(f.el('partnerNew').hidden,true);f.c.markPostsSeen(['a']);assert.equal(f.calls.length,0);
});
function delayed(){
  let resolve,reject;
  const promise=new Promise((yes,no)=>{resolve=yes;reject=no;});
  return {promise,resolve,reject};
}
function discussionFixture(){
  const f=fixture(null),{c,el}=f,news=delayed(),post=delayed(),marks=[];
  const control={remove(){},focus(){},setAttribute(){},querySelector(){return control;}};
  el('discussion').querySelector=()=>control;el('closeDiscussion').focus=()=>{};
  Object.assign(c,{discussionNotice(){},show(){},findPost(){},postCard(){return {querySelector:key=>key==='.photos'?null:control};},
    reconcileThread(){},updateCareUnread(){},callApi(name,args){
      if(name==='apiSeePostsV680'){marks.push([...args[1]]);return Promise.resolve({});}
      if(name==='apiFamilyActivityV630')return news.promise;
      if(name==='apiConversationV630')return post.promise;
      throw Error(name);
    }});
  Object.assign(c.state,{openComments:{},pins:[]});
  for(const name of ['refreshNews','openDiscussion']){
    const start=conversation.indexOf('      function '+name+'(');
    vm.runInContext(conversation.slice(start,conversation.indexOf('\n      }',start)+8),c);
  }
  c.refreshNews(true);c.openDiscussion('p');
  return {...f,marks,news,post};
}
for(const first of ['post','news']){
  test('opening from a notification marks only the opened post when '+first+' arrives first',async()=>{
    const f=discussionFixture();
    const jobs={post:()=>f.post.resolve({post:{id:'p',comments:[]}}),news:()=>f.news.resolve({events:[fresh('p'),fresh('q')]})};
    jobs[first]();await tick();
    jobs[first==='post'?'news':'post']();await tick();
    assert.equal(f.el('discussionBody').children.length,1);
    assert.deepEqual(f.marks,[['p']]);
    assert.deepEqual(Array.from(f.c.newPosts(),n=>n.postId),['q']);
    f.c.applySeenPosts([fresh('p')]);f.c.flushSeenPosts();assert.equal(f.marks.length,1);
  });
}
test('closing before loading, an older event or another account cannot mark a post',async()=>{
  for(const kind of ['closed','old','switched']){
    const f=discussionFixture();
    if(kind==='closed')f.c.state.discussion=null;
    f.post.resolve({post:{id:'p',comments:[]}});await tick();
    if(kind==='switched'){f.c.resetNewPosts();f.c.state.session={token:'second'};}
    f.news.resolve({events:[fresh('p',{isNew:kind!=='old'})]});await tick();
    if(kind==='switched')assert.equal(f.c.applySeenPosts([fresh('p')])[0].isNew,true);
    f.c.flushSeenPosts();assert.equal(f.marks.length,0);
  }
});
test('a photo answer already loaded uses its first image without fetching the post again',()=>{
  const f=fixture([fresh('a',{type:'answer',photos:2})],{posts:[{id:'a',images:[{id:'i1'},{id:'i2'}]}]});
  f.c.paintNewPosts();assert.equal(f.el('openNewPost').children[0].image,'i1');assert.equal(f.calls.length,0);
});
for(const type of ['post','answer']){
  test(type+' outside the loaded page fetches just the visible preview and stays new',async()=>{
    const f=fixture([fresh('a',{type,photos:2}),fresh('b',{photos:1})]),calls=[];
    f.c.callApi=async(name,args)=>{calls.push([name,args[1]]);return {post:{id:'a',images:[{id:'first'},{id:'second'}]}};};
    f.c.paintNewPosts();f.c.paintNewPosts();await tick();
    assert.deepEqual(calls,[['apiConversationV630','a']]);
    assert.equal(f.el('openNewPost').children[0].image,'first');assert.equal(f.c.newPosts().length,2);
    assert.equal(f.c.state.discussion,undefined);
  });
}
test('an old preview cannot overwrite another card or appear after logout',async()=>{
  for(const action of ['next','logout','wrong-id']){
    const f=fixture([fresh('a',{photos:1})]),wait=delayed(),observed=[];
    f.c.observeImage=id=>observed.push(id);
    f.c.callApi=()=>wait.promise;f.c.paintNewPosts();
    if(action==='next'){f.c.state.news=[fresh('b')];f.c.paintNewPosts();}
    if(action==='logout'){f.c.resetNewPosts();f.c.state.session=null;}
    wait.resolve({post:{id:action==='wrong-id'?'b':'a',images:[{id:'stale'}]}});await tick();
    assert.deepEqual(observed,[]);
    if(action==='logout')assert.equal(f.el('openNewPost').children.length,0);
  }
});
test('a preview fetch failure keeps the text and a later refresh can retry',async()=>{
  const f=fixture([fresh('a',{photos:1})]);let tries=0;
  f.c.callApi=async()=>{if(!tries++)throw Error('offline');return {post:{id:'a',images:[{id:'retry'}]}};};
  f.c.paintNewPosts();await tick();
  assert.equal(f.el('partnerNew').hidden,false);assert.equal(f.c.newPosts().length,1);
  f.el('openNewPost').onclick();assert.deepEqual(f.opened,['a']);
  f.c.paintNewPosts();await tick();assert.equal(f.el('openNewPost').children[0].image,'retry');
});
test('opening a record marks it once and an older server answer does not bring it back',async()=>{
  const f=fixture([fresh('a'),fresh('b')]);
  f.c.markPostsSeen(['a']);f.c.markPostsSeen(['a','unknown']);await tick();
  assert.deepEqual(f.calls.map(c=>[c[0],[...c[2]]]),[['apiSeePostsV680',['a']]]);
  assert.deepEqual([...f.c.applySeenPosts([fresh('a'),fresh('b')])].map(n=>n.isNew),[false,true]);
  assert.equal(f.el('openNewPost').children[0].children[1].textContent,'b 글');
});
test('a failed mark is sent again later, not in a tight loop, and never while offline',async()=>{
  let fail=true;const f=fixture([fresh('a')],{fail:()=>fail});
  f.c.markPostsSeen(['a']);await tick();await tick();
  f.c.watchNewPosts();assert.equal(f.calls.length,1);
  fail=false;f.later(16000);f.c.watchNewPosts();await tick();await tick();assert.equal(f.calls.length,2);
  f.later(60000);f.c.watchNewPosts();assert.equal(f.calls.length,2);
  const off=fixture([fresh('a')],{online:false});off.c.markPostsSeen(['a']);assert.equal(off.calls.length,0);
  off.c.navigator.onLine=true;off.c.watchNewPosts();assert.equal(off.calls.length,1);
});
test('a record in the list counts as read only after it stays on screen',()=>{
  let rect={top:100,bottom:500,left:0,width:300,height:400};
  const f=fixture([fresh('a')],{card:{getBoundingClientRect:()=>rect,contains:()=>true}});
  const run=n=>{for(let i=0;i<n;i++){f.c.watchNewPosts();f.later(500);}};
  run(3);assert.equal(f.calls.length,0);
  rect={...rect,top:900,bottom:1300};run(1);rect={...rect,top:100,bottom:500};run(3);assert.equal(f.calls.length,0,'passing by restarts the wait');
  f.c.overlay=true;run(6);assert.equal(f.calls.length,0,'covered by another screen');
  f.c.overlay=false;run(5);assert.equal(f.calls.length,1);
});
test('another person signing in starts clean',()=>{
  const f=fixture([fresh('a')]);f.c.markPostsSeen(['a']);f.c.resetNewPosts();
  assert.deepEqual({...f.c.state.seenPosts},{});assert.equal(f.el('partnerNew').hidden,true);
  assert.match(conversation,/resetDuo\(\);resetNewPosts\(\);/);
});
test('the home photo button opens the picker first and the editor only with chosen photos',()=>{
  const f=fixture([]);f.c.pickHomePhotos();assert.deepEqual([f.clicks,f.composer],[1,0]);
  f.c.takePickedPhotos([]);assert.equal(f.composer,0,'closing the picker leaves the home screen');
  f.c.takePickedPhotos(['p1','p2']);assert.deepEqual([f.composer,f.added.join()],[1,'p1,p2']);
  f.c.takePickedPhotos(['p3']);assert.equal(f.composer,1,'photos added inside the editor do not reopen it');
  const waiting=fixture([],{state:{offlineQueued:true}});waiting.c.pickHomePhotos();assert.deepEqual([waiting.clicks,waiting.composer],[0,1],'a queued record is shown instead of being changed');
  const busy=fixture([],{state:{saving:true}});busy.c.pickHomePhotos();assert.deepEqual([busy.clicks,busy.composer],[0,0]);
});
test('rarely used menus move down but stay reachable, and a saved choice is kept',()=>{
  const home=template.slice(template.indexOf('id="heroSection"'),template.indexOf('id="views645"'));
  assert.ok(!home.includes('건강 기록'));for(const id of ['quickPhoto','homeNotes','homeLabor','partnerNew'])assert.ok(home.includes('id="'+id+'"'),id);
  const rare=template.slice(template.indexOf('id="rareGrid"'),template.indexOf('id="pregArchive"'));
  assert.ok(rare.includes('openHealthMore')&&rare.includes('nurseryMore')&&rare.includes('shiftMore'));
  const memories=template.slice(template.indexOf('id="moreMemoryGrid"'),template.indexOf('id="moreGroup2"'));
  for(const id of ['openMemories','monthMore','yearMoreMenu','openCapsule','openBook'])assert.ok(memories.includes('id="'+id+'"'),id);
  const c=vm.createContext({shortcutOptions:()=>['health','notes','checklist','memories'].map(key=>({key}))});
  vm.runInContext(app.match(/^      function normalizeShortcutPreferences\([^]*?^      }/m)[0],c);
  assert.deepEqual([...c.normalizeShortcutPreferences(null).favorites],['notes','checklist','memories']);
  assert.deepEqual([...c.normalizeShortcutPreferences({home:'health',favorites:['health']}).favorites],['health']);
  assert.equal(c.normalizeShortcutPreferences({home:'health',favorites:[]}).home,'health');
});

test('More starts with saved shortcuts and keeps questions, phase tools and settings in order',()=>{
  const menu=template.split('id="moreSheet"')[1].split('id="guidebook"')[0];
  assert.doesNotMatch(menu,/aiMore626|aiSheet626|성장·AI/);
  const ids=['favoriteShortcuts','questionsMore645','guideMore645','moreCareGrid','rareGrid','pregArchiveGrid','moreMemoryGrid','morePrintGrid','expenseMore','openTrip','openSettingsMore'];
  let prev=-1;
  for(const id of ids){
    const pos=menu.indexOf('id="'+id+'"');
    assert.ok(pos>prev,id);prev=pos;
    assert.equal(menu.split('id="'+id+'"').length,2,id);
  }
  const direct=menu.replace(/<details[^>]*>[^]*?<\/details>/g,'');
  for(const id of ['questionsMore645','guideMore645','monthMore','yearMoreMenu','openSettingsMore'])assert.ok(direct.includes('id="'+id+'"'),id);
  for(const id of ['openBook','openCapsule','openTimelapse'])assert.ok(!direct.includes('id="'+id+'"'),id);
});
