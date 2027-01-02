import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';

const read=file=>readFileSync(new URL('../src/'+file,import.meta.url),'utf8');
const app=read('app.js'),html=read('index.template.html');
function source(text,name){
  const match=text.match(new RegExp('^      function '+name+'\\([^]*?^      }','m'));
  assert.ok(match,name);
  return match[0];
}
const guideCode=[
  source(read('modules/carepanel.js'),'careBirth623'),
  ...['calendarDay','pregnancyForToday','weekStageIndex','needsBirth635','goBirth635',
    'currentPregnancyWeekInfo','renderGuideList','renderGuidebook','openGuidebook'].map(name=>source(app,name))
].join('\n');

test('AI dialogs and commands are retired while the guide, birth settings and care charts remain reachable',()=>{
  assert.doesNotMatch(html,/data-tab="growth"|aiHome626|aiDate635|aiMore626|aiSheet626|aiCheckHint626|careAI624|fetalAI|reportSend628|reportConsent628|성장·AI|AI 해설/);
  assert.doesNotMatch(app,/include modules\/(?:aiguide|careai)\.js|openAIGuide626|bindAIGuide626|renderAIEntry626|resetAIGuide626/);
  for(const id of ['guideHome645','guideMore645'])assert.match(html,new RegExp('id="'+id+'"[^>]*aria-haspopup="dialog" aria-controls="guidebook"'));
  for(const id of ['openGrowth623','openLife623'])assert.match(html,new RegExp('id="'+id+'"[^>]*aria-controls="carePanel623"'));
  assert.match(html,/data-page="dates"[^>]*>[\s\S]*id="birthStatus" tabindex="-1"[\s\S]*id="birthDateInput" type="date"/);
});

function fixture(appData){
  const state={session:{token:'fixture'},home:{app:appData,asOfDate:'2027-01-01'},dialogReturnFocus:{}};
  const nodes={},actions=[],calls=[];
  function node(){
    const n={off:true,children:[],open:false,
      classList:{toggle(_,hidden){n.off=hidden;}},
      appendChild(child){this.children.push(child);},
      get childElementCount(){return this.children.length;},
      set innerHTML(value){this.html=value;this.children=[];},
      querySelector:()=>el('sheet'),
      after(element){this.afterNode=element;},before(element){this.beforeNode=element;},
      focus(){this.focused=true;},scrollIntoView(){this.scrolled=true;}};
    return n;
  }
  const el=id=>nodes[id]??=node();
  const hide=n=>n.off=true,show=n=>n.off=false;
  const ctx=vm.createContext({
    state,el,hide,show,document:{createElement:node},today:()=> '2027-01-01',
    text:(n,s)=>{n.innerHTML='';n.textContent=s;},escapeHtml:s=>s,
    PRENATAL_TESTS:[{from:20,to:23,name:'가상 항목',desc:'가상 안내'}],
    NUTRITION_GUIDE:[],FOOD_SAFETY:[],DANGER_SIGNS:[],PARTNER_TIPS:[],
    reactionButton:(cls,label,click)=>({label,click}),
    openOverlaySheet:id=>show(el(id)),closeOverlaySheet:id=>hide(el(id)),
    openSettings(){actions.push('settings');show(el('settings'));state.dialogReturnFocus=null;},
    settingsPage:name=>actions.push(name),openNursery:mode=>actions.push(mode||'care'),
    openNews:name=>actions.push(name),openChecklist:name=>actions.push(name),
    callApi:name=>calls.push(name)
  });
  vm.runInContext(guideCode,ctx);
  const buttons=()=>el('guideWeekCard').children.filter(child=>child.click);
  return {ctx,state,actions,calls,el,buttons};
}

test('missing or invalid birth dates lead from the guide to date review without a request',()=>{
  for(const pregnancy of [null,{phase:'BORN'},{phase:'BORN',birthDate:'2026-02-30'},
    {phase:'BORN',birthDate:'2027-01-02'},{phase:'BORN',valid:false,birthDate:'2026-12-31'}]){
    const {ctx,state,actions,calls,el,buttons}=fixture({phase:'BORN',pregnancy});
    const origin=state.dialogReturnFocus;
    assert.equal(ctx.needsBirth635(),true);
    ctx.openGuidebook();
    assert.match(el('guidebookTitle').textContent,/돌봄 안내/);
    assert.equal(el('guidePastTitle').afterNode,el('guideDangerPanel637'));
    assert.equal(el('guideDangerPanel637').open,false);
    assert.ok(el('guideResume').off&&!el('guidePast').open&&!el('guidePastTitle').off);
    assert.deepEqual(buttons().map(b=>b.label),['출생일 확인']);
    buttons()[0].click();
    assert.equal(state.dialogReturnFocus,origin);
    assert.ok(el('guidebook').off&&!el('settings').off);
    assert.deepEqual(actions,['settings','dates']);
    assert.ok(el('birthStatus').focused&&el('birthStatus').scrolled);
    assert.deepEqual(calls,[]);
  }
});

test('birth date review does nothing without a live session or while leaving the account',()=>{
  for(const update of [{session:null},{expiring:true},{logoutBusy:true}]){
    const {ctx,state,actions,calls,el}=fixture({phase:'BORN'});
    Object.assign(state,update);
    ctx.goBirth635();
    assert.deepEqual(actions,[]);
    assert.deepEqual(calls,[]);
    assert.equal(el('birthStatus').focused,undefined);
  }
});

test('birth day and later show care, handover and task actions without a report or date warning',()=>{
  for(const birthDate of ['2027-01-01','2026-12-31']){
    const {ctx,buttons,el,actions,calls}=fixture({pregnancy:{phase:'BORN',birthDate}});
    assert.equal(ctx.needsBirth635(),false);
    for(const [i,action] of ['care','인수인계','handover','tasks'].entries()){
      ctx.openGuidebook();
      assert.deepEqual(buttons().map(b=>b.label),['돌봄 기록','인수인계 쓰기','받은 인수인계 보기','함께 할 일']);
      assert.equal(actions.length,i);
      buttons()[i].click();
      assert.equal(actions.at(-1),action);
      assert.equal(el('guidebook').off,true);
    }
    assert.deepEqual(calls,[]);
  }
});

test('switching from a missing birth date to pregnancy restores the week guide and removes the date prompt',()=>{
  const {ctx,state,el,buttons,calls}=fixture({phase:'BORN'});
  ctx.openGuidebook();
  assert.equal(buttons().length,1);
  state.home.app={pregnancy:{phase:'PREGNANCY',week:20,day:2,dueDate:'2027-05-20'}};
  assert.equal(ctx.needsBirth635(),false);
  ctx.openGuidebook();
  assert.match(el('guidebookTitle').textContent,/임신 가이드/);
  assert.match(el('guideWeekCard').html,/20주 2일.*가상 항목/);
  assert.equal(buttons().length,0);
  assert.equal(el('guideResume').beforeNode,el('guideDangerPanel637'));
  assert.ok(el('guidePastTitle').off&&el('guidePast').open);
  assert.deepEqual(calls,[]);
});
