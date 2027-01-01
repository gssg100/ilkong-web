// 출생 등록 뒤에는 임신 때만 쓰는 메뉴와 기준이 앞에 나오지 않아야 하고, 취소하면 원래대로 돌아와야 한다.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import vm from 'node:vm';
const read=file=>readFileSync(new URL('../src/'+file,import.meta.url),'utf8').replace(/\r\n/g,'\n');
const template=read('index.template.html'),nursery=read('modules/nursery.js'),health=read('modules/health.js');
const section=(from,to)=>template.slice(template.indexOf(from),template.indexOf(to,template.indexOf(from)));
const ids=html=>[...html.matchAll(/<button id="(\w+)"/g)].map(m=>m[1]);
const shown={moreCareGrid:ids(section('<div id="moreCareGrid"','</section>')),moreMemoryGrid:ids(section('<div id="moreMemoryGrid"','</div>')),morePrintGrid:ids(section('<div id="morePrintGrid"','</div>')),rareGrid:ids(section('<div id="rareGrid"','</section>')),pregArchiveGrid:[]};

function menus(){
  const grids={},parent={},nodes={};
  for(const [grid,items] of Object.entries(shown)){grids[grid]=[...items];items.forEach(id=>parent[id]=grid);}
  const node=id=>nodes[id]||={id,dataset:{},classList:{hidden:id==='pregArchive',toggle(_,on){this.hidden=on;}},
    appendChild(child){grids[parent[child.id]].splice(grids[parent[child.id]].indexOf(child.id),1);grids[id].push(child.id);parent[child.id]=id;}};
  const c=vm.createContext({el:node,text:(n,t)=>n.text=t,Object});
  vm.runInContext(nursery.slice(nursery.indexOf('      var MORE_LAYOUT='),nursery.indexOf('      function resetNursery()')),c);
  return {c,grids,node};
}

test('birth moves only the pregnancy tools and cancelling it restores the original order',()=>{
  const m=menus(),before=JSON.stringify(m.grids);
  m.c.renderPhaseMenus({phase:'PREGNANCY'});assert.equal(JSON.stringify(m.grids),before,'the pregnancy layout must equal the template');
  m.c.renderPhaseMenus({phase:'BORN'});
  assert.deepEqual(m.grids.pregArchiveGrid,['openKickMore','openLaborMore','openTimelapse','openBirthPlanMore']);
  assert.equal(m.grids.moreCareGrid[0],'nurseryMore');
  assert.equal(m.node('pregArchive').classList.hidden,false);
  assert.deepEqual(Object.values(m.grids).flat().sort(),Object.values(shown).flat().sort(),'no menu may disappear');
  m.c.renderPhaseMenus(null);m.c.renderPhaseMenus({valid:false});
  assert.equal(m.grids.pregArchiveGrid.length,4,'unknown data must not move menus');
  m.c.renderPhaseMenus({phase:'PREGNANCY'});assert.equal(JSON.stringify(m.grids),before);
  assert.equal(m.node('pregArchive').classList.hidden,true);
});

test('monthly moments and letters stay together through phase changes without duplicate or empty tools',()=>{
  const m=menus();
  for(const born of [false,true,false,true]){
    m.c.renderPhaseMenus({phase:born?'BORN':'PREGNANCY'});
    assert.deepEqual(m.grids.moreMemoryGrid,['openMemories','monthMore','yearMoreMenu']);
    assert.deepEqual(m.grids.morePrintGrid,born?['openCapsule','openBook']:['openCapsule','openTimelapse','openBook']);
    assert.equal(m.node('keepsakes647').text,born?'편지 · 책':'편지 · 책 · 배 타임랩스');
    assert.equal(m.node('rareSection').classList.hidden,born);
    assert.equal(m.grids.rareGrid.length===0,born);
    for(const action of ['openHealthMore','nurseryMore','shiftMore']){
      assert.ok((born?m.grids.moreCareGrid:m.grids.rareGrid).includes(action));
    }
    const all=Object.values(m.grids).flat();
    assert.equal(new Set(all).size,all.length);
  }
});

test('the pregnancy weight range is not used after birth',()=>{
  const run=phase=>{
    const note={},hint={classList:{toggle(_,on){hint.hidden=on;}}};
    const c=vm.createContext({state:{home:{app:{pregnancy:phase&&{phase}}}},healthState:{logs:[{date:'2026-12-01',weight:60}],startWeight:52,gainRange:{low:11.5,high:16,label:'정상'}},
      renderHealthAlert(){},el:id=>id==='healthGainNote'?note:id==='healthProfileHint'?hint:null,Number});
    vm.runInContext(health.slice(health.indexOf('      function pregnancyWeightGuide(){'),health.indexOf('      // 체중 선 +')),c);
    c.renderHealthCharts();return {note:note.textContent,hidden:hint.hidden};
  };
  assert.match(run('PREGNANCY').note,/권장 \+11\.5~16kg · 지금 \+8\.0kg/);
  assert.match(run('').note,/권장/);
  assert.deepEqual(run('BORN'),{note:'',hidden:true});
  assert.match(health,/if\(pregnancyWeightGuide\(\)&&healthState\.startWeight&&healthState\.gainRange/,'the chart band follows the same rule');
});

test('the pregnancy guide keeps every topic and stays folded after birth',()=>{
  const past=section('<details id="guidePast"','  <div id="checklist"');
  for(const id of ['guideTests','guideNutrition','guideFood','guideDanger','guidePartner'])assert.ok(past.includes('id="'+id+'"'),id);
  const open=read('app.js').match(/function openGuidebook\(\)\{[\s\S]*?\n      \}/)[0];
  assert.match(open,/el\('guidePast'\)\.open=!born/);
  assert.match(read('app.js'),/병원에 먼저 연락해 줘\. 아래 임신 때 가이드는 출산 후 몸 상태를 다루지 않아/);
});
