import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';

const src=readFileSync(new URL('../src/modules/duo.js',import.meta.url),'utf8');
const flush=()=>new Promise(resolve=>setImmediate(resolve));
function node(tag){
  const classes=new Set();
  return {tag,value:'',children:[],attrs:{},
    focus(){this.focused=true;},scrollIntoView(){},closest(){return this;},before(){},
    classList:{toggle(k,v){if(v)classes.add(k);else classes.delete(k);},contains:k=>classes.has(k)},
    setAttribute(k,v){this.attrs[k]=v;},
    append(...xs){this.children.push(...xs);},appendChild(x){this.children.push(x);},
    replaceChildren(...xs){this.children=xs;},
    change(s){this.value=s;this.oninput();},
    all(){return [this,...this.children.flatMap(x=>x.all())];}
  };
}
async function fixture(){
  const root=node('div'),store=new Map(),writes=[],entries=new Map(),toasts=[];
  const state={session:{token:'A',user:'A'}};
  const c=vm.createContext({
    state,document:{createElement:node},el:()=>root,canWrite:true,ok:true,
    text:(n,s)=>n.textContent=s,toast:s=>toasts.push(s),confirm:()=>c.ok,
    reactionButton:(className,textContent,onclick)=>Object.assign(node('button'),{className,textContent,onclick}),
    currentUserId:()=>state.session.user,today:()=>'2026-12-26',unwrap:x=>x,openOverlaySheet(){},
    storageGet:k=>store.get(k),storageSet(k,v){if(!c.canWrite)return false;store.set(k,v);return true;},
    removeDeviceDraft(k){store.delete(k);return true;},photoStrip:()=>node('figure'),
    async callApi(name,[,month,input]){
      if(name==='apiMonthV670')return {entries:entries.get(month)||[]};
      if(name==='apiSaveMonthV670'){
        writes.push(input);
        entries.set(month,[{authorId:state.session.user,caption:input.caption,photoId:input.photoId,version:'saved'}]);
        return {saved:true};
      }
      return {};
    }
  });
  vm.runInContext(src,c);
  c.monthNavigation=c.monthPhotoPicker=()=>node('div');
  const lookup=fn=>root.all().find(fn);
  function id(key){return lookup(x=>x.id===key);}
  function caption(){return lookup(x=>x.tag==='textarea');}
  function share(){return lookup(x=>x.textContent==='두 사람에게 공유').onclick();}
  async function open(month='2026-12'){c.openMonth(month);await flush();assert.ok(caption());}
  await open();
  return {c,state,id,writes,caption,share,open,entries,toasts,store};
}

test('the generator accepts only the entered scenes, skips blanks and preserves punctuation and line order',async()=>{
  const {c,id,caption,store,writes}=await fixture();
  assert.equal(c.monthScenes({lines:'not an array'}),null);
  assert.equal(c.monthScenes({lines:[1,'  ',null,'outside']}),null);
  assert.equal(id('monthPenApply').disabled,true);
  id('monthScene1').change('  첫눈이 왔어  ');
  id('monthScene3').change('잘 잤니?');
  assert.equal(id('monthPenPreview').textContent,'2026년 12월의 우리\n첫눈이 왔어. 잘 잤니?');
  id('monthLetter').onclick();
  assert.match(id('monthPenPreview').textContent,/^일콩아,[\s\S]+첫눈이 왔어. 잘 잤니\?/);
  assert.equal(id('monthLetter').attrs['aria-pressed'],'true');
  assert.equal(id('monthDiary').attrs['aria-pressed'],'false');
  assert.equal(caption().value,'');assert.equal(writes.length,0);
  assert.equal(store.size,1);
});

test('apply appends exactly once, undo restores the old caption and source, editing invalidates undo',async()=>{
  const {id,caption,writes}=await fixture();
  caption().change('내 한마디');
  id('monthScene2').change('두 번째 장면');id('monthLetter').onclick();
  const words=id('monthPenPreview').textContent;
  id('monthPenApply').onclick();id('monthPenApply').onclick();
  assert.equal(caption().value,'내 한마디\n\n'+words);
  assert.equal(id('monthPen').open,false);
  assert.equal(id('monthPenUndo').classList.contains('hidden'),false);
  id('monthPenUndo').onclick();
  assert.equal(id('monthPen').open,true);
  assert.equal(caption().value,'내 한마디');assert.equal(id('monthScene2').value,'두 번째 장면');
  assert.equal(id('monthPenPreview').textContent,words);
  id('monthPenApply').onclick();caption().change('수정된 문장');id('monthPenUndo').onclick();
  assert.equal(caption().value,'수정된 문장');assert.equal(writes.length,0);
});

test('combining existing text with emoji uses the same 300-unit limit as the caption without clipping',async()=>{
  const {id,caption}=await fixture();
  id('monthScene1').change('💚');
  const before='가'.repeat(300-id('monthPenPreview').textContent.length-2);
  caption().change(before+'나');
  assert.equal(id('monthPenApply').disabled,true);id('monthPenApply').onclick();
  assert.equal(caption().value,before+'나');assert.match(id('monthPenCount').textContent,/301자/);
  caption().change(before);
  assert.equal(id('monthPenApply').disabled,false);id('monthPenApply').onclick();
  assert.equal(caption().value.length,300);assert.ok(caption().value.includes('💚'));
});

test('pending scenes stay scoped to one month and member without replacing an updated shared entry',async()=>{
  const {id,open,caption,state,entries}=await fixture();
  entries.set('2026-12',[{authorId:'A',caption:'다른 기기의 새 한마디',version:'v2'},{authorId:'B',caption:'상대 글'}]);
  id('monthScene1').change('내 장면');id('monthLetter').onclick();
  await open('2026-11');assert.equal(id('monthScene1').value,'');
  state.session={token:'B',user:'B'};await open();assert.equal(id('monthScene1').value,'');
  assert.equal(caption().value,'상대 글');
  state.session={token:'A',user:'A'};await open();
  assert.equal(caption().value,'다른 기기의 새 한마디');
  assert.equal(id('monthScene1').value,'내 장면');assert.equal(id('monthPen').open,true);
  assert.equal(id('monthLetter').attrs['aria-pressed'],'true');
  assert.ok(!id('monthPenPreview').textContent.includes('상대 글'));
});

test('a scene alone never posts and sharing a separate caption retains private scenes',async()=>{
  const {id,share,caption,c,writes}=await fixture();
  id('monthScene1').change('올리지 않을 장면');share();await flush();
  assert.equal(writes.length,0);
  caption().change('공유할 글');c.ok=false;share();await flush();assert.equal(writes.length,0);
  c.ok=true;share();await flush();assert.equal(writes.length,1);
  assert.deepEqual(JSON.parse(JSON.stringify(writes[0])),{caption:'공유할 글',photoId:'',version:'',remove:false});
  assert.equal(id('monthScene1').value,'올리지 않을 장면');
  assert.equal(caption().value,'공유할 글');
});

test('after explicit apply and share only the approved caption is sent, and drafts clear',async()=>{
  const {id,share,caption,writes,store,open}=await fixture();
  id('monthScene1').change('가상 장면');id('monthPenApply').onclick();
  const approved=caption().value;await open();assert.equal(caption().value,approved);
  assert.equal(id('monthScene1').value,'');assert.equal(writes.length,0);
  share();await flush();
  assert.equal(writes[0].caption,approved);assert.equal('pen' in writes[0],false);
  assert.equal(store.size,0);
});

test('stale draft controls cannot mutate a new month or a busy editor',async()=>{
  const {id,caption,state,open}=await fixture();
  id('monthScene1').change('이전 장면');const apply=id('monthPenApply');
  state.monthJob.busy=true;apply.onclick();assert.equal(caption().value,'');
  state.monthJob.busy=false;await open('2026-11');apply.onclick();
  assert.equal(caption().value,'');assert.equal(id('monthScene1').value,'');
});

test('a failed device write blocks month switching and sharing a caption that would lose raw scenes',async()=>{
  const {c,id,caption,state,share,writes}=await fixture();
  c.canWrite=false;id('monthScene1').change('안전하게 남길 문장');caption().change('별도 글');
  c.openMonth('2026-11');share();await flush();
  assert.equal(state.monthJob.key,'2026-12');assert.equal(id('monthScene1').value,'안전하게 남길 문장');
  assert.equal(writes.length,0);
});
