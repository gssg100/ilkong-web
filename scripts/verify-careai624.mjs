import {test} from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
const moduleText=name=>readFileSync(new URL('../src/modules/'+name+'.js',import.meta.url),'utf8');
const app=readFileSync(new URL('../src/app.js',import.meta.url),'utf8');
const code=app.match(/function calendarDay\(value\)\{[\s\S]+?\n      \}/)[0]+'\n'+['life','growth'].map(moduleText).join('\n');
const growth=[
  entry('2024-03-09','성장','09:00 · 3.51kg · 56cm\n[측정] 집 · 누운 키 · 머리둘레 35.7cm'),
  entry('2024-02-26','성장','08:00 · 3.3kg · 53cm\n[측정] 병원 · 누운 키 · 머리둘레 35cm'),
  entry('2024-02-20','성장','07:00 · 2.7kg'),
];
function entry(day,title,line){
  return {title:'[육아] '+title,recordDate:day,body:line+'\nexclude personal memo',authorId:'never-send'};
}
const life=[
  entry('2024-03-02','수유','09:00 · 분유 · 0mL'),entry('2024-03-09','수유','10:00 · 모유'),
  entry('2024-03-03','수유','09:00 · 분유 · 20.5mL'),entry('2024-03-09','수유','11:00 · 혼합 · 40.3mL'),
  entry('2024-03-02','수면','09:00 · 100분'),entry('2024-03-09','수면','10:00 · 120분'),
  entry('2024-03-09','수면','10:10 · 120분'),entry('2024-03-09','기저귀','11:00 · 둘 다'),
  entry('2024-03-02','기저귀','08:00 · 소변'),entry('2024-03-09','수유','10:00 · 이유식 · 16g')
];
function node(tag,textContent='',className=''){
  return {tag,textContent,className,isConnected:true,children:[],attrs:{},append(...children){
      if(tag==='select'&&!this.children.length)this.value=children[0].value;
      this.children.push(...children);
    },
    prepend(item){this.children.unshift(item);},focus(){this.focused=true;},scrollIntoView(){this.scrolled=true;},
    replaceChildren(...items){this.children.forEach(n=>{n.isConnected=false;});this.children=items;},
    setAttribute(k,v){this.attrs[k]=v;},
    set innerHTML(value){throw Error('Unexpected HTML interpretation');}
  };
}
const flatten=n=>[n,...n.children.flatMap(flatten)];
function fixture(mode='growth',inputs=mode==='growth'?growth:life){
  const body=node('section'),birth='2024-02-20',end='2024-03-10';
  const ctx=vm.createContext({duoNode:node,document:{createElementNS:(_,tag)=>node(tag)},
    callApi:()=>assert.fail('no network for already loaded measurements'),
    today:()=>end,careNow:()=> '20:00',navigator:{onLine:false}});
  vm.runInContext(code,ctx);
  if(mode==='growth')ctx.renderGrowth623(body,inputs,birth,true);
  else ctx.renderLife623(body,inputs,birth,end);
  const all=()=>flatten(body),select=all().find(n=>n.tag==='select');
  function change(value){select.value=String(value);select.onchange();}
  function content(n=body){return flatten(n).map(n=>n.textContent).join('\n');}
  function cell(label){return content(all().find(n=>n.attrs['aria-label']===label));}
  return {ctx,body,all,select,change,content,cell};
}
test('postnatal, fetal and report screens contain no generation modules, buttons or request sites',()=>{
  const template=readFileSync(new URL('../src/index.template.html',import.meta.url),'utf8');
  assert.doesNotMatch(app,/@include modules\/(?:careai|aiguide)\.js/);
  assert.doesNotMatch(template,/id="(?:careAI624|aiSheet626|fetalAI|reportSend628|reportConsent628|reportConfirm628)"/);
  for(const name of ['nursery','carepanel','growth','life','growthreport','duo','fetalreport','year','outbox']){
    assert.doesNotMatch(moduleText(name),/api(?:Care|Fetal|Growth)(?:Explain|AIStatus)V|api\.openai\.com|careExplain624|openAIGuide626/);
  }
});
test('switching every growth and life comparison is local even across reconnection',()=>{
  for(const mode of ['growth','life']){
    const f=fixture(mode);
    for(const online of [false,true]){
      f.ctx.navigator.onLine=online;
      for(const item of f.select.children){
        f.change(item.value);
        assert.doesNotMatch(f.content(),/AI|해설|동의|전송|exclude personal memo|never-send/);
        assert.ok(!f.all().some(n=>n.tag==='input'||n.id==='careJump637'||n.id==='careAI624'));
      }
    }
  }
});
test('growth switches measured units, keeps earlier observations and shows changes without a quota',()=>{
  const f=fixture();
  for(const [key,expected] of [[0,'+0.21 kg'],[1,'+3 cm'],[4,'+0.7 cm']]){
    f.change(key);assert.ok(f.content().includes(expected));
    assert.match(f.content(),/측정 장소가 다르거나/);
    assert.equal(f.all().filter(n=>n.tag==='circle').length,key===0?3:2);
  }
});
test('growth pairs exclude duplicates, single dates and unknown measuring methods',()=>{
  const {ctx}=fixture();
  const rows=[{day:'2024-03-09'},{day:'2024-02-26'}];
  assert.equal(ctx.growthPair626(rows,0),true);
  for(const r of [rows.slice(0,1),[rows[0],rows[0]],[{...rows[0],duplicate:true},rows[1]],[rows[0],{...rows[1],duplicate:true}]]){
    assert.equal(ctx.growthPair626(r,0),false);
  }
  assert.equal(ctx.growthPair626(rows,3),false);
});
test('weekly comparison preserves omissions, measured days, sleep overlap and diaper counts',()=>{
  const f=fixture('life');f.change(-1);
  assert.match(f.cell('수유 · 최근'),/기록 2\/7일[\s\S]*60\.8 mL[\s\S]*3회 · 양 미입력 1회/);
  assert.match(f.cell('수유 · 이전'),/기록 1\/7일[\s\S]*0 mL/);
  assert.match(f.cell('수면 · 이전'),/100분/);assert.match(f.cell('수면 · 최근'),/130분/);
  assert.match(f.cell('기저귀 · 이전'),/1회/);assert.match(f.cell('기저귀 · 최근'),/1회/);
  assert.match(f.content(),/겹친 수면/);
});
test('same day comparison distinguishes zero mL, unmeasured milk and measured grams',()=>{
  const f=fixture('life',[life[0],life[1],life[9],entry('2024-03-02','수유','10:00 · 이유식 · 0g')]);
  f.change(13);
  assert.match(f.cell('수유 · 일주일 전'),/0 mL/);assert.match(f.cell('수유 · 선택일'),/양 미입력/);
  assert.match(f.cell('이유식 · 일주일 전'),/0 g/);assert.match(f.cell('이유식 · 선택일'),/16 g/);
});
test('shifting a reading across the midnight between weeks affects only its own period',()=>{
  const feeds=life.map(p=>p.recordDate==='2024-03-03'?{...p,recordDate:'2024-03-01'}:p);
  const f=fixture('life',feeds);f.change(-1);
  assert.match(f.cell('수유 · 이전'),/기록 2\/7일[\s\S]*20\.5 mL/);
  assert.match(f.cell('수유 · 최근'),/기록 1\/7일[\s\S]*40\.3 mL[\s\S]*양 미입력 1회/);
});
