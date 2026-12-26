import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';

const source=readFileSync(new URL('../src/modules/nursery.js',import.meta.url),'utf8');
const plain=v=>JSON.parse(JSON.stringify(v));
const day='2026-12-26', birthDate='2026-12-10';
const blank={type:'성장',date:day,time:'09:05',amount:'',length:'',choice:'',memo:''};
function element(){
  const names=new Set();
  return {value:'',dataset:{},textContent:'',querySelectorAll:()=>[],
    classList:{toggle(k,on){if(on) names.add(k);else names.delete(k);},
      add:k=>names.add(k),contains:k=>names.has(k)},
    add(o){if(!this.value)this.value=o.value;},
    replaceChildren(){this.textContent=this.value='';}};
}
function world(){
  const nodes={},store=new Map(),requests=[],el=id=>nodes[id]||=element();
  const care={owner:'u',drafts:{}};
  const state={session:{token:'u'},nursery:care,home:{app:{pregnancy:{phase:'BORN',birthDate}}}};
  let seq=0;
  const c=vm.createContext({state,el,document:{querySelectorAll:()=>[]},currentUserId:()=>state.session.token,
    calendarDay:d=>Date.parse(d)/86400000,today:()=>day,toKst:()=>new Date(day+'T15:00Z'),
    Option:function(label,value){this.value=value;},uuid:()=>String(++seq),
    text:(e,v)=>e.textContent=v,hide:e=>e.classList.add('hidden'),toast(){},
    storageGet:k=>store.get(k),storageSet(k,v){store.set(k,v);return true;},
    removeDeviceDraft(k){store.delete(k);return true;},navigator:{onLine:false},clearTimeout,
    unwrap:r=>r,loadHome:async()=>{},callApi:async(name,args)=>{
      requests.push([name,plain(args)]);return {postId:'virtual'};
    }});
  vm.runInContext(source,c);
  c.renderFamilyActions=c.renderPhaseMenus=c.renderCareQueue=c.loadCare=c.scheduleCareFlush=()=>{};
  c.fillCare(care,blank);
  return {el,c,state,care,requests};
}
test('head only is a growth post, never a length in the legacy growth table',()=>{
  const {c}=world();
  const item=c.carePayload({...blank,head:'034.200',place:'병원',pose:'누운 키',memo:'측정 메모'});
  assert.equal(item.title,'[육아] 성장');
  assert.equal(item.recordDate,day);
  assert.equal(item.body,'09:05 · 머리둘레 34.2cm\n[측정] 병원 · 방식 미상\n측정 메모');
  assert.equal('care' in item,false);
  assert.equal(c.carePayload({...blank,head:'35'}).body,'09:05 · 머리둘레 35cm\n[측정] 장소 미상 · 방식 미상');
});
test('weight, height and circumference stay distinct and only existing care fields enter the typed payload',()=>{
  const {c}=world();
  for(const place of ['집','병원',''])for(const pose of ['누운 키','선 키','']){
    const p=c.carePayload({...blank,amount:'03.450',length:'50.1',head:'34',place,pose,memo:'가상 메모'});
    assert.equal(p.body,'09:05 · 3.45kg · 50.1cm\n[측정] '+(place||'장소 미상')+' · '+(pose||'방식 미상')+' · 머리둘레 34cm\n가상 메모');
    assert.deepEqual(plain(p.care),{type:'성장',time:'09:05',amount:3.45,unit:'kg',length:50.1,choice:''});
  }
  assert.equal(c.carePayload({...blank,amount:'3',head:'34'}).body,'09:05 · 3kg\n[측정] 장소 미상 · 방식 미상 · 머리둘레 34cm');
  assert.equal(c.carePayload({...blank,length:'50',pose:'선 키'}).body,'09:05 · 50cm\n[측정] 장소 미상 · 선 키');
});
test('legacy single metrics keep exact text while a memo cannot become the measurement metadata',()=>{
  const {c}=world();
  assert.equal(c.carePayload({...blank,amount:'4',memo:'누운 키 54cm'}).body,'09:05 · 4kg\n누운 키 54cm');
  assert.equal(c.carePayload({...blank,length:'48'}).body,'09:05 · 48cm');
  const memo='[측정] 집 · 누운 키 · 머리둘레 39cm';
  assert.equal(c.carePayload({...blank,length:'53',memo}).body,'09:05 · 53cm\n[측정] 장소 미상 · 방식 미상\n'+memo);
  assert.throws(()=>c.carePayload({...blank,memo}));
});
test('invalid sizes, forged metadata, prenatal and future dates are rejected before queueing',()=>{
  const {c}=world();
  for(const head of ['','  ','0','00.000','-1','1e2','34cm','3,1','3.1111','123456789','1\n2']){
    assert.throws(()=>c.carePayload({...blank,head}));
  }
  for(const patch of [{place:'병원\n집'},{pose:'잘못된 값'},{date:'2026-12-09'},{date:'2026-12-27'},{time:'16:00'}]){
    assert.throws(()=>c.carePayload({...blank,length:'50',...patch}));
  }
  assert.equal(c.carePayload({...blank,head:'32',date:birthDate}).recordDate,birthDate);
});
test('the height method appears only with height, clears on removal and never leaks to other entry types',()=>{
  const {c,el,care}=world();
  assert.equal(el('carePoseBox').classList.contains('hidden'),true);
  el('careLength').value='51';c.rememberCare();
  assert.equal(el('carePoseBox').classList.contains('hidden'),false);
  el('carePose').value='누운 키';el('careHead').value='34';el('carePlace').value='집';c.rememberCare();
  assert.match(el('carePreview').textContent,/누운 키.*머리둘레 34 cm.*집/);
  c.switchCare(care,'수유');
  assert.ok(el('careGrowthFields').classList.contains('hidden'));
  assert.equal('head' in c.careSnapshot(),false);
  assert.doesNotMatch(c.carePayload(c.careSnapshot()).body,/머리둘레|측정|누운 키/);
  c.switchCare(care,'성장');
  assert.equal(el('carePose').value,'누운 키');
  assert.equal(el('careHead').value,'34');
  assert.equal(el('carePlace').value,'집');
  el('careLength').value='';c.rememberCare();
  assert.equal(el('carePose').value,'');
  assert.equal(c.readNursery().pose,'');
});
test('offline retries retain metadata, original request ID and a single acknowledged post',async()=>{
  const {c,care,requests,el}=world();
  c.fillCare(care,{...blank,head:'33.25',place:'집'});
  c.rememberCare();await c.saveCare();
  assert.equal(requests.length,0);
  const [saved]=c.readCareQueue();
  assert.equal(saved.draft.head,'33.25');
  assert.equal(saved.draft.place,'집');
  assert.equal(el('careHead').value,'');
  c.navigator.onLine=true;
  const original=c.callApi;
  c.callApi=async(name,args)=>{
    if(name==='apiFinishPostV221')throw Error('temporary');
    return original(name,args);
  };
  assert.equal(await c.flushCareQueue(),'waiting');
  assert.equal(c.readCareQueue()[0].postId,'virtual');
  c.callApi=original;
  assert.equal(await c.flushCareQueue(),'done');
  assert.equal(c.readCareQueue().length,0);
  assert.deepEqual(requests.map(r=>r[0]),['apiStartPostV221','apiFinishPostV221']);
  assert.deepEqual(requests[0][1][1],plain(saved.payload));
});
test('logout clears visible fields and the next account cannot resume another account’s draft',()=>{
  const {c,state,el,care}=world();
  c.fillCare(care,{...blank,amount:'3.9',length:'50',head:'35',place:'병원',pose:'누운 키'});
  c.rememberCare();
  c.resetNursery();
  assert.equal(el('carePreview').textContent,'');
  for(const id of ['careHead','carePlace','carePose','careValue','careLength'])assert.equal(el(id).value,'');
  state.session={token:'v'};
  assert.equal(c.readNursery(),null);
  assert.equal(c.readCareQueue().length,0);
});
