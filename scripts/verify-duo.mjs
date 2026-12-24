import {test} from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';

function fixture(){
  const store=new Map();
  const c=vm.createContext({
    id:'JISU', storageSet(key,value){store.set(key,value);return true;},
    storageGet:key=>store.get(key),removeDeviceDraft:key=>store.delete(key),
    currentUserId:()=>c.id
  });
  for(const file of ['duo','preparation','nursery']){
    vm.runInContext(readFileSync(new URL('../src/modules/'+file+'.js',import.meta.url),'utf8'),c);
  }
  return {c,store};
}
test('consultation drafts are member scoped and exclude the shared task list',()=>{
  const {c}=fixture();
  c.keepPrep('care',{version:2,dirty:true,provider:'A',tasks:[{title:'secret'}]});
  c.keepPrep('items',{memo:'B'});
  assert.equal(c.readPrep('care').tasks,undefined);
  assert.equal(c.readPrep('items').memo,'B');
  c.id='HAKONG';assert.equal(c.readPrep('care'),null);assert.equal(c.readPrep('items'),null);
  c.id='JISU';assert.equal(c.readPrep('care').version,2);
});
test('owner, shared and undated filters can exclude completed work',()=>{
  const {c}=fixture();
  const t={owner:'엄마',dueDate:'',done:false};
  assert.equal(c.taskMatches(t,'mine',false),false);
  c.id='HAKONG';assert(c.taskMatches(t,'mine',true));
  assert(c.taskMatches(t,'undated',true));
  assert(!c.taskMatches({...t,done:true},'undated',true));
  assert(c.taskMatches({...t,owner:'함께'},'shared',true));
});
test('changing the active care draft preserves the other memo without copying it',()=>{
  const {c,store}=fixture();
  const drafts={'수유':{type:'수유',memo:'milk'},'기저귀':{type:'기저귀',memo:'diaper'}};
  c.storeCareSet({type:'수유',drafts});
  assert.equal(c.readNursery().memo,'milk');
  delete drafts['수유'];c.storeCareSet({type:'수유',drafts});
  assert.equal(c.readNursery().memo,'diaper');
  assert(!store.get(c.nurseryKey()).includes('milk'));
});
test('question markers leave legacy text intact and only carry opted-in lines',()=>{
  const {c}=fixture();
  const q=c.questionLines('  [물어볼 것] 비용\n\n[물어봄] 일정\n[다음에] 결과');
  assert.equal(q[0].body,'[물어볼 것] 비용');
  assert.equal(q[1].status,'물어봄');
  assert.equal(q[2].index,3);
  assert.equal(q.filter(x=>x.status==='다음에')[0].body,'결과');
});
test('feed grouping stops at midnight, handover or a personal line and defers mounting',()=>{
  const {c}=fixture();
  c.duoNode=(tag,label)=>({label,dataset:{},children:[],appendChild(node){this.children.push(node);}});
  c.postCard=()=>{throw Error('premature render');};
  const care={commentState:{count:3,unreadCount:1},id:'x',title:'[육아] 수유',recordDate:'2026-12-22'};
  for(const other of [{title:'[육아] 인수인계'},{title:'오늘 한 줄 체크인'},{recordDate:'2026-12-21'}]){
    const feed=c.duoNode('main');
    assert.equal(c.appendHomeGroup(feed,[care,care,{...care,...other}],0,new Set()),1);
    assert.equal(feed.children[0].children.length,1);
    const label=feed.children[0].children[0].children[0].label;
    assert.match(label,/댓글 6/);
    assert.doesNotMatch(label,/새 댓글/);
  }
});

test('changing only the title keeps a concurrent claim and completion',()=>{
  const {c}=fixture();
  const old={id:'a',owner:'엄마',title:'예약',dueDate:'',note:'',done:false};
  const draft={...old,baseFields:c.taskValues(old),title:'예약하기'};
  const latest={...old,owner:'아빠',done:true,note:'다음 주'};
  const merged=c.mergeTaskFields(draft,latest);
  assert.equal(merged.overlap.length,0);
  assert.equal(merged.entry.title,'예약하기');
  assert.equal(merged.entry.owner,'아빠');
  assert.equal(merged.entry.done,true);
  assert.equal(merged.entry.note,'다음 주');
  assert.equal(latest.title,'예약');
});
test('only simultaneous changes to the same field need a choice',()=>{
  const {c}=fixture();
  const before={owner:'함께',title:'예약',note:'',dueDate:''};
  const draft={...before,owner:'엄마',note:'문의',baseFields:c.taskValues(before)};
  const latest={...before,owner:'아빠',dueDate:'2026-12-22'};
  const merged=c.mergeTaskFields(draft,latest);
  assert.deepEqual([...merged.overlap],['owner']);
  assert.equal(merged.entry.note,'문의');
  assert.equal(merged.entry.dueDate,latest.dueDate);
  assert.equal(c.mergeTaskFields(draft,{...latest,owner:'엄마'}).overlap.length,0);
});
test('restored preparation edits preserve untouched fields from the latest version',()=>{
  const {c}=fixture();
  const d={memo:'mine',owner:'old',touched:{memo:true}};
  const form={querySelectorAll:()=>[{name:'memo'},{name:'owner'}]};
  c.updateUntouched(d,{owner:'latest',memo:'old'},form);
  assert.equal(d.memo,'mine');assert.equal(d.owner,'latest');
});
test('monthly draft is private to its account and target month',()=>{
  const {c,store}=fixture();
  const key=c.monthDraftKey('2026-12');
  store.set(key,JSON.stringify({photoId:'x',caption:'우리',version:'a'}));
  assert.equal(c.readMonthDraft('2026-12').caption,'우리');
  assert.equal(c.readMonthDraft('2026-11'),null);
  c.id='HAKONG';assert.equal(c.readMonthDraft('2026-12'),null);
  store.set(c.monthDraftKey('2026-12'),'{');
  assert.equal(c.readMonthDraft('2026-12'),null);
});
