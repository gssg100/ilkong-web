// Local-only checkup editing and reconciliation with synthetic measurements.
import assert from 'node:assert/strict';
import {test} from 'node:test';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
const source=name=>readFileSync(new URL('../src/'+name,import.meta.url),'utf8');
const scripts=['merge','fetalform','checkup'].map(name=>source('modules/'+name+'.js')).join('\n');
const day='2026-10-01',value=JSON.stringify({week:'24',day:'3',ref:'Hadlock',efw:'690',efwP:'52',ac:'202.1',fhr:'145'});
const note={id:'one',version:'v1',checkupDate:day,babySize:'원래 아기 메모',result:'원래 결과',questions:'원래 질문',weight:'61',fetal:value};
function world(){
  const map={},storage=new Map(),calls=[],reports=[],alerts=[];
  const node=()=>({value:'',checked:false,dataset:{},classList:{toggle(){}},contains(){return true;},focus(){this.focused=true;},
    appendChild(){},querySelectorAll(){return [];},addEventListener(event,cb){this[event]=cb;}});
  const el=id=>map[id]||(map[id]=node());
  const c=vm.createContext({document:{createElement:node},el,hide(){},text:(target,s)=>target.textContent=s,confirm:()=>false,
    toast:s=>alerts.push(s),today:()=>day,calendarDay:d=>Date.parse(d)/86400000,storageSet(k,v){storage.set(k,v);return true;},
    storageGet:k=>storage.get(k),storageRemove:k=>storage.delete(k),currentUserId:()=>c.state.session.token,uuid:()=>String(calls.length),
    state:{session:{token:'fixture-a'}},renderWeightChart(){},renderFetalReport:rows=>reports.push(rows),escapeHtml:String,
    callApi(name,args){calls.push({name,args});return Promise.resolve({noteId:'one',version:'v2'});},unwrap:x=>x,errorMessage:e=>e.message});
  vm.runInContext(scripts,c);
  c.resetNoteContext();c.noteState.loaded=true;c.fillNoteForm(null,day);
  return {c,el,calls,reports,alerts,storage};
}
test('form ids correspond to the controls, all optional fields can round-trip without changing the legacy memo',()=>{
  const {c,el}=world(),template=source('index.template.html');
  for(const key of c.fetalFormKeys)assert(template.includes('id="'+c.fetalFormId(key)+'"'),key);
  c.fillNoteForm(note);
  assert.equal(c.noteFormData().fetal,value);
  assert.equal(c.noteFormData().babySize,note.babySize);
  assert.equal(el('fetalMore').open,true);
  assert.equal(el('fetalConfirmed').checked,true);
  assert.equal(c.noteFormDirty(),false);
  assert.match(c.fetalFormText(value),/690 g/);
  assert.match(c.fetalFormText(value),/145 회\/분/);
  c.fillNoteForm({...note,fetal:undefined});
  assert(!('fetal' in c.noteFormData()));
  assert.equal(c.noteFormDirty(),false);
  assert.equal(el('fetalConfirmed').checked,false);
  assert.equal(el('fetalMore').open,false);
});
test('only explicitly confirmed real examination dates are writable and a note cannot quietly move',async()=>{
  const {c,el,calls,reports}=world();
  el('fetalEfw').value='690';
  assert.equal(await c.saveCheckupNoteAction(),false);
  assert(el('fetalConfirmed').focused);
  el('fetalConfirmed').checked=true;el('noteDate').value='2026-09-30';
  assert.equal(await c.saveCheckupNoteAction(),false);
  c.fillNoteForm(null,'2026-10-02');el('fetalFhr').value='140';el('fetalConfirmed').checked=true;
  assert.equal(await c.saveCheckupNoteAction(),false);
  assert.equal(calls.length,0);
  c.fillNoteForm(null,day);el('fetalEfw').value='690';el('fetalConfirmed').checked=true;
  assert.equal(await c.saveCheckupNoteAction(),true);
  assert.equal(calls.length,1);
  assert.equal(calls[0].args[1].fetal,'{"efw":"690"}');
  assert.equal(reports.at(-1)[0].fetal,calls[0].args[1].fetal);
});
test('gestation, metric, units and percentile are independently validated before sending',()=>{
  const {c}=world();
  for(const k of ['efw','bpd','crl','hc','ac','fl','fhr']){
    for(const bad of ['-1','0','0.00','0.001','1,2','NaN','1e3','12mm','10000','1.'])assert(c.checkFetalFields({[k]:bad}),bad);
    if(k==='fhr')continue;
    assert(c.checkFetalFields({[k+'P']:'50',fhr:'120'}));
    for(const good of ['0','100','<10','>99.90','2.5'])assert.equal(c.checkFetalFields({[k]:'11',[k+'P']:good}),null);
    for(const bad of ['<0','>100','101','5%','-3','<10.123','>'])assert(c.checkFetalFields({[k]:'11',[k+'P']:bad}));
  }
  for(const data of [{week:'10'},{day:'1'},{week:'46',day:'0'},{week:'35',day:'7'},{efw:'90.1'},{fhr:'400'},{ac:'999.01'}]){
    assert(c.checkFetalFields({efw:'90',...data}));
  }
  for(const good of [{week:'0',day:'0',crl:'0.01'},{hc:'100.02'},{fhr:'115'},{efw:'500',efwP:'<10',ref:'WHO'}]){
    assert.equal(c.checkFetalFields(good),null);
  }
  assert(c.checkFetalFields({week:'23',day:'0'}));
});
test('draft restore preserves pending text and values without carrying a confirmation across users',async()=>{
  const {c,el,calls,storage,reports}=world();
  el('noteQuestions').value='추가 질문';el('fetalHc').value='215.2';el('fetalConfirmed').checked=true;
  el('fetalForm').input({target:el('fetalHc')});assert.equal(storage.size,1);
  c.fillNoteForm(null,day);c.restoreNoteDraft(day);
  assert.equal(el('noteQuestions').value,'추가 질문');assert.equal(el('fetalHc').value,'215.2');assert.equal(el('fetalConfirmed').checked,false);
  assert.equal(await c.saveCheckupNoteAction(),false);
  c.state.session.token='fixture-b';
  assert.equal(await c.saveCheckupNoteAction(),false);
  c.resetNoteContext();c.restoreNoteDraft(day);
  assert.equal(el('fetalHc').value,'');assert.equal(el('noteQuestions').value,'');
  assert.equal(calls.length,0);assert.equal(reports.at(-1),null);
});
test('whole measurement set is atomic across both editors and a legacy draft',()=>{
  const {c}=world(),theirs=JSON.stringify({efw:'750'}),mine=JSON.stringify({hc:'145'});
  const merge=(base,latest,local)=>c.mergeNoteFields({fetal:base},{fetal:latest,questions:'질문'},{fetal:local});
  assert.equal(c.mergedNoteValues(merge(undefined,theirs,undefined)).fetal,theirs);
  assert.equal(c.mergedNoteValues(merge(value,value,mine)).fetal,mine);
  const combined=merge(value,theirs,mine);
  assert.equal(combined.choices.length,1);assert.equal(combined.choices[0].pick,'');
  for(const [side,result] of [['mine',mine],['latest',theirs]]){
    combined.choices[0].pick=side;
    assert.equal(c.mergedNoteValues(combined).fetal,result);
    assert.equal(c.mergedNoteValues(combined).questions,'질문');
  }
  assert.equal(merge(value,theirs,'').choices.length,1);
});
test('unsupported formats, deleted values and old notes are protected',async()=>{
  const {c,calls,el}=world();
  for(const bad of ['{','{"efw":700}','{"unknown":"10"}','{"ref":"other","efw":"100"}']){
    c.fillNoteForm({...note,fetal:bad});
    assert.equal(await c.saveCheckupNoteAction(),false);
    assert.equal(c.noteFormData().fetal,bad);
  }
  c.fillNoteForm(note);
  for(const k of c.fetalFormKeys)el(c.fetalFormId(k)).value='';
  assert.equal(await c.saveCheckupNoteAction(),false);
  assert.equal(calls.length,0);
  c.confirm=()=>true;
  assert(await c.saveCheckupNoteAction());
  assert.equal(calls[0].args[1].fetal,'');
  assert.equal(calls[0].args[1].babySize,note.babySize);
  el('noteQuestions').value='원래 질문\n한 가지 더';
  assert(await c.saveCheckupNoteAction());
  assert(!('fetal' in calls[1].args[1]));
});
test('a saved set survives a question-only edit, and an older draft does not replace new measurements',async()=>{
  const {c,calls,el,storage}=world();
  c.fillNoteForm(note);el('noteQuestions').value='다음 질문';
  assert(await c.saveCheckupNoteAction());
  assert.equal(calls[0].args[1].fetal,note.fetal);
  const original={checkupDate:day,questions:'',result:'',weight:'',bloodPressure:'',babySize:''};
  storage.set(c.noteDraftKey(day),JSON.stringify({data:{...original,questions:'이전 초안'},baseline:JSON.stringify(original),id:note.id,version:'v1'}));
  c.restoreNoteDraft(day);
  assert.equal(c.noteState.conflict,true);assert.equal(el('noteQuestions').value,'이전 초안');
  assert.equal(await c.saveCheckupNoteAction(),false);
  const latest=c.noteForDate(day);
  const merged=c.mergeNoteFields(original,latest,c.noteFormData());
  assert.equal(c.mergedNoteValues(merged).fetal,note.fetal);
});
test('a duplicate with different measurements is never automatically removed',async()=>{
  const {c,calls}=world();
  c.fillNoteForm(note);c.confirm=()=>true;
  c.noteState.notes=[note,{...note,id:'other',fetal:'{"efw":"691"}'}];
  assert.equal(await c.mergeDuplicateNotes(),false);
  assert.equal(calls.length,0); assert.equal(c.noteState.notes.length,2);
});
