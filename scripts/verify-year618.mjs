import {test} from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
const code=['duo','library','nursery','reactions','stickers','poststickers','year'].map(name=>readFileSync(new URL('../src/modules/'+name+'.js',import.meta.url),'utf8')).join('\n');
const flush=()=>new Promise(resolve=>setImmediate(resolve));
function node(tag){
  const names=new Set();
  return {
    tag,textContent:'',attrs:{},value:'',dataset:{},style:{},children:[],checked:false,
    get childElementCount(){return this.children.length;},
    get selectedIndex(){return this.children.findIndex(n=>n.value===this.value);},
    get words(){return [this.textContent,...this.children.map(x=>x.words)].join(' ');},
    classList:{toggle(k,v){if(v)names.add(k);else names.delete(k);},contains(k){return names.has(k);}},
    all(){return [this,...this.children.flatMap(x=>x.all())];},contains(v){return this.all().includes(v);},
    setAttribute(k,v){this.attrs[k]=v;},addEventListener(k,v){this[k]=v;},
    closest(){return this;},focus(){this.focused=true;},
    append(...nodes){for(const x of nodes)this.children.push(typeof x==='string'?Object.assign(node('text'),{textContent:x}):x);},
    appendChild(x){this.append(x);},replaceChildren(...xs){this.children=xs;},
    add(x){if(!this.children.length)this.value=x.value;this.append(x);}
  };
}
function month(key,patch={}){
  const care={days:0,feeds:0,meals:0,milkMl:0,milkMissing:0,foodGrams:0,foodMissing:0,diapers:0,wet:0,dirty:0,sleeps:0,sleepMinutes:0,legacy:0};
  return {month:key,days:1,posts:2,photos:1,entries:[],...patch,care:{...care,...patch.care},growth:{cm:null,kg:null,cmDay:'',kgDay:'',...patch.growth}};
}
const payload=(year='2024',count=3)=>({year,months:Array.from({length:count},(_,i)=>month(year+'-'+String(i+1).padStart(2,'0')))});
function fixture(){
  const loads=[],pages=[],discussions=[],visits=[],root=node('div'),sheet=node('div');
  const c=vm.createContext({
    state:{session:{token:'user1'},sheetReturn:{}},today:()=>'2024-03-17',text:(el,x)=>el.textContent=x,
    el:id=>id==='yearBody'?root:sheet,document:{createElement:node},
    openOverlaySheet(){},closeOverlaySheet(){},photoStrip:()=>node('photo'),
    show:n=>n.hidden=false,hide:n=>n.hidden=true,
    Option:function(textContent,value){return Object.assign(node('option'),{value,textContent});},
    calendarDay:v=>Number.isFinite(Date.parse(v))&&new Date(v).toISOString().slice(0,10)===v?1:NaN,
    openDiscussion:(...args)=>discussions.push(args),
    unwrap:x=>x,escapeHtml:s=>s.replaceAll('<','&lt;').replaceAll('>','&gt;'),
    callApi:(fn,args)=>new Promise(resolve=>loads.push({resolve,fn,args}))
  });
  vm.runInContext(code,c);
  c.openMonth=(...args)=>visits.push(args);
  c.pagedRequest=(op,args)=>new Promise((resolve,reject)=>pages.push({resolve,reject,op,args}));
  function get(id){return root.all().find(x=>x.id===id);}
  function submit(){get('yearFindPanel').children[0].onsubmit({preventDefault(){}});}
  async function open(data=payload()){
    c.openYear('','moreSheet');
    loads.at(-1).resolve(data);await flush();
  }
  return {c,get,loads,pages,open,submit,root,visits,discussions};
}
const post=id=>({id,recordDate:'2024-03-08',body:'<img> text',comments:[]});
const page=(id='p',offset=0,revision='r1')=>({posts:[post(id)],total:2,nextOffset:offset+1,hasMore:offset===0,revision});
test('annual data rejects gaps, duplicates, stale years, partial care and invalid measurement dates',()=>{
  const {c}=fixture();
  assert.ok(c.validYear(payload(),'2024',3));
  for(const mutate of [r=>r.year='2023',r=>r.months.pop(),r=>r.months[1].month='2024-01',r=>r.months[1].days=30,
    r=>r.months[0].care.sleepMinutes=1,r=>r.months[0].growth={kg:5,kgDay:'2024-02-01',cm:null},
    r=>r.months[0].entries=[{authorId:'JISU'},{authorId:'JISU'}]]){
    const data=payload();mutate(data);assert.equal(c.validYear(data,'2024',3),false);
  }
});
test('current year uses only elapsed months, one request and no post queries',async()=>{
  const {c,get,loads,pages,open,visits}=fixture();await open();
  assert.equal(loads.length,1);assert.equal(loads[0].fn,'apiYearV618');assert.equal(loads[0].args[1],'2024');
  assert.match(get('yearTotals').words,/3일.*6개.*3장/);
  assert.ok(get('yearNext').disabled);assert.equal(get('yearTrend').children.length,3);
  get('yearTrend').children[1].click();assert.deepEqual(visits,[['2024-02','yearSheet']]);
  assert.equal(pages.length,0);c.closeYear();assert.equal(get('yearTotals'),undefined);
});
test('older year, refresh and logout discard every late response',async()=>{
  const {c,get,loads,root}=fixture();
  c.openYear('2024');get('yearPrev').click();assert.equal(loads[1].args[1],'2023');
  loads[1].resolve(payload('2023',12));await flush();loads[0].resolve(payload());await flush();
  assert.equal(get('yearTrend').children.length,12);
  c.refreshYear();c.resetYear();loads[2].resolve(payload('2023',12));await flush();assert.equal(root.childElementCount,0);
  c.openYear('2024');c.state.session.token='user2';loads[3].resolve(payload());await flush();assert.equal(get('yearTrend'),undefined);
});
test('growth month dates are independent, quantities missing vs measured zero, monthly sleep duration',async()=>{
  const {get,open}=fixture(),data=payload();
  data.months[0]=month('2024-01',{care:{days:1,feeds:1,milkMissing:1,sleeps:1,sleepMinutes:905},growth:{kg:4.25,kgDay:'2024-01-03',cm:51,cmDay:'2024-01-28'}});
  data.months[1]=month('2024-02',{care:{days:1,feeds:1}});
  await open(data);
  const metric=get('yearMetric');
  const graph=k=>{metric.value=k;metric.onchange();return get('yearChartPanel').words;};
  assert.match(graph('milkMl'),/양 미입력 1회 제외/);
  assert.match(get('yearTrend').words,/1월.*—.*2월.*0 mL/);
  assert.match(graph('sleepMinutes'),/15시간 5분/);
  assert.match(graph('cm'),/01\.28 · 51 cm/);assert.match(graph('kg'),/01\.03 · 4.25 kg/);
});
test('a yearly graph sums included time and names the excluded minutes separately',async()=>{
  const {get,open}=fixture(),data=payload();
  data.months[0]=month('2024-01',{care:{days:1,sleeps:2,sleepMinutes:180,sleepOverlapMinutes:60}});
  data.months[1]=month('2024-02',{care:{days:1,sleeps:3,sleepMinutes:1,sleepOverlapMinutes:2}});
  await open(data);
  const metric=get('yearMetric');metric.value='sleepMinutes';metric.onchange();
  assert.match(get('yearChartPanel').words,/합계 3시간 1분 · 중복 1시간 2분 제외/);
  assert.match(get('yearTrend').words,/1월.*3시간.*2월.*1분/);
});
test('growth diary is reverse chronological with both partners, measured dates, photo only and text-safe captions',async()=>{
  const {get,open,root}=fixture(),data=payload();
  data.months[0].entries=[{authorId:'JISU',caption:'<script>test'},{authorId:'HAKONG',photoId:'image'}];
  data.months[1].growth={kg:4.25,kgDay:'2024-02-29',cm:null};
  await open(data);assert.equal(root.all().filter(n=>n.tag==='photo').length,0);
  get('yearDiary').click();get('yearChart').click();get('yearDiary').click();
  const cards=get('yearDiaryPanel').children.filter(x=>x.tag==='article');
  assert.equal(cards.length,2);assert.match(cards[0].words,/02\.29 · 몸무게 4.25 kg/);
  assert.ok(cards[1].all().some(n=>n.textContent==='<script>test'&&!n.innerHTML));
  assert.equal(root.all().filter(n=>n.tag==='photo').length,1);
});
test('year, month and all-time search support photos without touching the library filter',async()=>{
  const {get,open,pages,submit}=fixture();await open();get('yearFind').click();
  get('yearQuery').value='  test  ';get('yearPhotos').checked=true;submit();
  assert.equal(pages[0].op,'search_posts');
  assert.deepEqual({...pages[0].args.filters},{query:'test',photo:true,from:'2024-01-01',to:'2024-12-31'});
  get('yearMonth').value='02';submit();assert.deepEqual({...pages[1].args.filters},{query:'test',photo:true,month:'2024-02'});
  get('yearMonth').value='all';submit();assert.deepEqual({...pages[2].args.filters},{query:'test',photo:true});
  pages[0].resolve(page());pages[1].resolve(page());await flush();assert.equal(get('yearResults').childElementCount,0);
  pages[2].resolve(page());await flush();assert.equal(get('yearResults').childElementCount,1);
});
test('paging handles retries and detects changed revisions without mixing results',async()=>{
  const {get,open,pages,submit}=fixture();await open();get('yearFind').click();submit();
  pages[0].resolve(page());await flush();get('yearMore').click();assert.equal(pages[1].args.offset,1);
  pages[1].reject(Error());await flush();assert.match(get('yearSearchStatus').words,/불러오지 못했어/);assert.equal(get('yearResults').childElementCount,1);
  get('yearMore').click();pages[2].resolve(page('new',1,'r2'));await flush();
  assert.match(get('yearSearchStatus').words,/목록이 바뀌었어/);assert.equal(get('yearResults').childElementCount,0);
});
test('query edit invalidates an outstanding response and only opens live matching comments',async()=>{
  const {get,open,pages,submit,discussions}=fixture();await open();get('yearFind').click();submit();
  get('yearQuery').value='text';get('yearQuery').oninput();pages[0].resolve(page());await flush();
  assert.equal(get('yearResults').childElementCount,0);
  submit();const hit=page();hit.posts[0].comments=[{id:'old',deleted:true,content:'text'},{id:'new',content:'<img> text'}];
  pages[1].resolve(hit);await flush();
  const row=get('yearResults').children[0];
  assert.ok(row.children[1].innerHTML.includes('&lt;img&gt;'));row.click();
  assert.equal(discussions[0][1],'new');assert.equal(discussions[0][2].back,'yearSheet');
  get('yearQuery').oninput();row.click();assert.equal(discussions.length,1);
});

test('year search skips a storage-only hit but keeps its page offset and shows the visible sticker name',async()=>{
  const {get,open,pages,submit,discussions}=fixture();
  await open();get('yearFind').click();get('yearQuery').value='일콩';submit();
  const fake=page('first');
  fake.posts[0].comments=[{id:'hidden',content:'〔일콩·푹 자〕'}];
  pages[0].resolve(fake);await flush();
  assert.equal(get('yearResults').childElementCount,0);
  assert.match(get('yearSearchStatus').words,/지금까지 찾은 기록 0개/);
  get('yearMore').click();assert.equal(pages[1].args.offset,1);
  const hit=page('second',1);
  hit.posts[0].comments=[{id:'real',content:'일콩아 〔일콩·푹 자〕'}];
  pages[1].resolve(hit);await flush();
  const row=get('yearResults').children[0];
  assert.equal(get('yearResults').childElementCount,1);
  assert.match(row.children[1].innerHTML,/일콩<\/mark>아 \[푹 자\]/);
  assert.match(get('yearSearchStatus').words,/전체 1개 중 1개/);
  row.click();assert.equal(discussions[0][1],'real');
});

test('comment changes replace annual search snippets using the same filter and loaded depth',async()=>{
  const {c,get,open,pages,submit,discussions}=fixture();
  await open();get('yearFind').click();
  get('yearQuery').value='[푹 자]';get('yearPhotos').checked=true;get('yearMonth').value='02';submit();
  const years=(offset,n,total,revision)=>({
    posts:Array.from({length:n},(_,i)=>({...post('p'+(i+offset)),comments:[{id:revision,content:'〔일콩·푹 자〕'}]})),
    nextOffset:offset+n,hasMore:offset+n<total,total,revision
  });
  pages[0].resolve(years(0,12,30,'live-1'));await flush();
  get('yearMore').click();pages[1].resolve(years(12,12,30,'live-1'));await flush();
  const first=get('yearResults').children[0];
  get('yearFindPanel').scrollTop=430;first.click();discussions.length=0;
  c.state.discussion={id:'p0',back:'yearSheet',focus:first};
  c.noteOwnRevision('live-2');
  assert.equal(pages.length,2);
  c.noteOwnRevision('live-3',true);
  assert.equal(pages[2].args.offset,0);
  assert.equal(pages[2].args.limit,24);
  assert.deepEqual({...pages[2].args.filters},{query:'[푹 자]',month:'2024-02',photo:true});
  pages[2].resolve(years(0,24,29,'live-3'));await flush();
  assert.equal(get('yearResults').children.length,24);
  assert.equal(c.state.discussion.focus,get('yearResults').children[0]);
  assert.equal(c.state.discussion.yearTop,430);c.state.discussion=null;
  first.click();assert.equal(discussions.length,0);
  get('yearResults').children[0].click();assert.equal(discussions[0][1],'live-3');
  get('yearMore').click();assert.equal(pages[3].args.offset,24);
  c.noteOwnRevision('live-4',true);
  pages[3].resolve(years(24,5,29,'live-3'));await flush();
  assert.equal(get('yearResults').childElementCount,0);
  pages[4].resolve(years(0,28,28,'live-4'));await flush();
  assert.equal(get('yearResults').childElementCount,28);
  get('yearQuery').value='other';get('yearQuery').oninput();c.noteOwnRevision('live-5',true);
  assert.equal(pages.length,5);
});
