import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const src=readFileSync(new URL('../src/modules/together.js',import.meta.url),'utf8');
const app=readFileSync(new URL('../src/app.js',import.meta.url),'utf8');
function fixture(overrides={}){
  const ctx=vm.createContext({state:{news:[],pins:[]},paintNewsSummary(){},...overrides});
  vm.runInContext(readFileSync(new URL('../src/modules/stickers.js',import.meta.url),'utf8')+src,ctx);
  for(const name of ['notifyPrefs','checkinBody']){
    vm.runInContext(app.match(new RegExp('^      function '+name+'\\([^]*?^      }','m'))[0],ctx);
  }
  return ctx;
}

test('comments show every target in order regardless of historic read metadata',()=>{
  const c=fixture();
  c.state.news=Array.from({length:45},(_,i)=>({type:'reaction',postId:'p',commentId:String(i)}));
  for(const [postId,commentId,unread] of [['p','a',false],['p','b',true],['q','c',true],['p','d',true]]){
    c.state.news.push({type:'comment',postId,commentId,unread});
  }
  c.state.newsFilter='comment';
  assert.deepEqual(Array.from(c.newsGroups(),g=>Array.from(g,n=>n.commentId)),[['a'],['b'],['c'],['d']]);
  c.state.newsFilter='all';
  assert.equal(c.newsGroups().length,5);
  c.state.newsFilter='reaction';
  assert.equal(c.newsGroups()[0].length,45);
});

test('care entries collapse in all news without hiding individual records in the care filter',()=>{
  const c=fixture();
  c.state.news=[{type:'care'},{type:'post'},{type:'care'},{type:'answer'}];
  c.state.newsFilter='all';
  assert.deepEqual(Array.from(c.newsGroups(),g=>g.length),[2,1,1]);
  c.state.newsFilter='care';
  assert.equal(c.newsGroups().length,2);
});

test('reply clears only the matching reminder, retaining the independent bookmark',()=>{
  const c=fixture();
  c.state.pins=['later','keep'].flatMap(kind=>['a','b'].map(commentId=>({kind,postId:'p',commentId})));
  c.forgetLater('p','a');
  c.state.newsFilter='later';
  assert.deepEqual(Array.from(c.newsGroups(),g=>g[0].commentId),['b']);
  c.state.newsFilter='keep';
  assert.equal(c.newsGroups().length,2);
});

test('legacy comment preference migrates once, separate choices and privacy survive',()=>{
  let prefs={comment:false};
  const c=fixture({NOTIFY_KEY:'k',currentUserId:()=> 'A',storageGet:()=>JSON.stringify(prefs)});
  assert.equal(c.notifyPrefs().reaction,false);
  prefs={comment:false,reaction:true,hidePreview:true};
  assert.equal(c.notifyPrefs().reaction,true);
  assert.equal(c.notifyPrefs().comment,false);
  assert.equal(c.notifyPrefs().hidePreview,true);
});

test('check-in accepts a wish alone and still supports a plain note',()=>{
  const c=fixture();
  assert.equal(c.checkinBody('산책','',''),'산책');
  c.state.checkinWish='도움이 필요해';
  assert.equal(c.checkinBody('','',''),'지금 내 마음 · 도움이 필요해');
});


test('mixed-version comment metadata never hides older comments or reorders the timeline',()=>{
  const c=fixture(),s=c.state;
  s.newsFilter='comment';
  s.news=Array.from({length:53},(_,i)=>({type:'comment',postId:'p',commentId:String(i),unread:i%2===0}));
  const ids=()=>Array.from(c.newsGroups(),g=>g[0].commentId);
  const expected=s.news.map(n=>n.commentId);
  assert.deepEqual(ids(),expected);
  s.news.forEach(n=>n.unread=false);
  assert.deepEqual(ids(),expected);
  s.news.forEach(n=>delete n.unread);
  assert.deepEqual(ids(),expected);
});

test('updated and deleted comments reconcile private previews without touching other records',()=>{
  const c=fixture();
  c.state.pins=[{postId:'p',commentId:'a'},{postId:'p',commentId:'b'},{postId:'q',commentId:'z'}];
  c.state.news=c.state.pins.map(n=>({...n,type:'comment',unread:true}));
  c.reconcileThread({id:'p',comments:[{id:'a',content:'새 문장'},{id:'b',deleted:true}]});
  assert.deepEqual(Array.from(c.state.pins,p=>p.commentId),['a','z']);
  assert.equal(c.state.pins[0].preview,'새 문장');
  assert.equal(c.state.news[1].preview,'삭제된 댓글이야.');
  assert.equal(c.state.news[2].preview,undefined);
  assert.ok(c.state.news.every(n=>n.unread),'no receipt writes for legacy events');
});

test('photo and wish changes invalidate the header independently from replies',()=>{
  const c=fixture();
  const post={title:'오늘 한 줄 체크인',body:'지금 내 마음 · 안아 줘',images:[{id:'a'}]};
  assert.notEqual(c.threadHeaderKey(post),c.threadHeaderKey({...post,images:[{id:'b'}]}));
  assert.notEqual(c.threadHeaderKey(post),c.threadHeaderKey({...post,body:'지금 내 마음 · 들어줬으면 해'}));
  assert.equal(c.threadHeaderKey(post),c.threadHeaderKey({...post,comments:[{}]}));
});

test('blurring a reply does not replace the send button text under a WebKit tap',()=>{
  let mutations=0, label='등록', draft;
  const send={get textContent(){return label;},set textContent(value){mutations++;label=value;}};
  const ctx=vm.createContext({state:{replyTargets:{},threadStore:{}},text(){},draftFor:()=>draft,navigator:{}});
  vm.runInContext(readFileSync(new URL('../src/modules/conversation.js',import.meta.url),'utf8'),ctx);
  ctx.draftFor=()=>draft;
  const input={dataset:{postId:'p'},closest:()=>({querySelector:()=>send})};
  ctx.replyStatus(input);assert.equal(mutations,0);
  draft={operation:'op'};ctx.replyStatus(input);ctx.replyStatus(input);
  assert.equal(label,'재시도');assert.equal(mutations,1);
});

test('discussion uses the live comment total independent of either reader',()=>{
  const c=vm.createContext({});
  vm.runInContext(app.match(/^      function commentCountLabel\([^]*?^      }/m)[0],c);
  for(const unreadCount of [0,1,7,undefined]){
    assert.equal(c.commentCountLabel({commentState:{count:7,unreadCount}}),'댓글 7개');
  }
  assert.equal(c.commentCountLabel({comments:[{deleted:true},{id:'c'}]}),'댓글 1개');
  assert.equal(c.commentCountLabel({commentState:{count:0},comments:[{deleted:true}]}),'댓글 쓰기');
});

test('no comment receipt writes, while post visibility and explicit handover remain separate',()=>{
  const read=name=>readFileSync(new URL('../src/modules/'+name+'.js',import.meta.url),'utf8');
  const flows=[app,src,...['conversation','pwa','newposts','duo','nursery'].map(read)].join('\n');
  assert.doesNotMatch(flows,/api(?:ViewCommentsV630|MarkCommentsReadV260|MarkCommentsReadV280)|watchUnread\(|\.unreadCount\b|\.unread\b/);
  assert.ok(read('conversation').includes('watchNewPosts()'));
  assert.match(read('newposts'),/apiSeePostsV680/);
  assert.match(read('conversation'),/apiConfirmHandoverV630/);
});

test('home actions keep their order above incoming news and never take private shortcut space',()=>{
  const html=readFileSync(new URL('../src/index.template.html',import.meta.url),'utf8');
  const at=id=>html.indexOf('id="'+id+'"');
  const ids=['openNews','pregActions','openNursery','homeShift','quickWrite','quickPhoto','quickLine','sharedQueue','homeHandover','partnerNew','summaryChecklist'];
  ids.forEach((id,i)=>assert.ok(at(id)>=0&&(!i||at(id)>at(ids[i-1])),id));
  for(const id of ['newsShortcuts','unreadNews','keptNews','laterNews','nextNews'])assert.equal(at(id),-1);
  const menu=html.slice(at('newsFilter'),at('refreshNews'));
  assert.deepEqual(Array.from(menu.matchAll(/option value="([^"]+)"/g),m=>m[1]).slice(0,2),['all','comment']);
  assert.doesNotMatch(menu,/value="unread"/);
  for(const item of ['fresh','handover','later','keep'])assert.ok(menu.includes('value="'+item+'"'));
});

test('removing the personal later reminder on reply never removes a kept comment',()=>{
  const c=fixture();
  c.state.pins=['later','keep'].map(kind=>({postId:'p',commentId:'b',kind}));
  c.state.newsSummary={later:1,keep:1};
  c.state.visibleMarks=new Map([['b',['keep','later']]]);
  c.forgetLater('p','other');
  assert.equal(c.state.pins.length,2);
  c.forgetLater('p','b');
  assert.equal(c.state.pins[0].kind,'keep');
  assert.equal(c.state.pins.length,1);
  assert.deepEqual(c.state.visibleMarks.get('b'),['keep']);
  assert.deepEqual(c.state.newsSummary,{later:0,keep:1});
});
