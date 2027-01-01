import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';

const read=name=>readFileSync(new URL('../src/modules/'+name+'.js',import.meta.url),'utf8');
const lib=read('library'),photos=read('photos');
const source=lib+'\n'+['albumPhotoPost','photoTargetReady','refreshAlbum644','viewerControls644',
  'morePhotos644','advanceViewer644','moveViewer','bindViewerSwipe644'].map(name=>{
    const found=photos.match(new RegExp('^      function '+name+'\\([^]*?^      }','m'));
    assert.ok(found,name);return found[0];
  }).join('\n');

function setup(n=20,total=41){
  const nodes={},jobs=[],closed=[],moved=[],messages=[];
  const el=id=>nodes[id]??={dataset:{},classList:{toggle(){}},setAttribute(k,v){this[k]=v;}};
  const state={activeTab:'records',recordView:'photos',session:{token:'fixture'},viewerSequence:1,
    viewerIndex:n-1,commentDrafts:{},pagedFeeds:{}};
  const c=vm.createContext({
    state,el,zoomReset(){},setViewerRecordMode(){},text:(e,s)=>e.textContent=s,toast:m=>messages.push(m),
    closePhotoViewer(){closed.push(true);state.viewerAlbum=null;},
    renderViewer(){state.viewerSequence++;moved.push(state.viewerIndex);c.viewerControls644();},
    renderPosts(){if(state.viewerAlbum)c.refreshAlbum644(album());return true;},
    renderLoadMore(){},captureFeedView(){},restoreFeedView(){},
    errorMessage:()=> '가상 네트워크 중단',viewerZoom:{multiUntil:0},zoomIsActive:()=>false
  });
  vm.runInContext(source,c);
  const row=i=>({id:'post'+i,images:[{id:'photo'+i}],recordDate:'2027-01-01',authorName:'A'});
  const range=(offset,count)=>Array.from({length:count},(_,i)=>row(offset+i));
  const cache=state.pagedFeeds.records={signature:c.pagedSignature('records'),revision:'r1',
    posts:range(0,n),offset:n,total,hasMore:n<total};
  function album(){
    const items=[...c.photosByRecordMonth(cache.posts).values()].flat();
    return {signature:cache.signature,rows:items.map(x=>({photoId:x.photoId,postId:x.post.id})),
      images:items.map(x=>x.post.images[x.index])};
  }
  state.viewerAlbum=album();state.viewerImages=state.viewerAlbum.images;state.viewerPost=cache.posts[n-1];
  c.pagedRequest=(op,request)=>new Promise((resolve,reject)=>{
    jobs.push({...request,op,reject,finish:(revision='r1',posts=range(request.offset,Math.min(total-request.offset,request.limit)))=>{
      const nextOffset=request.offset+posts.length;
      resolve({revision,posts,nextOffset,total,hasMore:nextOffset<total});
    }});
  });
  c.viewerControls644();
  return {c,state,cache,el,jobs,range,album,messages,closed,moved};
}
test('1, 20, 21 and 41 photo boundaries: no implicit looping and no simultaneous page requests',async()=>{
  for(const total of [1,20,21,41]){
    const {c,state,cache,el,jobs}=setup(Math.min(total,20),total);
    assert.equal(el('viewerNext').disabled,total===1);
    while(cache.hasMore){
      const n=cache.offset;
      assert.equal(el('viewerCount').textContent,n+' / '+n+'+');
      assert.match(el('viewerNext')['aria-label'],/불러오기/);
      const pending=c.moveViewer(1);c.advanceViewer644();c.moveViewer(1);
      assert.equal(jobs.length,1);assert.equal(el('viewerNext').disabled,true);
      const job=jobs.shift();
      assert.deepEqual([job.op,job.offset,job.limit,job.filters.photo],['search_posts',n,20,true]);
      job.finish();await pending;
      assert.equal(state.viewerIndex,n);assert.equal(state.viewerPost.id,'post'+n);
      while(state.viewerIndex<cache.offset-1)c.moveViewer(1);
    }
    c.moveViewer(1);
    assert.equal(state.viewerIndex,total-1);
    assert.equal(el('viewerCount').textContent,total+' / '+total);
    if(total>1){assert.equal(el('viewerNext').textContent,'처음으로');c.advanceViewer644();}
    c.moveViewer(-1);
    assert.equal(state.viewerIndex,0);assert.equal(jobs.length,0);
  }
});
test('failed page keeps the current image, retries the same offset and steps once',async()=>{
  const {c,el,state,jobs}=setup();
  const first=c.moveViewer(1);jobs[0].reject(new Error('offline'));await first;
  assert.equal(state.viewerIndex,19);assert.equal(el('viewerNext').textContent,'다시 시도');
  assert.equal(el('viewerNext').disabled,false);
  const retry=c.moveViewer(1);jobs[1].finish();await retry;
  assert.deepEqual(jobs.map(j=>j.offset),[20,20]);assert.equal(state.viewerIndex,20);
});
test('late page cannot move a closed, filtered, replaced, previous or discussion view',async()=>{
  for(const change of [
    s=>s.viewerAlbum=null,s=>s.searchQuery='other',s=>s.pagedFeeds.records=null,
    (s,c)=>c.moveViewer(-1),s=>s.discussion={},s=>s.viewerRecordOpen=true,s=>s.session=null
  ]){
    const {c,state,jobs}=setup();
    const pending=c.moveViewer(1);
    change(state,c);const at=state.viewerIndex;
    jobs[0].finish();await pending;
    assert.equal(state.viewerIndex,at);
  }
});
test('changed revision reloads the full range anchored by image and post, including deletion',async()=>{
  for(const removed of [2,19]){
    const {c,jobs,range,state,closed}=setup();
    const pending=c.moveViewer(1);
    jobs[0].finish('r2');
    await new Promise(resolve=>setImmediate(resolve));
    assert.deepEqual(jobs.map(j=>j.offset),[20,0]);
    const posts=range(0,41);posts.splice(removed,1);
    jobs[1].finish('r2',posts);await pending;
    if(removed===19){assert.equal(closed.length,1);assert.equal(state.viewerAlbum,null);}
    else{assert.equal(state.viewerIndex,19);assert.equal(state.viewerPost.id,'post20');}
  }
});
test('same-day multi-photo posts have distinct names, stable order and honest counts',()=>{
  const {c,cache}=setup(2,3);
  const labels=[];
  c.document={createElement:()=>({dataset:{},append(){},appendChild(){},addEventListener(){},
    setAttribute(k,v){if(k==='aria-label')labels.push(v);}})};
  c.state.viewerAlbum=null;
  c.titleForDisplay=t=>t;c.previewText=s=>s;c.observeImage=()=>{};
  cache.posts[0].title='가상 글';cache.posts[0].images.push({id:'other'});
  cache.posts[1].title='가상 글';cache.posts[1].images.push({id:'other'});
  c.renderRecordPhotos({appendChild(){}},c.photosByRecordMonth(cache.posts));
  assert.equal(new Set(labels).size,3);
  labels.forEach((s,i)=>{assert.ok(s.startsWith((i+1)+'번째 사진'));assert.match(s,/가상 글/);});
  assert.equal(c.libraryResultText(cache,3),'글 3개 중 2개 · 사진 3장 불러옴');
  cache.filtered=true;assert.equal(c.libraryResultText(cache,3),'지금까지 찾은 글 2개 · 사진 3장 불러옴');
  cache.hasMore=false;assert.equal(c.libraryResultText(cache,3),'글 2개 · 사진 3장');
});
test('swipes require a horizontal single touch, same image, no pinch, zoom or cancellation',()=>{
  const {c,state}=setup();
  const actions=[],stage={addEventListener(name,fn){this[name]=fn;}};
  c.moveViewer=n=>actions.push(n);c.bindViewerSwipe644(stage);
  const point=(x,y,id=1)=>({clientX:x,clientY:y,identifier:id});
  const start=(n=1)=>stage.touchstart({touches:Array(n).fill(point(0,0))});
  const end=(x,y,id)=>stage.touchend({touches:[],changedTouches:[point(x,y,id)]});
  start();end(61,320);start();end(55,0);start();end(-90,70);
  start(2);end(120,0);start();end(-90,0,2);start();stage.touchcancel();end(-80,0);
  start();state.viewerSequence++;end(-80,0);
  start();c.zoomIsActive=()=>true;end(100,0);c.zoomIsActive=()=>false;
  start();c.viewerZoom.multiUntil=Infinity;end(100,0);c.viewerZoom.multiUntil=0;
  assert.deepEqual(actions,[]);
  start();end(-80,12);start();end(100,14);
  assert.deepEqual(actions,[1,-1]);
});
