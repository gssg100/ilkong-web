import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';

const read=name=>readFileSync(new URL('../src/'+name,import.meta.url),'utf8').replace(/\r\n/g,'\n');
const source=read('modules/life.js'),day=read('app.js').match(/function calendarDay\(value\)\{[\s\S]*?\n      \}/)[0];
const now='2024-03-02',born='2023-12-25';
const date=i=>new Date(Date.parse(now)+(i-14)*86400000).toISOString().slice(0,10);
function element(tag,text='',className=''){
  return {tag,text,className,children:[],value:'',
    append(...kids){if(tag==='select'&&!this.children.length)this.value=kids[0].value;this.children.push(...kids);},
    replaceChildren(...kids){this.children=kids;},
    setAttribute(k,v){this[k]=v;},
    all(){return [this,...this.children.flatMap(n=>n.all())];},
    content(){return this.all().map(n=>n.text).join('\n');},
    labels(tag){return this.all().filter(n=>n.tag===tag).map(n=>n.text);}
  };
}
const ctx=vm.createContext({today:()=>now,careNow:()=>'12:00',duoNode:element});
vm.runInContext(day+'\n'+source,ctx);
let next=0;
const entry=(i,type,body)=>({id:'virtual'+(++next),title:'[육아] '+type,recordDate:date(i),body});
const feed=(i,value)=>entry(i,'수유','10:30 · '+value);
const sleep=(i,wake,length)=>entry(i,'수면',wake+' · '+length+'분');
const collect=(rows,birth=born,asOf=now)=>ctx.lifeDays623(rows,birth,asOf);
const totals=(days,key)=>JSON.parse(JSON.stringify(ctx.lifeTotal623(days,key)));
const render=(rows,birth=born,asOf=now)=>{
  const root=element('div');ctx.renderLife623(root,rows,birth,asOf);return root;
};
test('life623 uses 14 closed KST days across leap day, skips future entries and today except sleep',()=>{
  const report=collect([feed(-1,'모유'),feed(0,'분유 · 10mL'),feed(6,'모유 · 0mL'),feed(7,'혼합 · 20mL'),
    feed(13,'혼합 · 10mL'),feed(14,'모유 · 140mL'),feed(15,'모유'),sleep(15,'00:01',1440)]);
  assert.equal(report.days.length,14);
  assert.equal(report.days[0].date,'2024-02-17');
  assert.equal(report.days[12].date,'2024-02-29');
  assert.equal(report.days[13].date,'2024-03-01');
  assert.deepEqual(totals(report.days.slice(0,7),'milk'),{size:7,days:2,count:2,amount:10,measured:2,missing:0});
  assert.deepEqual(totals(report.days.slice(7),'milk'),{size:7,days:2,count:2,amount:30,measured:2,missing:0});
  assert.equal(totals(report.days,'sleep').count,0);
});
test('life623 preserves input zero, separates milk and solid food, adds decimal thousandths without drift',()=>{
  const rows=[feed(7,'모유'),feed(8,'혼합 · 0mL'),feed(8,'분유 · 0.1mL'),feed(8,'혼합 · 0.2mL'),
    feed(9,'모유 · 42.015mL'),feed(9,'이유식 · 12.012g'),feed(10,'이유식 · 0g'),feed(11,'이유식')];
  const days=collect(rows).days.slice(7);
  assert.deepEqual(totals(days,'milk'),{size:7,days:3,count:5,amount:42.315,measured:2,missing:1});
  assert.deepEqual(totals(days,'food'),{size:7,days:3,count:3,amount:12.012,measured:2,missing:1});
  const view=render(rows);
  assert.match(view.content(),/양 기록 2일/);
  assert.match(view.content(),/양 미입력 1회/);
  assert.match(view.content(),/42\.315 mL/);
  assert.match(view.content(),/12\.012 g/);
  assert.doesNotMatch(view.content(),/직수|정상|비정상|부족|과다/);
});
test('life623 skipped day, no quantity and explicit zero have distinct UI labels and fresh coverage',()=>{
  const view=render([feed(2,'분유'),feed(9,'모유 · 0mL'),feed(9,'이유식 · 0g')]);
  assert.deepEqual(view.labels('strong').slice(0,4),['양 미입력','0 mL','미기록','0 g']);
  assert.match(view.content(),/기록 0\/7일/);
  assert.match(view.content(),/기록 1\/7일/);
  assert.doesNotMatch(render([]).content(),/0 mL|0 g|0분|0회/);
});
test('life623 validates first lines verbatim, never parses notes or displays hidden text',()=>{
  const bad=['10:25 · 분유 · 2g','01:02 · 이유식 · 8mL','23:00 · 혼합 · 7ML','10:30 · 이유식 · 00g',
    '7:51 · 분유','09:00 · 모유 · -0mL','10:30 · 모유 · 1.0001mL','10:30 · 모유 · 123456789mL',
    '24:00 · 모유','23:60 · 모유','07:13 · 모유 · 10mL <b>private</b>','메모\n10:30 · 모유 · 999mL',
    '12:00 · 분유 · 0.00mL','09:00 · 모유 · 1e5mL','분유\n09:00 · 분유 · 2mL','<img src=x>'];
  const rows=bad.map(body=>entry(10,'수유',body)).concat([sleep(10,'12:00',1441),sleep(10,'10:30',0),
    sleep(10,'10:30',1.5),entry(10,'기저귀','03:00 · 교체 · 1회'),entry(10,'수유',null)]);
  const filtered=collect(rows.concat([null,entry(10,'인수인계','09:00 · 모유 · 65mL'),
    entry(10,'성장','15:00 · 분유'),{...feed(10,'모유'),recordDate:'2024-02-30'},entry(10,'수유x','04:00 · 분유')]));
  assert.equal(filtered.skipped,rows.length);
  assert.equal(totals(filtered.days,'milk').count,0);
  const safe=entry(10,'수유','12:30 · 모유 · 60mL\r\n<svg onload=private>\n11:00 · 혼합 · 88mL');
  const view=render([...rows,safe]);
  assert.match(view.content(),/60 mL/);
  assert.doesNotMatch(view.content(),/88 mL|onload|<svg|private|<img/);
});
test('life623 one diaper per entry incl both, distinct ids count, repeated ids do not',()=>{
  const rows=['둘 다','소변','대변','교체','교체'].map(name=>entry(12,'기저귀','14:00 · '+name));
  const t=totals(collect([...rows,rows[0]]).days,'diaper');
  assert.equal(t.days,1);assert.equal(t.count,5);
});
test('life623 splits at week and midnight, clips to report, merges overlapping intervals without dropping distinct days',()=>{
  const rows=[sleep(14,'02:00',180),sleep(7,'00:30',90),sleep(6,'23:50',30),sleep(7,'01:00',60),
    sleep(7,'00:45',10),sleep(14,'02:00',180),sleep(0,'00:15',180),sleep(14,'13:00',1440)];
  const report=collect(rows);
  assert.equal(report.overlap,true);
  assert.equal(report.skipped,1);
  assert.equal(report.days[0].sleep,15);
  assert.equal(report.days[6].sleep,60);
  assert.equal(report.days[7].sleep,60);
  assert.equal(report.days[13].sleep,60);
  assert.equal(totals(report.days,'sleep').count,195);
  assert.match(render(rows).content(),/겹친 수면/);
  assert.deepEqual(collect(rows.reverse()).days,report.days);
});
test('life623 midnight wake belongs to the preceding day, adjacent intervals are not overlaps',()=>{
  const report=collect([sleep(14,'00:00',1440),sleep(13,'00:00',1440),sleep(7,'00:00',15),sleep(0,'00:00',10)]);
  assert.equal(report.overlap,false);
  assert.equal(report.days[6].sleep,15);
  assert.equal(report.days[7].sleep,0);
  assert.equal(totals(report.days,'sleep').count,2895);
  assert.equal(totals(report.days,'sleep').days,3);
});
test('life623 minute-union oracle for shared overlapping sleep logs',()=>{
  let seed=99;
  const pick=limit=>(seed=seed*16807%2147483647)%limit;
  for(let i=0;i<18;i++){
    const birth=pick(13),timeline=new Uint8Array(14*1440),rows=[];
    for(let n=0;n<68;n++){
      const end=pick(14*1440+721),length=pick(1440)+1;
      const time=new Date(end*60000).toISOString().slice(11,16);
      rows.push(sleep(Math.floor(end/1440),time,length));
      for(let m=Math.max(birth*1440,end-length);m<Math.min(end,timeline.length);m++)timeline[m]=1;
    }
    const result=collect(rows,date(birth));
    result.days.forEach((d,k)=>assert.equal(d.sleep,timeline.slice(k*1440,k*1440+1440).reduce((a,b)=>a+b,0)));
  }
});
test('life623 limits days since birth and protects invalid or future birth dates',()=>{
  const rows=[sleep(11,'00:20',60),feed(10,'이유식'),feed(11,'이유식')];
  const report=collect(rows,date(11));
  assert.equal(report.days[10].sleep,0);assert.equal(report.days[11].sleep,20);
  assert.equal(totals(report.days,'food').count,1);
  assert.equal(totals(report.days,'food').size,3);
  const view=render(rows,date(11));
  assert.match(view.content(),/기록 1\/3일/);
  assert.match(view.content(),/출생 전/);
  assert.doesNotMatch(view.content(),/\/7일/);
  assert.match(render(rows,now).content(),/하루가 지나면/);
  for(const d of ['2024-02-30','',date(15)]){
    assert.equal(collect(rows,d),null);
    assert.match(render(rows,d).content(),/날짜를 확인/);
  }
});
test('life623 comparing matching weekdays never mutates the shared log or mixes weekly and daily totals',()=>{
  const rows=[feed(6,'분유 · 80mL'),feed(12,'모유 · 10mL'),feed(13,'모유 · 20mL')];
  const before=JSON.stringify(rows);
  const view=render(rows),select=view.all().find(n=>n.tag==='select');
  assert.equal(select.children.length,8);
  assert.match(select.children[1].text,/02\/23.*03\/01/);
  assert.deepEqual(view.labels('strong').slice(0,2),['80 mL','30 mL']);
  select.value='13';select.onchange();
  assert.deepEqual(view.labels('strong').slice(0,2),['80 mL','20 mL']);
  assert.doesNotMatch(view.content(),/기록 \d\/7일/);
  select.value='-1';select.onchange();
  assert.deepEqual(view.labels('strong').slice(0,2),['80 mL','30 mL']);
  ctx.renderLife623(view,[],born,now);
  assert.doesNotMatch(view.content(),/80 mL|30 mL/);
  assert.equal(JSON.stringify(rows),before);
});

test('the 6-day versus 2-day example shows both totals and logged-day averages with an explanation first',()=>{
  const rows=[0,1,2,3,4,5,7,8].map(d=>feed(d,'분유 · '+(d<7?60:90)+'mL'));
  const view=render(rows),text=view.content().replace(/\s+/g,' ');
  assert.match(text,/양의 합계는 줄고 평균은 늘었어.*기록 6\/7일 입력 합계 360 mL 6회 기록일 평균 60 mL 1회.*기록 2\/7일 입력 합계 180 mL 2회 기록일 평균 90 mL 1회/);
  const reverse=render([0,1,7,8,9,10,11,12].map(d=>feed(d,'분유 · '+(d<7?90:60)+'mL')));
  assert.match(reverse.content(),/양의 합계는 늘고 평균은 줄었어/);
  const select=view.all().find(n=>n.tag==='select');
  select.value='8';select.onchange();
  assert.doesNotMatch(view.all().find(n=>n.className==='lc623').children[1].content(),/입력 합계|기록일 평균|반대로/);
  assert.deepEqual(view.labels('strong').slice(0,2),['60 mL','90 mL']);
});
test('rounded averages follow the report at half a hundredth and with missing amounts',()=>{
  const rows=[feed(0,'이유식 · 1.005g'),feed(8,'이유식 · 0g')];
  const view=render(rows);
  assert.match(view.content(),/평균\n1\.01 g/);
  assert.match(view.content(),/평균\n0 g/);
  const partial=render(rows.concat([feed(8,'이유식')])).content();
  assert.match(partial,/양 비교는 보류.*\n+기록 1\/7일/);
  assert.match(partial,/0 g\n2회 · 양 미입력 1회\n기록일 평균\n2회/);
  assert.doesNotMatch(partial,/평균\n[\d.]+ g/);
  assert.doesNotMatch(render([]).content(),/NaN|Infinity|입력 합계/);
});
test('night intervals use the same minute totals and per-day averages after boundary clipping',()=>{
  const rows=[sleep(7,'00:15',45),sleep(6,'23:55',10),sleep(7,'01:00',60),sleep(14,'00:10',40)];
  const text=render(rows).content().replace(/\s+/g,' ');
  assert.match(text,/기록한 날 수가 달라/);
  assert.match(text,/기록 1\/7일 입력 합계 30분 기록일 평균 30분.*기록 2\/7일 입력 합계 90분 1시간 30분 기록일 평균 45분/);
  assert.match(text,/겹친 수면/);
  assert.doesNotMatch(text,/늘고 평균은 줄었어|줄고 평균은 늘었어/);
});
