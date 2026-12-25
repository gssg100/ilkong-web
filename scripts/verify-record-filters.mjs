import assert from 'node:assert/strict';
import vm from 'node:vm';
import { test } from 'node:test';
import { buildPage } from './build-web.mjs';

const html=buildPage({compact:false});
const names=['toggleLibraryFilters','fillLibraryDraft','setLibraryPeriod','syncSegUI','selectRecordSegment',
  'applyLibraryDraft','cancelLibraryDraft','closeLibraryDraft','finishLibraryChange','clearLibraryQuery',
  'removeLibraryFilter','resetLibraryFilters','libraryFilters','openMemories','startPhotoSearch','restorePhotoSearch',
  'selectLibraryView','syncLibraryView','pagedSignature','pagedCache','pagedResponseIsCurrent','fetchPagedFeed',
  'reloadRecords','refreshPagedFeed','showRecordsFresh','syncRecords'];
const source=names.map(name=>{
  const fn=html.match(new RegExp('^      function '+name+'\\([^]*?^      }','m'))?.[0];
  assert.ok(fn,name);return fn;
}).join('\n');
function node(seg){
  return {dataset:{seg},value:'',attr:{},focus(){},reportValidity(){return true;},
    setAttribute(k,v){this.attr[k]=v;},removeAttribute(k){delete this.attr[k];},
    classList:{hidden:false,toggle(k,v){this[k]=v;},contains(k){return !!this[k];}}};
}
function setup(){
  const requests=[],restored=[],nodes={},el=id=>nodes[id]||=node();
  const buttons=['ALL','JISU','HAKONG','FAVORITE','TRIP'].map(node);
  const state={recordSegment:'ALL',recordView:'list',activeTab:'records',home:{posts:[]},
    session:{user:{id:'example'}},searchQuery:'',catFilter:'',rangeFrom:'',rangeTo:'',monthFilter:'',
    tabViews:{},revision:'live-1',recordsStale:true};
  const c=vm.createContext({state,el,document:{querySelectorAll:()=>buttons},hide:n=>n.classList.hidden=true,
    show:n=>n.classList.hidden=false,text:(n,t)=>n.textContent=t,currentUserId:()=>state.session.user.id,
    captureFeedView:()=>({scrollY:3725,anchorId:'p54',anchorTop:40}),restoreFeedView:v=>restored.push(v),
    today:()=>'2026-12-25',renderLoadMore(){},scrollFeedTop(){},errorMessage:()=> 'failed',
    pagedRequest:(op,args)=>new Promise((resolve,reject)=>requests.push({op,...args,resolve,reject})),
    renderPosts(){
      const cache=c.pagedCache('records');
      if(!cache||cache.signature!==c.pagedSignature('records'))c.fetchPagedFeed('records',false);
      else c.syncRecords();
      return true;
    }});
  vm.runInContext(source,c);
  el('libraryFilterPanel').classList.hidden=true;
  return {c,state,el,buttons,requests,restored};
}
function page(start,n,total){
  return {posts:Array.from({length:n},(_,i)=>({id:'p'+(i+start)})),revision:'live-1',total,hasMore:start+n<total,nextOffset:start+n};
}
test('cancel discards author and favorite choices, apply sends a single combined request',async()=>{
  const {c,state,buttons,requests,el}=setup();
  c.toggleLibraryFilters();
  c.selectRecordSegment('HAKONG');c.selectRecordSegment('FAVORITE');
  assert.equal(buttons[2].attr['aria-pressed'],'true');
  assert.equal(buttons[3].attr['aria-pressed'],'true');
  assert.equal(c.libraryFilters().favorite,false);
  c.cancelLibraryDraft();
  assert.equal(state.recordSegment,'ALL');assert.equal(requests.length,0);
  c.toggleLibraryFilters();
  assert.equal(buttons[3].attr['aria-pressed'],'false');
  c.selectRecordSegment('FAVORITE');c.selectRecordSegment('TRIP');c.selectRecordSegment('JISU');
  c.setLibraryPeriod('month');el('viewFilter').value='MOOD:🥰';
  assert.equal(requests.length,0);
  c.applyLibraryDraft();
  const {author,favorite,trip,month,mood}=requests[0].filters;
  assert.deepEqual({author,favorite,trip,month,mood},{author:'JISU',favorite:true,trip:true,month:'2026-12',mood:'🥰'});
  assert.equal(state.recordFilterDraft,null);
  requests[0].resolve(page(0,1,1));await c.pagedCache('records').promise;
  assert.equal(requests.length,1);
  c.removeLibraryFilter('author');
  assert.equal(requests[1].filters.author,'');
  assert.equal(requests[1].filters.favorite,true);
  assert.equal(requests[1].filters.trip,true);
  assert.equal(requests[1].filters.month,'2026-12');
});
test('a malformed month cannot apply, and a trip that ended cannot stay selected',()=>{
  const {c,el,requests}=setup();
  c.toggleLibraryFilters();c.selectRecordSegment('TRIP');c.setLibraryPeriod('month');
  el('monthFilter').value='2026-13';c.applyLibraryDraft();
  assert.equal(requests.length,0);assert.equal(el('rangeWarning').classList.hidden,false);
  el('segTrip').classList.hidden=true;el('monthFilter').value='2026-05';c.applyLibraryDraft();
  assert.equal(requests[0].filters.trip,false);
  assert.equal(requests[0].filters.month,'2026-05');
});
test('album entry fetches only photos, and returning recovers 60 filtered rows and their anchor',async()=>{
  const {c,state,el,requests,restored}=setup();
  el('searchInput').value='Spring';Object.assign(state,{searchQuery:'spring',monthFilter:'2026-03',recordFavorite:true,recordSegment:'JISU'});
  state.pagedFeeds={records:{signature:c.pagedSignature('records'),...page(0,60,72)}};
  c.openMemories();
  assert.equal(requests.length,1);
  assert.equal(requests[0].filters.photo,true);assert.equal(requests[0].filters.query,'');
  requests[0].resolve(page(0,0,0));await c.pagedCache('records').promise;
  c.restorePhotoSearch();
  assert.equal(state.recordView,'list');assert.equal(el('searchInput').value,'Spring');
  assert.equal(requests[1].filters.photo,false);assert.equal(requests[1].filters.favorite,true);
  assert.equal(requests[1].filters.author,'JISU');assert.equal(requests[1].filters.month,'2026-03');
  assert.equal(requests[1].limit,50);
  requests[1].resolve(page(0,50,72));await Promise.resolve();
  assert.equal(requests[2].offset,50);assert.equal(requests[2].limit,10);
  requests[2].resolve(page(50,10,72));await c.pagedCache('records').promise;
  assert.equal(requests.length,3);assert.equal(c.pagedCache('records').posts.length,60);
  assert.equal(restored[0].anchorId,'p54');assert.equal(state.photoSearch,null);
});
test('a failed return retries with the previous mode and position, and one-day care opens only that date',async()=>{
  const {c,state,requests,restored}=setup();
  state.recordView='photos';state.monthFilter='2026-06';
  state.pagedFeeds={records:{signature:c.pagedSignature('records'),...page(0,40,44)}};
  c.openMemories('2026-12-12');
  assert.equal(requests[0].filters.from,'2026-12-12');assert.equal(requests[0].filters.to,'2026-12-12');
  assert.equal(requests[0].filters.photo,true);
  requests[0].resolve(page(0,1,1));await c.pagedCache('records').promise;
  c.restorePhotoSearch();requests[1].reject(new Error('test failure'));await c.pagedCache('records').promise;
  assert.equal(requests[1].filters.photo,true);assert.equal(requests[1].filters.month,'2026-06');
  assert.equal(requests[1].filters.from,'');assert.equal(requests[1].filters.to,'');
  const retry=c.refreshPagedFeed();assert.equal(requests[2].limit,40);
  requests[2].resolve(page(0,40,44));await retry;
  assert.equal(restored.at(-1).anchorId,'p54');assert.equal(state.recordView,'photos');
});
test('album restore never publishes mixed revisions and retries the full range at its anchor',async()=>{
  const {c,state,requests,restored}=setup();
  state.pagedFeeds={records:{signature:c.pagedSignature('records'),...page(0,60,80)}};
  c.openMemories();requests[0].resolve(page(0,0,0));await c.pagedCache('records').promise;
  c.restorePhotoSearch();
  const cache=c.pagedCache('records');
  for(let i=0;i<3;i++){
    requests.at(-1).resolve(page(0,50,80));await Promise.resolve();
    assert.equal(requests.at(-1).offset,50);
    requests.at(-1).resolve({...page(49,10,81),revision:'live-2'});await Promise.resolve();
  }
  assert.equal(await cache.promise,false);
  assert.match(cache.error,/목록이 바뀌/);assert.equal(requests.length,7);
  assert.equal(cache.posts.length,0);assert.equal(cache.restorePoint.view.anchorId,'p54');
  const retry=c.refreshPagedFeed();
  assert.equal(requests.at(-1).offset,0);
  requests.at(-1).resolve(page(0,50,81));await Promise.resolve();
  requests.at(-1).resolve(page(50,10,81));assert.equal(await retry,true);
  assert.equal(restored.at(-1).anchorId,'p54');assert.equal(cache.retryRange,undefined);
  const more=c.fetchPagedFeed('records',true);
  assert.equal(requests.at(-1).offset,60);
  requests.at(-1).resolve(page(60,20,81));await more;
  assert.equal(new Set(cache.posts.map(row=>row.id)).size,80);
});
test('unstable home or overlapping rows keep the old verified range intact',async()=>{
  for(const mode of ['home','overlap','cursor']){
    const {c,state,requests}=setup();state.recordsStale=false;
    const cache={signature:c.pagedSignature('records'),...page(0,60,80)};
    state.pagedFeeds={records:cache};
    const old=cache.posts,run=c.reloadRecords(60);
    for(let i=0;i<3;i++){
      if(mode==='home')state.homeApplyGeneration=i+1;
      const first=page(0,50,80);
      if(mode==='cursor')first.nextOffset=0;
      requests.at(-1).resolve(first);await Promise.resolve();
      if(mode==='overlap'){
        requests.at(-1).resolve(page(49,10,80));await Promise.resolve();
      }
    }
    assert.equal(await run,false);assert.equal(cache.posts,old);assert.equal(cache.retryRange.count,60);
    assert.equal(requests.length,mode==='overlap'?6:3);
  }
});
test('restoration cannot leak a previous account query to another user',()=>{
  const {c,state,el,requests}=setup();
  state.searchQuery=el('searchInput').value='example';
  c.openMemories();state.session.user.id='other';c.restorePhotoSearch();
  assert.equal(requests.length,1);assert.equal(state.searchQuery,'');assert.equal(el('searchInput').value,'');
  assert.equal(state.recordView,'photos');
});

function delayedFavorite(){
  const fn=html.match(/^      function setFavoriteAction\([^]*?^      }/m)?.[0];
  assert.ok(fn);
  const state={session:{token:1},favoriteBusy:{},activeTab:'records',recordFavorite:true};
  const requests=[],timers=[],changes=[];
  const el=()=>({querySelector:()=>({isConnected:true,classList:{add(){}}})});
  const context=vm.createContext({state,el,cssEscape:x=>x,
    findPost:()=>({favorite:true}), paintFavorite:(id,v)=>changes.push(['paint',v]),
    favoriteButtonFor:()=>null, fingerprintHome:()=>0, invalidateHomeResponses:()=>{},
    callApi:()=>new Promise((resolve,reject)=>requests.push({resolve,reject})),
    unwrap:v=>v, noteOwnRevision:()=>changes.push('revision'), toast:()=>changes.push('toast'),
    errorMessage:()=>'',setTimeout:cb=>timers.push(cb),renderPosts:()=>changes.push('redraw')
  });
  vm.runInContext(fn,context);
  function signInAgain(){
    state.session={token:2};
    state.favoriteBusy={};state.recordsStale=false;
    changes.length=0;
  }
  return {state,requests,changes,timers,send:v=>context.setFavoriteAction('p',v),signInAgain};
}
test('late results from the previous account cannot repaint or unlock the current favorite',async()=>{
  for(const succeed of [true,false]){
    const x=delayedFavorite();
    x.send(false);x.send(false);
    assert.equal(x.requests.length,1);
    x.signInAgain();x.send(true);
    assert.equal(x.requests.length,2);
    const active=x.state.favoriteBusy.p;
    assert.ok(active);
    x.changes.length=0;
    if(succeed)x.requests[0].resolve({revision:3});else x.requests[0].reject(Error());
    await new Promise(r=>setImmediate(r));
    assert.equal(x.state.favoriteBusy.p,active);
    assert.equal(x.state.recordsStale,false);
    assert.deepEqual(x.changes,[]);
    x.requests[1].resolve({revision:4});
    await new Promise(r=>setImmediate(r));
    assert.equal(x.state.favoriteBusy.p,undefined);
    assert.deepEqual(x.changes,['revision','toast']);
    assert.equal(x.state.recordsStale,true);
  }
});
test('delayed favorite removal is scoped to the original filtered view and account',async()=>{
  for(const change of ['switch','leave','stay']){
    const x=delayedFavorite();x.send(false);
    x.requests[0].resolve({revision:3});
    await new Promise(r=>setImmediate(r));
    assert.equal(x.timers.length,1);
    if(change==='switch')x.signInAgain();
    if(change==='leave')x.state.activeTab='home';
    x.changes.length=0;x.timers[0]();
    assert.deepEqual(x.changes,change==='stay'?['redraw']:[]);
  }
});
