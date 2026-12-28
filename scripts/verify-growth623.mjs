import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';

const code=readFileSync(new URL('../src/modules/growth.js',import.meta.url),'utf8');
const app=readFileSync(new URL('../src/app.js',import.meta.url),'utf8');
const calendar=app.match(/function calendarDay\(value\)\{[\s\S]+?\n      \}/)[0];
const start='2024-02-28';
const row=(day,body,title='[육아] 성장')=>({title,recordDate:day,body});
function node(tag,textContent='',className=''){
  return {tag,textContent,className,attributes:{},children:[],
    append(...nodes){this.children.push(...nodes);},
    replaceChildren(...nodes){this.children=nodes;},
    setAttribute(k,v){this.attributes[k]=String(v);},
    set innerHTML(_v){throw Error('No parsing of user HTML');}
  };
}
const context={
  today:()=> '2024-04-02',careNow:()=> '15:30',duoNode:node,
  document:{createElementNS(ns,tag){assert.equal(ns,'http://www.w3.org/2000/svg');return node(tag);}}
};
runInNewContext(calendar+'\n'+code,context);
const parse=(posts,day=start)=>JSON.parse(JSON.stringify(context.growthReadings623(posts,day)));
function draw(posts){
  const root=node('div');
  context.renderGrowth623(root,posts,start);
  return root;
}
const all=(n,tag)=>[...(n.tag===tag?[n]:[]),...n.children.flatMap(c=>all(c,tag))];
const words=n=>[n.textContent,...n.children.map(words)].join(' ');
const basic=[
  row('2024-03-25','10:30 · 4.153kg · 54cm\n[측정] 병원 · 누운 키 · 머리둘레 35cm\n메모'),
  row(start,'00:30 · 3.12kg · 48cm'),
  row('2024-03-01','08:00 · 49cm\n[측정] 집 · 선 키'),
  row('2024-02-29','00:30 · 3.11kg\n[측정] 집 · 방식 미상'),
  row('2024-03-03','08:00 · 머리둘레 34.2cm\n[측정] 집 · 방식 미상')
];

test('growth history keeps dates, partial measurements, locations and methods separate',()=>{
  const before=structuredClone(basic),{sets,ignored}=parse(basic);
  assert.equal(ignored,0);
  assert.deepEqual(sets.map(s=>s.map(r=>r.value)),[[4.153,3.11,3.12],[54],[49],[48],[35,34.2]]);
  assert.deepEqual(sets[0].map(r=>[r.age,r.place]),[[26,'병원'],[1,'집'],[0,'장소 미상']]);
  assert.equal(sets[4][1].day,'2024-03-03');
  assert.equal(sets[2][0].day,'2024-03-01');
  assert.deepEqual(basic,before);
});
test('growth history ignores arbitrary memo numbers, markup and unsupported posts',()=>{
  const posts=[
    row(start,'07:05 · 3kg\r\n메모 55cm\r\n[측정] 집 · 선 키 · 머리둘레 22cm'),
    row(start,'08:11 · 50cm\n<script>11</script>'),
    row(start,'08:12 · 51cm\n[측정] 집 · 선 키 · 머리둘레 31cm 추가 메모'),
    row(start,'11:12 · 4kg','[육아] 성장 일기'),
    {...row(start,'08:16 · 6kg'),status:'삭제'},
    row(start,'11:12 · 5kg\n메모','[육아] 수유')
  ];
  assert.deepEqual(parse(posts).sets.map(s=>s.length),[1,0,0,2,0]);
  assert.doesNotMatch(words(draw(posts)),/55cm|메모|script|머리둘레/);
});
test('growth history excludes future minutes, invalid dates and pre-birth measurements',()=>{
  const invalid=[
    row('2024-02-27','23:59 · 1kg'),row('2024-02-30','09:00 · 2kg'),
    row('2024-04-02','15:31 · 3kg'),row('2024-04-03','01:00 · 4kg'),
    row('2024-04-02 14:59','14:59 · 4kg')
  ];
  const r=parse([...invalid,row('2024-04-02','15:30 · 5kg')]);
  assert.equal(r.ignored,invalid.length);
  assert.deepEqual(r.sets[0].map(p=>p.value),[5]);
  assert.ok(parse(basic,'2024-02-31').sets.every(s=>!s.length));
});
test('growth parser validates format, time, unit, positive decimal precision and head-only rows',()=>{
  const b=['07:30','09:61 · 4kg','24:00 · 4kg','10:00 · 0kg','10:00 · -2kg','10:00 · 4.0001kg',
    '10:00 · 1.2.3cm','10:00 · 123456789cm','10:00 · 3300g','10:00 · <img>',
    '10:00 · 머리둘레 30cm','10:00 · 머리둘레 31cm\n[측정] 병원 · 방식 미상 · 머리둘레 32cm',
    '10:00 · 49cm\n[측정] 집 · 누운 키 · 머리둘레 0cm'];
  const r=parse(b.map(body=>row(start,body)));
  assert.equal(r.ignored,b.length);
  assert.equal(r.sets.flat().length,0);
});
test('growth chart puts unequal time gaps on a chronological axis and labels a matched delta',()=>{
  const tree=draw(basic),select=all(tree,'select')[0];
  assert.equal(select.value,'0');
  assert.match(words(tree),/2024-02-29 대비 \+1.043 kg/);
  assert.equal(all(tree,'circle').length,3);
  const xs=all(tree,'circle').map(n=>Number(n.attributes.cx));
  assert.ok(xs[0]<xs[1]&&xs[1]-xs[0]<(xs[2]-xs[1])/20);
  assert.equal(all(tree,'polyline').length,1);
  assert.equal(all(tree,'table')[0].attributes['aria-label'],'몸무게 측정 이력');
  assert.equal(all(tree,'tbody')[0].children.length,3);
  select.value='4';select.onchange();
  assert.match(words(tree),/2024-03-03 대비 \+0.8 cm/);
  assert.equal(all(tree,'circle').length,2);
  assert.doesNotMatch(words(tree),/4.153/);
  select.value='2';select.onchange();
  assert.equal(all(tree,'circle').length,1);
  assert.equal(all(tree,'polyline').length,0);
  assert.doesNotMatch(words(tree),/대비|NaN|Infinity/);
});
test('same-time duplicate values remain in history without comparison or arbitrary choice',()=>{
  const posts=[row(start,'08:00 · 3kg · 40cm'),row(start,'09:00 · 4kg'),row(start,'09:00 · 5kg · 41cm')];
  const tree=draw(posts);
  assert.match(words(tree),/중복/);
  assert.doesNotMatch(words(tree),/대비/);
  assert.equal(all(tree,'tbody')[0].children.length,3);
  assert.equal(all(tree,'circle').length,1);
  const s=all(tree,'select')[0];s.value='3';s.onchange();
  assert.match(words(tree),/08:00 대비 \+1 cm/);
  assert.equal(all(tree,'circle').length,2);
  assert.doesNotMatch(words(tree),/중복/);
});
test('negative and unchanged serial values display signed differences and finite positions',()=>{
  const low=draw([row(start,'08:00 · 4.002kg'),row(start,'09:00 · 4.001kg')]);
  assert.match(words(low),/대비 -0.001 kg/);
  const flat=draw([row(start,'08:00 · 4kg'),row(start,'09:00 · 4kg')]);
  assert.match(words(flat),/대비 0 kg/);
  const ys=all(flat,'circle').map(n=>Number(n.attributes.cy));
  assert.ok(ys.every(Number.isFinite)&&ys[0]===ys[1]);
});
test('empty history replaces prior content without a fictitious zero or old measurements',()=>{
  const root=draw(basic);
  context.renderGrowth623(root,[],start);
  assert.equal(all(root,'svg').length,0);
  assert.equal(all(root,'table').length,0);
  assert.doesNotMatch(words(root),/0 kg|4.153/);
  assert.match(words(root),/첫 측정/);
});
test('growth form round trip through all seven non-empty field combinations, places and postures',()=>{
  const form=readFileSync(new URL('../src/modules/nursery.js',import.meta.url),'utf8');
  const isolated={today:context.today,careNow:context.careNow,uuid:()=> 'test',
    state:{home:{app:{pregnancy:{phase:'BORN',birthDate:start}}}}};
  const names=['careUnit','carePayload'];
  const helpers=names.map(name=>form.match(new RegExp('function '+name+'\\([\\s\\S]+?\\n      \\}'))[0]);
  runInNewContext([calendar,...helpers].join('\n'),isolated);
  for(let mask=1;mask<=7;mask++)for(const place of ['','집','병원'])for(const pose of ['','누운 키','선 키']){
    const memo='[측정] 집 · 선 키 · 머리둘레 77cm';
    const p=isolated.carePayload({date:start,time:'00:00',type:'성장',amount:mask&1?'3.251':'',
      length:mask&2?'51.6':'',head:mask&4?'34':'',choice:'',place,pose,memo});
    const {sets,ignored}=parse([p]);
    assert.equal(ignored,0);
    assert.equal(sets[0][0]?.value,mask&1?3.251:undefined);
    assert.equal(sets[pose?pose==='누운 키'?1:2:3][0]?.value,mask&2?51.6:undefined);
    assert.equal(sets[4][0]?.value,mask&4?34:undefined);
    assert.ok(sets.flat().every(r=>r.place===(place||'장소 미상')));
    assert.equal(sets.flat().length,mask.toString(2).replace(/0/g,'').length);
  }
});

test('history starts with three complete rows and keeps every point when expanded or collapsed',()=>{
  const tree=draw([...basic,row('2024-03-29','12:00 · 4.2kg'),row('2024-03-30','10:30 · 4.3kg')]);
  const [button]=all(tree,'button'),visible=()=>all(tree,'tbody')[0].children.filter(row=>!row.hidden);
  assert.equal(visible().length,3);assert.equal(button.attributes['aria-expanded'],'false');
  assert.equal(button.textContent,'이전 측정 2건 보기');assert.equal(all(tree,'circle').length,5);
  button.onclick();assert.equal(visible().length,5);assert.equal(button.attributes['aria-expanded'],'true');
  button.onclick();assert.equal(visible().length,3);assert.equal(all(tree,'circle').length,5);
  const [select]=all(tree,'select');select.value='4';select.onchange();
  assert.equal(all(tree,'button').length,0);assert.equal(visible().length,2);
});

test('different or unknown measurement locations are called out before deltas',()=>{
  const pair=place=>draw([row('2024-03-25','10:30 · 4kg\n[측정] 병원 · 방식 미상'),
    row('2024-03-01','08:00 · 3kg\n[측정] '+place+' · 방식 미상')]);
  assert.match(words(pair('집')),/측정 장소가 다르거나.*대비/);
  assert.match(words(pair('장소 미상')),/측정 장소가 다르거나.*대비/);
  assert.doesNotMatch(words(pair('병원')),/측정 장소가 다르거나/);
});
