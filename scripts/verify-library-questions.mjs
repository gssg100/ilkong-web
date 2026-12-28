import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { test } from 'node:test';
import {buildPage} from './build-web.mjs';
const html=buildPage({compact:false});
function run(names,deps={}){
  const c=vm.createContext({Promise,JSON,...deps});
  names.forEach(name=>{
    const source=html.match(new RegExp('^      function '+name+'\\([^]*?^      }','m'))?.[0];
    assert.ok(source,'missing '+name);vm.runInContext(source,c);
  });return c;
}
const deferred=()=>{let resolve,reject;const promise=new Promise((a,b)=>{resolve=a;reject=b;});return {promise,resolve,reject};};
function fixture(kind='records'){
  const state={session:{token:'session-a',user:{id:'JISU'}},activeTab:kind,revision:'r1',homeApplyGeneration:0,recordSegment:'ALL'};
  const requests=[],renders=[];
  let question='우리 가족의 꿈?';
  const c=run(['libraryFilters','pagedSignature','pagedCache','pagedResponseIsCurrent','fetchPagedFeed','revisionNumber','noteOwnRevision','recordKey','showRecordsFresh','reloadRecords','syncRecords'],{
    Set,Number,Math,Object,String,captureFeedView:()=>({}),restoreFeedView(){},scrollFeedTop(){},renderLoadMore(){},el:()=>({classList:{toggle(){}}}),state,weeklyQuestion:()=>question,questionKey:q=>q,pagedRequest(op,args){const d=deferred();requests.push({op,args,...d});return d.promise;},
    errorMessage:e=>e.message,renderPosts:()=>renders.push(true),
  });return {c,state,requests,renders,setQuestion:value=>{question=value;}};
}
test('server search sends combined filters and appends only a requested result page',async()=>{
  const f=fixture();Object.assign(f.state,{recordSegment:'JISU',catFilter:'MOOD:🥰',searchQuery:'별빛',monthFilter:'2026-10'});
  const promise=f.c.fetchPagedFeed('records',false);
  assert.equal(f.requests.length,1);assert.equal(f.requests[0].op,'search_posts');assert.equal(f.requests[0].args.limit,20);
  assert.equal(f.requests[0].args.filters.query,'별빛');assert.equal(f.requests[0].args.filters.author,'JISU');assert.equal(f.requests[0].args.filters.mood,'🥰');
  f.requests[0].resolve({posts:[{id:'a'}],total:21,nextOffset:1,hasMore:true,revision:'r1'});await promise;
  const next=f.c.fetchPagedFeed('records',true);assert.equal(f.requests[1].args.offset,1);
  f.requests[1].resolve({posts:[{id:'b'}],total:21,nextOffset:2,hasMore:true,revision:'r1'});await next;
  assert.deepEqual(Array.from(f.state.pagedFeeds.records.posts,p=>p.id),['a','b']);assert.equal(f.state.pagedFeeds.records.total,21);
});
test('the photo view sends the month and active author or favorite filters with photo-only paging',async()=>{
  const f=fixture();
  Object.assign(f.state,{recordView:'photos',recordSegment:'HAKONG',monthFilter:'2023-02',searchQuery:'산책'});
  const first=f.c.fetchPagedFeed('records',false);
  assert.equal(f.requests[0].args.filters.photo,true);
  assert.equal(f.requests[0].args.filters.month,'2023-02');
  assert.equal(f.requests[0].args.filters.author,'HAKONG');
  assert.equal(f.requests[0].args.filters.query,'산책');
  f.requests[0].resolve({posts:[],total:0,nextOffset:0,hasMore:false,revision:'r1'});
  await first;
  f.state.recordView='list';
  assert.equal(f.c.libraryFilters().photo,false);
  assert.equal(f.c.libraryFilters().month,'2023-02');
  assert.equal(f.c.libraryFilters().author,'HAKONG');
});
test('photo months preserve server order and original indexes without duplicate or missing image IDs',()=>{
  const december={id:'dec',recordDate:'2026-12-02',images:[{id:'b'},null,{id:'a'}]};
  const november={id:'nov',recordDate:'2026-11-01',images:[{id:'a'},{id:'c'}]};
  const c=run(['photosByRecordMonth']);
  const actual=c.photosByRecordMonth([december,november,{id:'old',images:[{id:'d'}]}]);
  assert.deepEqual(Array.from(actual,([month,photos])=>[month,Array.from(photos,item=>[item.photoId,item.post.id,item.index])]),[
    ['2026-12',[['b','dec',0],['a','dec',2]]],
    ['2026-11',[['c','nov',1]]],
    ['',[['d','old',0]]]
  ]);
});
test('rapid filter changes discard the older response and never overwrite the new results',async()=>{
  const f=fixture();const old=f.c.fetchPagedFeed('records',false);f.state.searchQuery='새 검색';const fresh=f.c.fetchPagedFeed('records',false);
  f.requests[1].resolve({posts:[{id:'new'}],total:1,nextOffset:1,revision:'r1'});await fresh;
  f.requests[0].resolve({posts:[{id:'old'}],total:1,nextOffset:1,revision:'r1'});await old;
  assert.deepEqual(Array.from(f.state.pagedFeeds.records.posts,p=>p.id),['new']);assert.equal(f.renders.length,1);
});
test('late responses after logout or account switch cannot repopulate the private feed',async()=>{
  for(const nextSession of [null,{token:'session-b',user:{id:'HAKONG'}}]){
    const f=fixture();const pending=f.c.fetchPagedFeed('records',false);const cache=f.state.pagedFeeds.records;
    f.state.session=nextSession;f.state.pagedFeeds={};f.requests[0].resolve({posts:[{id:'private'}],total:1,nextOffset:1});await pending;
    assert.equal(cache.posts.length,0);assert.equal(f.renders.length,0);assert.equal(Object.keys(f.state.pagedFeeds).length,0);
  }
  assert.match(html,/state\.pagedFeeds=\{\};\s*state\.questionAnswerBusy=false/);
});
const tick=()=>new Promise(resolve=>setImmediate(resolve));
const page=(from,to,revision,hasMore=true,total=100)=>({posts:Array.from({length:to-from},(_,i)=>({id:'p'+(from+i)})),total,nextOffset:to,hasMore,revision});
test('a changed revision during pagination rereads the visible range without duplicates or gaps',async()=>{
  const f=fixture();let pending=f.c.fetchPagedFeed('records',false);f.requests[0].resolve(page(0,20,'r1'));await pending;
  pending=f.c.fetchPagedFeed('records',true);
  // One new post on top shifted everything down, so the next page starts with a repeated row.
  f.requests[1].resolve(page(19,39,'r2'));await tick();
  assert.equal(f.requests[2].args.offset,0);assert.equal(f.requests[2].args.limit,40);
  f.requests[2].resolve({...page(0,39,'r2'),posts:[{id:'new'},...page(0,39,'r2').posts]});await pending;
  const cache=f.state.pagedFeeds.records,ids=Array.from(cache.posts,p=>p.id);
  assert.equal(ids.length,40);assert.equal(new Set(ids).size,40);assert.equal(ids[0],'new');assert.equal(ids[39],'p38');assert.equal(cache.revision,'r2');assert.equal(cache.loading,false);
});
test('a partner change keeps the loaded records and only offers the new content',async()=>{
  const f=fixture();f.state.activeTab='records';f.state.revision='supabase-live-1-rd1';
  let pending=f.c.fetchPagedFeed('records',false);f.requests[0].resolve(page(0,20,'supabase-live-1-rd1'));await pending;
  const cache=f.state.pagedFeeds.records;f.state.revision='supabase-live-2-rd1';f.state.homeApplyGeneration=5;
  assert.equal(cache.signature,f.c.pagedSignature('records'));
  // Only a read receipt changed: the first page is identical, so nothing is announced.
  f.c.syncRecords();f.requests[1].resolve(page(0,20,'supabase-live-2-rd1'));await tick();
  assert.equal(!!cache.fresh,false);assert.equal(cache.posts.length,20);
  f.state.revision='supabase-live-3-rd1';f.c.syncRecords();
  f.requests[2].resolve({...page(0,19,'supabase-live-3-rd1'),posts:[{id:'new'},...page(0,19,'x').posts],total:101});await tick();
  assert.equal(cache.fresh,true);assert.equal(cache.posts[0].id,'p0');
});
test('my own comment does not mark the list as changed, but a skipped revision does',()=>{
  const f=fixture();f.state.revision='supabase-live-7-rd1';
  f.state.pagedFeeds={records:{revision:'supabase-live-7-rd1',posts:[]}};
  f.c.noteOwnRevision('supabase-live-8-rd1');assert.equal(f.state.pagedFeeds.records.revision,'supabase-live-8-rd1');
  f.c.noteOwnRevision('supabase-live-10-rd1');assert.equal(f.state.pagedFeeds.records.revision,'supabase-live-8-rd1');assert.equal(f.state.revision,'supabase-live-10-rd1');
});
test('failures retain previous pages and expose retry state without claiming zero matches',async()=>{
  const f=fixture();let pending=f.c.fetchPagedFeed('records',false);f.requests[0].resolve({posts:[{id:'a'}],total:2,nextOffset:1,hasMore:true,revision:'r1'});await pending;
  pending=f.c.fetchPagedFeed('records',true);f.requests[1].reject(new Error('network offline'));await pending;
  const cache=f.state.pagedFeeds.records;assert.equal(cache.posts.length,1);assert.equal(cache.total,2);assert.equal(cache.error,'network offline');assert.equal(cache.loading,false);assert.equal(cache.hasMore,true);
});
test('question pages include a separately checked current weekly question with matching revisions',async()=>{
  const f=fixture('question');const pending=f.c.fetchPagedFeed('question',false);
  assert.equal(f.requests.length,2);assert.equal(f.requests[1].args.questionKey,'우리 가족의 꿈?');
  f.requests[0].resolve({groups:[],partners:[],total:30,nextOffset:10,hasMore:true,revision:'r1'});
  f.requests[1].resolve({groups:[{questionKey:'weekly',authors:[]}],revision:'r1'});await pending;
  assert.equal(f.state.pagedFeeds.question.weekly.questionKey,'weekly');assert.equal(f.state.pagedFeeds.question.total,30);
});
function weeklySchedule(){
  let now=Date.parse('2026-11-22T15:00:00Z');
  class Clock extends Date {
    constructor(...args){ super(...(args.length?args:[now])); }
  }
  const state={home:{app:{pregnancy:{phase:'PREGNANCY'}}}};
  const c=run(['calendarDay','toKst','pad2','kstDateString','today','weeklyQuestion','questionKey'],{Date:Clock,KST_OFFSET_MIN:540,state});
  vm.runInContext(html.match(/^      var PUBLISHED_QUESTIONS_START=[^]*?(?=^      function weeklyQuestion)/m)[0],c);
  return {c,state,at(time){now=time;return c.weeklyQuestion();}};
}
const firstMonday=Date.parse('2026-11-22T15:00:00Z');
const weekMs=7*86400000;

test('all 104 KST weeks cover Monday to Sunday and preserve the three published prompts',()=>{
  const {c,at}=weeklySchedule();
  const published=['일콩이와 함께 만들고 싶은 우리 집만의 작은 전통은?','이번 주말에 잠깐 바람 쐬러 간다면 어디가 좋을까?','추워지니까 집에 오자마자 뭐부터 하게 돼?'];
  assert.deepEqual(Array.from(c.PUBLISHED_QUESTIONS),published);
  const schedule=[...published,...c.WAITING_QUESTIONS,...c.FAMILY_QUESTIONS];
  assert.equal(schedule.length,104);
  assert.equal(schedule[3],'오늘 일콩이에게 잠들기 전에 한마디 들려준다면, 뭐라고 하고 싶어?');
  const all=[...schedule,...c.BABY_QUESTIONS,c.FIRST_MEETING_QUESTION];
  assert.equal(new Set(all.map(c.questionKey)).size,all.length);
  for(const q of all.slice(3)){
    assert.match(q,/일콩/);
    assert.ok(q===q.trim() && !/[\r\n]/.test(q) && q.endsWith('?'),q);
  }
  assert.equal(at(firstMonday-1),'');
  schedule.forEach((q,index)=>{
    assert.equal(at(firstMonday+weekMs*index),q);
    assert.equal(at(firstMonday+weekMs*(index+1)-1),q);
  });
  assert.equal(at(firstMonday+104*weekMs),'');
});
test('birth registration on any weekday, including late registration, switches next Monday and then uses actual age',()=>{
  for(const delay of [0,4,16,70,390]){
    for(let weekday=0;weekday<7;weekday++){
      const {c,state,at}=weeklySchedule();
      const registrationWeek=15+Math.ceil(delay/7);
      const monday=firstMonday+registrationWeek*weekMs;
      const recorded=monday+weekday*86400000+9*3600000;
      const birth=recorded-delay*86400000;
      const dateKey=time=>new Date(time).toISOString().slice(0,10);
      const seen=new Set();
      for(let n=0;n<104;n++){
        const time=firstMonday+n*weekMs;
        const q=at(time);
        if(n===registrationWeek){
          state.home.app.pregnancy={phase:'BORN',birthDate:dateKey(birth),birthRecordedOn:dateKey(recorded)};
        }
        assert.equal(at(time+weekMs-1),q);
        assert.ok(q && !seen.has(q),q);seen.add(q);
        if(n===registrationWeek+1) assert.equal(q,c.FIRST_MEETING_QUESTION);
        if(n===registrationWeek+2){
          const age=Math.floor((time+9*3600000-birth)/weekMs);
          assert.equal(q,c.BABY_QUESTIONS[age-1]||c.FAMILY_QUESTIONS[n-3-c.WAITING_QUESTIONS.length]);
        }
      }
    }
  }
});
test('legacy birth records use the actual birthday and missing or invalid dates do not trigger birth questions',()=>{
  const {c,state,at}=weeklySchedule();
  const monday=Date.parse('2027-03-07T15:00:00Z');
  for(const pregnancy of [null,{phase:'BORN',birthDate:'invalid'},{phase:'PREGNANCY',birthDate:'2027-03-03'}]){
    state.home.app.pregnancy=pregnancy;assert.equal(at(monday),c.FAMILY_QUESTIONS[0]);
  }
  state.home.app.pregnancy={phase:'BORN',birthDate:'2027-03-03'};
  assert.equal(at(monday),c.FIRST_MEETING_QUESTION);
  assert.equal(at(monday+weekMs),c.BABY_QUESTIONS[0]);
});
test('the home prompt and question tab show the same prompt and hide its actions when none is scheduled',()=>{
  let question='새 질문?';
  const buttons={answerQuestionBtn:{addEventListener(){}},refreshQuestions:{addEventListener(){}}};
  const home={hidden:true};
  const head={querySelector:id=>buttons[id.slice(1)],insertAdjacentHTML(position,markup){this.innerHTML+=markup;}};
  const c=run(['renderWeeklyPrompt','renderQuestionHead'],{
    renderQuestionCalendar(){},el:id=>id==='weeklyPrompt'?home:head,weeklyQuestion:()=>question,
    show:node=>{node.hidden=false;},hide:node=>{node.hidden=true;},
    pagedCache:()=>({signature:'old',weekly:{authors:[]}}),pagedSignature:()=>'new',escapeHtml:value=>value,
    refreshPagedFeed(){}
  });
  c.renderWeeklyPrompt({phase:'BORN'});
  c.renderQuestionHead();
  assert.equal(home.hidden,false);
  assert.equal(home.__ilkongQuestion,question);
  assert.ok(head.innerHTML.includes(question));
  assert.equal(buttons.answerQuestionBtn.disabled,true,'an earlier week cannot provide the new answer state');
  question='';
  c.renderWeeklyPrompt();
  c.renderQuestionHead();
  assert.equal(home.hidden,true);
  assert.equal(home.__ilkongQuestion,'');
  assert.match(head.innerHTML,/지난 질문과 답변/);
  assert.doesNotMatch(head.innerHTML,/answerQuestionBtn/);
});
test('a request from the prior week cannot become current and the history still loads without a scheduled question',async()=>{
  const f=fixture('question');
  const old=f.c.fetchPagedFeed('question',false);
  const oldCache=f.state.pagedFeeds.question;
  f.setQuestion('');
  const history=f.c.fetchPagedFeed('question',false);
  assert.equal(f.requests.length,3);
  assert.equal(f.requests[2].args.questionKey,undefined);
  f.requests[2].resolve({groups:[{questionKey:'past'}],revision:'r1'});
  assert.equal(await history,true);
  f.requests[0].resolve({groups:[],revision:'r1'});
  f.requests[1].resolve({groups:[{questionKey:'old'}],revision:'r1'});
  assert.equal(await old,false);
  assert.equal(oldCache.weekly,null);
  assert.equal(f.state.pagedFeeds.question.groups[0].questionKey,'past');
  assert.equal(f.state.pagedFeeds.question.weekly,null);
});
test('loading more after midnight restarts at page one and explicitly checks the new question',async()=>{
  const f=fixture('question');
  const saturday=f.c.fetchPagedFeed('question',false);
  f.requests[0].resolve({groups:[{questionKey:'past'}],nextOffset:10,hasMore:true,revision:'r1'});
  f.requests[1].resolve({groups:[],revision:'r1'});
  await saturday;

  f.setQuestion('월요일 질문?');
  const monday=f.c.fetchPagedFeed('question',true);
  assert.equal(f.requests[2].args.offset,0);
  assert.equal(f.requests[3].args.questionKey,'월요일 질문?');
  const group={questionKey:'월요일 질문?',authors:[{authorId:'JISU',post:{id:'existing-answer'}}]};
  f.requests[2].resolve({groups:[group],nextOffset:10,hasMore:true,revision:'r2'});
  f.requests[3].resolve({groups:[group],revision:'r2'});
  assert.equal(await monday,true);
  assert.equal(f.state.pagedFeeds.question.weekly.authors[0].post.id,'existing-answer');
});
test('the current answer section is rendered once even when the history page also contains it',()=>{
  const current={questionKey:'current?',questionText:'current?',authors:[]};
  const previous={questionKey:'previous?',questionText:'previous?',authors:[]};
  const cache={signature:'current',groups:[current,previous],weekly:current};
  const feed={children:[],appendChild(node){this.children.push(node);}};
  const c=run(['renderPagedFeed'],{
    state:{activeTab:'question'},pagedCache:()=>cache,pagedSignature:()=>'current',
    el:id=>id==='feed'?feed:{},hide(){},captureLoadedImageSources(){},text(){},renderQuestionHead(){},renderLoadMore(){},
    weeklyQuestion:()=>current.questionText,questionKey:q=>q,questionGroupCard:(group,store,isWeekly)=>({group,isWeekly})
  });
  assert.equal(c.renderPagedFeed(),true);
  assert.deepEqual(feed.children.map(card=>[card.group.questionKey,card.isWeekly]),[['current?',true],['previous?',false]]);
});
test('an answer added since the question view loaded opens the existing edit instead of a new draft',async()=>{
  const pending=deferred(), calls=[];
  const state={session:{token:'a'},questionAnswerBusy:false};
  const existing={id:'newly-saved'};
  const c=run(['openWeeklyAnswer'],{
    state,questionKey:q=>q,pagedRequest(op,args){calls.push([op,args.questionKey]);return pending.promise;},
    answerFor:(group,user)=>group.authors.find(answer=>answer.authorId===user),currentUserId:()=>'JISU',
    findPost:()=>null,openEditComposer:post=>calls.push(post.id)
  });
  const opened=c.openWeeklyAnswer('같은 질문?');
  pending.resolve({groups:[{authors:[{authorId:'JISU',post:existing}]}]});
  await opened;
  assert.deepEqual(calls,[['question_groups','같은 질문?'],'newly-saved']);
  assert.equal(state.questionAnswerBusy,false);
});
test('new question answers preserve an existing draft and completed answers open the existing edit flow',()=>{
  const state={session:{token:'a'},images:[],composerMode:'create'}, nodes={postBody:{value:'작성 중'},postTitle:{value:''}};
  const events=[];const c=run(['openWeeklyAnswer'],{state,el:id=>nodes[id],openComposer:()=>events.push('open'),toast:()=>events.push('notice'),composerDraftLocked:()=>false,scheduleDraftSave:()=>events.push('draft'),findPost:()=>null,openEditComposer:p=>events.push(p.id)});
  c.openWeeklyAnswer('질문?',null,true);assert.equal(nodes.postBody.value,'작성 중');assert.deepEqual(events,['open','notice']);
  nodes.postBody.value='';events.length=0;c.openWeeklyAnswer('질문?',null,true);assert.equal(nodes.postBody.value,'Q. 질문?\nA. ');assert.deepEqual(events,['open','draft']);
  c.openWeeklyAnswer('질문?',{id:'existing'},true);assert.equal(events.at(-1),'existing');
});
test('question grouping keys normalize whitespace and case while post lookup includes older paged answers',()=>{
  const state={pagedFeeds:{question:{groups:[{authors:[{post:{id:'latest'}}]}],weekly:null,histories:{q:{posts:[{id:'older'}]}}}},home:{posts:[]}};
  const c=run(['questionKey','findPost'],{state});assert.equal(c.questionKey('  Our  family?\n'),'our family?');
  assert.equal(c.findPost('latest').id,'latest');assert.equal(c.findPost('older').id,'older');assert.equal(c.findPost('missing'),null);
});
test('records and questions have no implicit full-feed download path',()=>{
  assert.doesNotMatch(html.match(/^      function activateTab\([^]*?^      }/m)[0],/ensureAllPostsForLibrary/);
  assert.doesNotMatch(html.match(/^      function scheduleSearchApply\([^]*?^      }/m)[0],/ensureAllPostsForLibrary/);
  assert.match(html,/loadAllRecords'\)\.addEventListener\('click',refreshPagedFeed\)/);
});

test('comment saves re-read the loaded filtered range, including sticker candidates and photos',async()=>{
  for(const n of [19,20,21,40])for(const query of ['가상산책','[푹 자]']){
    const f=fixture();
    Object.assign(f.state,{searchQuery:query,monthFilter:'2026-11',recordView:query[0]==='['?'photos':'list'});
    const all=Array.from({length:n},(_,i)=>({id:'p'+(i+1)}));
    const result=(offset,limit,rows,revision)=>({
      posts:rows.slice(offset,offset+limit),revision,total:rows.length,
      hasMore:rows.length>offset+limit,nextOffset:Math.min(offset+limit,rows.length)
    });
    async function answer(rows,revision){
      const {resolve,args:{filters,offset,limit}}=f.requests.at(-1);
      assert.equal(filters.query,query);assert.equal(filters.month,'2026-11');
      assert.equal(filters.photo,query[0]==='[');
      resolve(result(offset,limit,rows,revision));await f.c.pagedCache('records').promise;
    }
    f.c.fetchPagedFeed('records',false);await answer(all,'live-1');
    if(n===40){f.c.fetchPagedFeed('records',true);await answer(all,'live-1');}
    for(const [rows,revision] of [[all.slice(1),'live-2'],[all,'live-3']]){
      const depth=Math.max(20,f.c.pagedCache('records').posts.length);
      f.c.noteOwnRevision(revision,true);
      assert.equal(f.requests.at(-1).args.offset,0);
      assert.equal(f.requests.at(-1).args.limit,depth);
      await answer(rows,revision);
      while(f.c.pagedCache('records').hasMore){
        f.c.fetchPagedFeed('records',true);await answer(rows,revision);
      }
      assert.deepEqual(Array.from(f.c.pagedCache('records').posts,p=>p.id),rows.map(p=>p.id));
      assert.equal(f.c.pagedCache('records').total,rows.length);
    }
    const before=f.requests.length;
    f.c.noteOwnRevision('live-4');
    assert.equal(f.c.pagedCache('records').revision,'live-4');
    assert.equal(f.requests.length,before,'reaction-only responses do not requery text searches');
  }
});
test('out-of-order append, earlier refresh and retry never replace a newer comment search',async()=>{
  const {c,state,requests}=fixture();
  state.searchQuery='산책';
  const first=c.fetchPagedFeed('records',false);requests[0].resolve(page(0,20,'live-1'));await first;
  const append=c.fetchPagedFeed('records',true);
  c.noteOwnRevision('live-2',true);
  const refresh=c.pagedCache('records').promise;
  c.noteOwnRevision('live-3',true);
  const fresh=c.pagedCache('records');
  assert.deepEqual(requests.slice(1).map(r=>[r.args.offset,r.args.limit]),[[20,20],[0,40],[0,40]]);
  requests[3].reject(new Error('offline'));await fresh.promise;
  assert.equal(fresh.retryRange.count,40);
  assert.equal(fresh.revision,'live-1');assert.equal(fresh.posts.length,20);
  c.noteOwnRevision('live-4',true);
  assert.equal(requests[4].args.limit,40);
  requests[4].resolve(page(2,42,'live-4'));await c.pagedCache('records').promise;
  requests[2].resolve(page(1,41,'live-2'));requests[1].resolve(page(20,40,'live-1'));
  await Promise.all([append,refresh]);
  const current=c.pagedCache('records');
  assert.equal(current.posts[0].id,'p2');assert.equal(current.posts.length,40);
  assert.equal(current.revision,'live-4');assert.equal(current.retryRange,undefined);
});
test('comment retry outside the visible feed invalidates a saved text search only on return',async()=>{
  const {c,state,requests}=fixture();
  state.searchQuery='산책';
  const first=c.fetchPagedFeed('records',false);requests[0].resolve(page(0,20,'live-1'));await first;
  state.activeTab='home';c.noteOwnRevision('live-2',true);
  assert.equal(requests.length,1);assert.equal(state.recordsStale,true);
  state.activeTab='records';c.syncRecords();
  assert.equal(requests[1].args.offset,0);
  requests[1].resolve(page(1,21,'live-2'));await c.pagedCache('records').promise;
  assert.equal(c.pagedCache('records').posts[0].id,'p1');
  assert.equal(state.recordsStale,false);
});
