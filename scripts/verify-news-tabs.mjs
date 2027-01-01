import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';

const read=file=>readFileSync(new URL('../src/'+file,import.meta.url),'utf8');
const scripts=['reactions','conversation','together','pwa','stickers'].map(name=>read('modules/'+name+'.js')).join('\n');
const row=(id,type='comment')=>({id,type,postId:'p',commentId:id,preview:id,title:'example'});
const mark=(id,kind)=>({...row(id,kind),id:kind+':'+id,kind});
const tick=()=>new Promise(done=>setImmediate(done));
const data=(events=[],nextCursor=null,pins=[])=>({events,nextCursor,pins,summary:{fresh:0}});
function fixture(full=false){
  const sheet={scrollTop:0},nodes={},requests=[];
  function node(){
    const flags=new Set();
    return {attributes:{},textContent:'',dataset:{},children:[],
      closest:()=>sheet,querySelector:()=>sheet,querySelectorAll:()=>[],contains:()=>false,
      classList:{contains:k=>flags.has(k),toggle:(k,v)=>v?flags.add(k):flags.delete(k)},
      setAttribute(k,v){this.attributes[k]=v;},addEventListener(k,f){this[k]=f;},
      append(...parts){this.children.push(...parts);},appendChild(n){this.append(n);},
      prepend(n){this.children.unshift(n);},replaceChildren(...parts){this.children=parts;}
    };
  }
  const el=id=>nodes[id]||(nodes[id]=node());
  const state={session:{token:1},pins:[],pinsVersion:{},newsFilter:'all'};
  const c=vm.createContext({state,el,text:(n,v)=>{n.textContent=v;},document:{createElement:node},
    navigator:{onLine:true},openOverlaySheet(){},loadSharedChanges(){},applySeenPosts(){},
    unwrap:x=>x,callApi(name,args){
      assert.equal(name,'apiFamilyActivityV630');
      return new Promise((resolve,reject)=>requests.push({...args[2],resolve,reject}));
    }});
  vm.runInContext(scripts,c);
  c.paintNewsSummary=()=>{};if(!full)c.appendNewsActions=()=>{};
  const list=()=>el('newsList').children;
  return {c,el,state,requests,sheet,request:()=>requests.at(-1),status:()=>el('newsState').textContent,
    empty:()=>list().some(n=>n.className==='news-empty'),retry:()=>list().find(n=>n.id==='newsRetry'),
    rows:()=>list().filter(n=>n.className==='news-entry').map(n=>n.children[0].dataset.newsId)};
}

test('reply context and grouped reactions use sticker labels without changing post titles or drafts',async()=>{
  const f=fixture(true),t=f.c.stickerToken(1),r={...row('reply'),title:'답글',context:t,preview:t};
  const events=[r,{...row('a','reaction'),preview:t},{...row('b','reaction'),preview:t},{...row('post','post'),commentId:'',preview:t}];
  f.c.chooseNews('all');f.request().resolve(data(events));await tick();
  const list=f.el('newsList').children;
  assert.deepEqual(list[0].children[0].children.slice(-2).map(x=>x.textContent),['“[푹 자]”','[푹 자]']);
  assert.equal(list[1].children[1].children[1].textContent,'example · [푹 자] ›');
  assert.equal(list[2].children[0].children.at(-1).textContent,t);
  assert.equal(r.preview,t);
  assert.equal(f.c.stickerPreview('ㄱ'.repeat(44)+'〔일콩·',48),'ㄱ'.repeat(44)+'…');
});

test('a comment can quote a post drawing while keeping its own comment sticker format',async()=>{
  const f=fixture(),event={...row('test'),title:'댓글',context:f.c.postStickerToken(1),preview:f.c.stickerToken(3)};
  const before=JSON.stringify(event);
  f.c.chooseNews('all');f.request().resolve(data([event]));await tick();
  assert.deepEqual(f.el('newsList').children[0].children[0].children.slice(-2).map(x=>x.textContent),['“[푹 자]”','[토닥토닥]']);
  assert.equal(JSON.stringify(event),before);
});

test('draft list uses a readable reply label, confirms dismissal, and keeps original retry data',()=>{
  const f=fixture(),r={postId:'p',parent:'c',name:'별',value:f.c.stickerToken(1)};
  const before=JSON.stringify(r),list=f.el('drafts');
  let asked='';
  f.c.currentUserId=()=>'A';
  f.c.threadDrafts=()=>[r];
  f.c.confirm=value=>{asked=value;return false;};
  f.c.showThreadDrafts(list);
  const [open,discard]=list.children[0].children;
  assert.equal(open.textContent,'별에게 쓸 답글 · [푹 자]  ›');
  discard.click();
  assert.match(asked,/별에게 쓸 답글 초안을 버릴까/);
  f.c.currentUserId=()=>'B';asked='';discard.click();open.click();
  assert.equal(asked,'');
  assert.equal(JSON.stringify(r),before);
});

test('news strips clipped sticker codes at server and local limits only from comment previews',()=>{
  const {c}=fixture();
  for(const limit of [80,140,160]){
    const type=limit===80?'reaction':'comment',prefix='가'.repeat(limit-6);
    const preview=prefix+'〔일콩·푹 ';
    assert.equal(c.newsPreview({type,commentId:'c',preview}),prefix+'…');
    assert.equal(c.newsPreview({type,preview}),preview);
    assert.equal(c.newsPreview({type,commentId:'c',preview:'〔일콩·알 수 없음〕'}),'〔일콩·알 수 없음〕');
  }
});

test('direct news choices keep every old route except automatic comment reminders',()=>{
  const html=read('index.template.html');
  for(const id of ['newsAll','newsComments','newsMarked','newsLater','newsKeep']){
    assert.match(html,new RegExp('<button[^>]*id="'+id+'"[^>]*aria-pressed='));
  }
  const menu=html.split('id="newsFilter"')[1].split('</select>')[0];
  assert.deepEqual(Array.from(menu.matchAll(/option value="([^"]+)"/g),m=>m[1]),['all','comment','fresh','later','keep','post','care','reaction','answer','month','handover']);
  const f=fixture();f.c.openNews('unread');
  assert.equal(f.request().filter,'comment');assert.equal(f.el('newsComments').attributes['aria-pressed'],'true');
  assert.equal(f.el('newsFilter').value,'comment');assert.ok(f.el('newsFilter').classList.contains('hidden'));
  f.c.openNews('handover');assert.equal(f.request().filter,'handover');assert.ok(!f.el('newsFilter').classList.contains('hidden'));
});

test('loading and failure cannot claim an empty result or show a subset from all news',async()=>{
  for(const initial of [[row('p','post')],[row('old'),row('p','post')]]){
    const f=fixture();f.c.chooseNews('all');f.request().resolve(data(initial,{id:'c'}));await tick();
    f.c.chooseNews('comment');assert.deepEqual(f.rows(),[]);assert.equal(f.empty(),false);
    assert.match(f.status(),/불러오는 중/);
    f.request().reject(Error());await tick();
    assert.equal(f.empty(),false);assert.deepEqual(f.rows(),[]);assert.match(f.status(),/불러오지 못했어/);
    f.retry().click();assert.equal(f.request().filter,'comment');assert.equal(f.request().cursor,null);
    f.request().resolve(data());await tick();assert.ok(f.empty());assert.ok(!f.retry());
    f.c.refreshNews(true);assert.ok(!f.empty());f.request().reject(Error());await tick();assert.ok(!f.empty());
  }
});

test('failed refresh keeps its own last successful list, including scroll position',async()=>{
  const f=fixture();f.c.chooseNews('comment');f.request().resolve(data([row('a')]));await tick();
  f.sheet.scrollTop=128;f.c.chooseNews('all');f.request().resolve(data([row('p','post')]));await tick();
  f.c.chooseNews('comment');f.request().reject(Error());await tick();
  assert.deepEqual(f.rows(),['a']);assert.equal(f.sheet.scrollTop,128);assert.match(f.status(),/이전에 불러온/);
  f.retry().click();f.request().resolve(data([row('b')]));await tick();
  assert.deepEqual(f.rows(),['b']);assert.ok(!f.retry());assert.equal(f.status(),'최신순');
});

test('only the current filter and session may replace the visible list',async()=>{
  const f=fixture();f.c.chooseNews('comment');const first=f.request();
  f.c.chooseNews('later');f.request().resolve(data([],null,[mark('a','later')]));await tick();
  first.resolve(data([row('stale')]));await tick();
  assert.deepEqual(f.rows(),['later:a']);assert.equal(f.el('newsMarked').attributes['aria-pressed'],'true');
  f.c.chooseNews('keep');const pending=f.request();
  f.state.session={token:2};f.c.chooseNews('later');pending.resolve(data([],null,[mark('b','keep')]));await tick();
  f.request().reject(Error());await tick();
  assert.deepEqual(f.rows(),[]);assert.equal(f.state.newsPages.size,0);
});

test('page failure retries its own cursor, deduplicates, and keeps earlier pages across tabs',async()=>{
  const f=fixture(),cursor={id:'comment:b',at:5};
  f.c.chooseNews('comment');f.request().resolve(data([row('c'),row('b')],cursor));await tick();
  f.c.refreshNews(true,true);f.request().reject(Error());await tick();
  assert.deepEqual(f.rows(),['c','b']);assert.match(f.retry().textContent,/이전 소식/);
  f.retry().click();assert.equal(f.request().cursor,cursor);
  f.request().resolve(data([row('b'),row('a'),row('a')]));await tick();
  assert.deepEqual(f.rows(),['c','b','a']);assert.ok(!f.retry());
  f.sheet.scrollTop=200;f.c.chooseNews('post');const other=f.request();
  f.c.chooseNews('comment');other.reject(Error());await tick();
  assert.deepEqual(f.rows(),['c','b','a']);assert.equal(f.sheet.scrollTop,200);
  assert.equal(f.requests.length,4);assert.ok(!f.retry());
  f.c.refreshNews(true);f.c.onWebReturn();
  assert.equal(f.requests.length,4);assert.deepEqual(f.rows(),['c','b','a']);
  f.c.refreshNews(true,false,true);f.request().reject(Error());await tick();
  assert.deepEqual(f.rows(),['c','b','a']);assert.ok(f.retry());
  f.retry().click();f.request().resolve(data([row('new')]));await tick();
  assert.deepEqual(f.rows(),['new']);assert.ok(!f.retry());
});

test('offline tabs invalidate in-flight responses and do not mix private marks',async()=>{
  const f=fixture();f.c.chooseNews('all');const old=f.request();
  f.c.navigator.onLine=false;f.c.chooseNews('later');old.resolve(data([row('a')]));await tick();
  assert.equal(f.requests.length,1);assert.ok(!f.empty());assert.match(f.status(),/오프라인/);
  f.c.navigator.onLine=true;f.retry().click();f.request().resolve(data([],null,[mark('a','later')]));await tick();
  f.c.chooseNews('keep');f.request().resolve(data([],null,[mark('a','keep')]));await tick();
  f.c.forgetLater('p','a');assert.deepEqual(f.rows(),['keep:a']);
  f.c.navigator.onLine=false;f.c.chooseNews('later');assert.deepEqual(f.rows(),[]);
  f.c.chooseNews('keep');assert.deepEqual(f.rows(),['keep:a']);
  f.c.reconcileThread({id:'p',comments:[{id:'a',deleted:true}]});f.c.renderNews();assert.deepEqual(f.rows(),[]);
});

const summary=(later,keep,filter)=>({...data([],null,filter&&({later,keep})[filter]?[mark('fixture',filter)]:[]),summary:{later,keep,fresh:0}});
test('marked entry opens the populated shelf without an empty request and remembers the last shelf',async()=>{
  for(const counts of [[0,1],[2,0],[1,1]]){
    const f=fixture(),first=counts[0]?'later':'keep';
    f.c.chooseNews('all');f.request().resolve(summary(...counts));await tick();
    f.c.chooseNews('marked');assert.equal(f.request().filter,first);
    f.request().resolve(summary(...counts,first));await tick();assert.equal(f.empty(),false);
    assert.equal(f.requests.length,2);
    assert.equal(f.el('newsKeep').textContent,'보관 '+counts[1]);
    f.c.chooseNews('keep');f.request().resolve(summary(1,1,'keep'));await tick();
    f.c.chooseNews('comment');f.request().resolve(summary(1,1));await tick();
    f.c.chooseNews('marked');assert.equal(f.request().filter,'keep');
    f.request().resolve(summary(1,1,'keep'));await tick();assert.deepEqual(f.rows(),['keep:fixture']);
  }
});
test('stale counts allow only one correction and explicit shelf navigation always wins',async()=>{
  const f=fixture();f.c.chooseNews('marked');const initial=f.request();
  assert.equal(initial.filter,'later');initial.resolve(summary(0,2,'later'));await tick();
  assert.equal(f.request().filter,'keep');assert.equal(f.empty(),false);
  f.request().resolve(summary(2,0,'keep'));await tick();assert.equal(f.requests.length,2);
  f.c.chooseNews('keep');f.request().resolve(summary(1,0,'keep'));await tick();
  assert.equal(f.state.newsFilter,'keep');assert.equal(f.empty(),true);assert.equal(f.requests.length,3);
  f.c.chooseNews('marked');const pending=f.request();f.c.chooseNews('comment');
  pending.resolve(summary(0,1));await tick();assert.equal(f.request().filter,'comment');
  assert.equal(f.requests.length,5);
});
test('empty marks explain both private actions, offline and switched users never inherit a shelf',async()=>{
  const f=fixture();f.c.chooseNews('marked');f.request().resolve(summary(0,0));await tick();
  assert.ok(f.el('newsList').children.some(n=>n.className==='news-empty'&&/나중에 답하기.*이 댓글 보관.*나만/.test(n.textContent)));
  f.c.chooseNews('keep');f.request().resolve(summary(1,1,'keep'));await tick();
  f.c.navigator.onLine=false;f.c.chooseNews('marked');assert.deepEqual(f.rows(),['keep:fixture']);
  f.state.session={token:2};f.c.chooseNews('marked');assert.equal(f.state.newsFilter,'later');
  assert.deepEqual(f.rows(),[]);assert.equal(f.el('newsKeep').textContent,'보관');
});
test('a marked comment uses a concise label, without replacing the original or unrelated post text',async()=>{
  const f=fixture(),raw='식사 〔일콩·내가 할게〕';
  const source={...row('a'),preview:raw};
  f.c.chooseNews('comment');f.request().resolve(data([source]));await tick();
  const item=f.el('newsList').children.find(n=>n.className==='news-entry');
  assert.equal(item.children[0].children.at(-1).textContent,'식사 [내가 할게]');
  assert.equal(source.preview,raw);
});

test('all reaction news headings distinguish the target and the quoted expression without guessing new formats',()=>{
  const {c}=fixture();
  for(const [emoji,label] of c.reactionOptions)for(const kind of ['기록','댓글','답글']){
    const title=emoji+' 내 '+kind+'에 공감';
    assert.equal(c.newsReactionTitle({type:'reaction',title}),'내 '+kind+'에 남긴 반응 “'+label+'”');
    assert.equal(c.newsReactionTitle({type:'post',title}),title);
  }
  for(const title of ['🌙 내 기록에 공감','🫶 다른 알림','새 기록']){
    assert.equal(c.newsReactionTitle({type:'reaction',title}),title);
  }
});
