import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {stickerStyles} from './sticker-art.mjs';

const read=file=>readFileSync(new URL('../src/'+file,import.meta.url),'utf8');
const testCtx=vm.createContext({});
const esc=read('app.js').match(/^      function escapeHtml\([^]*?^      }/m)[0];
const mark=read('modules/library.js').match(/^      function searchSpans\([^]*?^      }/m)[0]+read('modules/library.js').match(/^      function searchHighlightedHtml\([^]*?^      }/m)[0];
vm.runInContext([esc,mark,read('modules/stickers.js')].join('\n'),testCtx);
const {stickerLabels:labels,stickerMatches:find,stickerMarkup:render,stickerStage:stage,stickerToken:token,stickerText:preview}=testCtx;

test('the sticker sheet contains only local reusable shapes and 24 distinct cells',()=>{
  const css=stickerStyles();
  const svg=decodeURIComponent(css.match(/url\("data:image\/svg\+xml,([^"]+)"\)/)[1]);
  assert.doesNotMatch(svg,/<(?:image|foreignObject|animate|script)|\son\w+=|href="(?!#)|url\(/i);
  assert.match(svg,/viewBox="0 0 720 480"/);
  const ids=new Set(Array.from(svg.matchAll(/id="([^"]+)"/g),x=>x[1]));
  for(const x of svg.matchAll(/href="#([^"]+)"/g))assert.ok(ids.has(x[1]));
  for(let i=0;i<24;i++)assert.ok(svg.includes('translate('+(i%6*120)+' '+(Math.floor(i/6)*120)+')'));
  assert.equal(css.match(/\.bean\.sticker\d+\{/g).length,18);
  assert.match(css,/\.bean\.flower\{background-position-y:33.333333%/);
});

test('all stickers survive editing through a plain Korean comment and keep the author’s art',()=>{
  assert.equal(new Set(labels).size,18);
  for(let i=0;i<18;i++){
    const text='앞🐣'+token(i)+'끝';
    const [row]=find(text);
    assert.equal(text.slice(row.start,row.end),token(i));
    assert.equal(row.i,i);
    assert.equal(preview(text),'앞🐣['+labels[i]+']끝');
    for(const role of ['JISU','HAKONG']){
      const s=render({content:text,authorId:role},'');
      assert.ok(s.startsWith('앞🐣끝<span class="sticker-group">'));
      assert.ok(s.includes('bean sticker'+i+' '+(i>=6?'baby':role==='JISU'?'sprout':'flower')));
      assert.equal(s.includes('〔일콩·'),false);
      assert.ok(s.includes(labels[i]));
    }
  }
});

test('post and reply drawings share a single group after the text regardless of insertion point',()=>{
  for(const post of [false,true]){
    const field=post?'body':'content',draw=post?testCtx.postStickerToken:token,hug=draw(3),nap=draw(1);
    const html=raw=>render(Object.freeze({[field]:raw,replyToName:'별이'}),'토닥',post);
    const group=html(hug);
    assert.ok(group.startsWith('<span class="sticker-group"><span class="reply-sticker">'));
    assert.equal(group.match(/<mark class="search-hit">토닥<\/mark>/g).length,2);
    for(const [raw,body] of [
      [' '+hug+'\n',''],[hug+'힘내','힘내'],['오늘 '+hug,'오늘'],['앞'+hug+'뒤','앞뒤'],
      [hug+'\n다음 줄','다음 줄'],[hug+'🐑','🐑'],['앞 '+hug+' 뒤','앞 뒤'],
      ['  앞 '+hug+' 뒤\n','  앞 뒤\n'],['\n  '+hug+'  \n',''],
      ['첫 줄\n'+hug+'\n다음 줄\n\n끝','첫 줄\n다음 줄\n\n끝'],['앞\n뒤\n'+hug,'앞\n뒤']
    ])assert.equal(html(raw),body+group);
    for(const [raw,body,names] of [
      [hug+' '+nap,'','토닥토닥푹 자'],['오늘 '+nap+' 잘 자'+hug,'오늘 잘 자','푹 자토닥토닥'],
      [hug+nap+'오늘'+hug,'오늘','토닥토닥푹 자토닥토닥']
    ]){
      const result=html(raw),chunks=result.split('<span class="sticker-group"');
      assert.equal(chunks.length,2);
      assert.equal(chunks[0],body);
      assert.equal(result.replace(/<[^>]*>/g,''),body+names);
    }
  }
});

test('unmarked words, unrecognized or unfinished labels and ordinary emoji remain literal',()=>{
  for(const raw of [...labels,'내가 할게 ❤️','〔일콩·내가 할게','〔일콩·우리끼리〕','〔일콩·고생했어 〕']){
    assert.equal(find(raw).length,0);
    assert.equal(render({content:raw},''),raw);
    assert.equal(preview(raw),raw);
  }
});
test('each match keeps its raw range and does not displace text in between',()=>{
  const raw=token(4)+token(4)+'우리'+token(13);
  const hits=find(raw);
  assert.deepEqual(Array.from(hits,x=>x.i),[4,4,13]);
  assert.equal(raw.slice(0,hits[1].start)+raw.slice(hits[1].end),token(4)+'우리'+token(13));
  assert.equal(preview(raw),'[출동할게][출동할게]우리[방긋방긋]');
  assert.equal((render({content:raw},'').match(/reply-sticker/g)||[]).length,3);
});
test('search highlights the label while the surrounding text and unknown labels remain escaped',()=>{
  const rendered=render({content:'<u>백일</u>'+token(12)+'〔일콩·<b>〕',authorId:'HAKONG'},'백일');
  assert.doesNotMatch(rendered,/<u>|<b>/);
  assert.equal((rendered.match(/<mark class="search-hit">백일<\/mark>/g)||[]).length,2);
  assert.ok(rendered.includes('〔일콩·&lt;b&gt;〕'));
});
test('the shelf is only a suggestion based on the existing home age milestones',()=>{
  for(const [age,n] of [[0,1],[99,1],[100,2],[364,2],[365,3],[920,3]])assert.equal(stage({phase:'BORN',ageDays:age}),n);
  for(const p of [null,{}, {phase:'PREGNANT',ageDays:500},{phase:'BORN',valid:false,ageDays:300},
    {phase:'BORN',ageDays:-1},{phase:'BORN',ageDays:null},{phase:'BORN',ageDays:'?'}])assert.equal(stage(p),0);
  assert.equal(render({content:token(6)},''),render({content:token(6),ageDays:500},''));
});

test('display highlights use visible names, bracketed names and adjacent words',()=>{
  for(const [i,label] of labels.entries()){
    const comment={content:'오늘 '+token(i)+' 내일 ['+label+']'};
    const text=comment.content;
    for(const q of [label,'['+label+']','오늘 ['+label+'] 내일']){
      const html=render(comment,q);
      assert.ok(html.includes('<mark class="search-hit">'+label+'</mark>'),q);
      assert.ok(!html.includes('〔일콩·'));
      if(q[0]==='[')assert.ok(html.includes('<mark class="search-hit">['+label+']</mark>'));
    }
    assert.equal(comment.content,text);
    assert.equal((render({content:'['+label+']'},label).match(/reply-sticker/g)||[]).length,0);
  }
});

test('preview boundaries preserve stickers, emoji families, flags and composed accents',()=>{
  for(const native of [true,false]){
    const ctx=vm.createContext({Intl:native?Intl:{}});
    vm.runInContext(read('modules/stickers.js'),ctx);
    for(const part of ['👨‍👩‍👧‍👧','👩🏽‍💻','🇰🇷','❣️','é','👍🏻',...Array.from(labels,l=>'['+l+']')]){
      const src='앞'+part+'뒤';
      for(let i=1;i<part.length;i++){
        assert.equal(ctx.previewText(src,1+i),'앞…',part);
        assert.equal(ctx.previewText(src,src.length,1+i),'…뒤',part);
      }
      assert.equal(ctx.previewText(src,part.length+1),'앞'+part+'…');
      assert.equal(ctx.previewText(src,src.length),src);
    }
    const s='가'.repeat(69);
    assert.equal(ctx.previewText(ctx.newsPreview({type:'reaction',commentId:'a',preview:s+token(1)}),70),s+'…');
  }
});

test('first birthday uses the same calendar date for the home banner and sticker shelf',()=>{
  const app=read('app.js');
  const c=vm.createContext({});
  vm.runInContext(read('modules/stickers.js')+'\n'+['calendarDay','milestoneMessage','pregnancyForToday']
    .map(f=>app.match(new RegExp('^      function '+f+'\\([^]*?^      }','m'))[0]).join('\n'),c);
  for(const [birth,day,age,banner,shelf] of [
    ['2027-03-01','2028-02-29',365,false,2],
    ['2027-03-01','2028-03-01',366,true,3],
    ['2027-03-01','2028-03-02',367,false,3],
    ['2027-02-28','2028-02-28',365,true,3],
    ['2027-12-31','2028-12-30',365,false,2],
    ['2027-12-31','2028-12-31',366,true,3],
    ['2028-02-29','2029-02-28',365,true,3],
    ['2028-03-01','2029-03-01',365,true,3],
    ['2028-01-01','2028-04-10',100,false,2]
  ]){
    c.today=()=>day;
    const p=c.pregnancyForToday({phase:'BORN',birthDate:birth});
    assert.equal(p.ageDays,age);
    assert.equal(c.milestoneMessage(p).includes('첫돌'),banner,day);
    assert.equal(c.stickerStage(p),shelf,day);
    if(age===100)assert.match(c.milestoneMessage(p),/100일/);
  }
  assert.match(c.milestoneMessage({phase:'BORN',ageDays:365}),/첫돌/);
});
