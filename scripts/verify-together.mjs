import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const src=readFileSync(new URL('../src/modules/together.js',import.meta.url),'utf8');
const app=readFileSync(new URL('../src/app.js',import.meta.url),'utf8');
function fixture(overrides={}){
  const ctx=vm.createContext({state:{news:[],pins:[]},paintNewsSummary(){},...overrides});
  vm.runInContext(src,ctx);
  for(const name of ['notifyPrefs','checkinBody']){
    vm.runInContext(app.match(new RegExp('^      function '+name+'\\([^]*?^      }','m'))[0],ctx);
  }
  return ctx;
}

test('unread filter runs before paging and preserves every comment target in a record',()=>{
  const c=fixture();
  c.state.news=Array.from({length:45},(_,i)=>({type:'reaction',postId:'p',commentId:String(i)}));
  for(const [postId,commentId,unread] of [['p','a',false],['p','b',true],['q','c',true],['p','d',true]]){
    c.state.news.push({type:'comment',postId,commentId,unread});
  }
  c.state.newsFilter='unread';
  assert.deepEqual(Array.from(c.newsGroups(),g=>Array.from(g,n=>n.commentId)),[['b','d'],['c']]);
  c.state.discussion={id:'p',post:{},back:'newsSheet',target:'b'};
  assert.equal(c.nextUnread().commentId,'c');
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


test('fast next unread advances through every target even before the read receipt arrives',()=>{
  const c=fixture(),s=c.state;
  s.news=['a','b','c'].map(commentId=>({type:'comment',commentId,postId:'p',unread:true}));
  s.discussion={back:'newsSheet',post:{},id:'p',target:'a'};
  for(const target of ['b','c','a']){
    assert.equal(c.nextUnread().commentId,target);
    s.discussion.target=target;
  }
  s.news[1].unread=false;
  assert.equal(c.nextUnread().commentId,'c');
  s.news[2].unread=false;
  assert.equal(c.nextUnread(),undefined);
});

test('updated and deleted comments reconcile private previews without touching other records',()=>{
  const c=fixture();
  c.state.pins=[{postId:'p',commentId:'a'},{postId:'p',commentId:'b'},{postId:'q',commentId:'z'}];
  c.state.news=c.state.pins.map(n=>({...n,type:'comment',unread:true}));
  c.reconcileThread({id:'p',comments:[{id:'a',content:'새 문장'},{id:'b',deleted:true}]});
  assert.deepEqual(Array.from(c.state.pins,p=>p.commentId),['a','z']);
  assert.equal(c.state.pins[0].preview,'새 문장');
  assert.equal(c.state.news[1].unread,false);
  assert.equal(c.state.news[2].unread,true);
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
