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
