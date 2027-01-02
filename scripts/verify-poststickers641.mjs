// Synthetic posts only. No browser, persistent storage, data files or network.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';

const read=file=>readFileSync(new URL('../src/'+file+'.js',import.meta.url),'utf8').replace(/\r\n/g,'\n');
const app=read('app'),photos=read('modules/photos');
const fn=(source,name)=>{
  const block=source.match(new RegExp('^      function '+name+'\\([^]*?^      }','m'));
  assert.ok(block,name);
  return block[0];
};
const code=[
  ...['stickers','poststickers','library','year','reactions'].map(name=>read('modules/'+name)),
  ...['escapeHtml','titleForDisplay','favoriteText652','whenLabel652','postCard','filteredPosts','buildPrintableBook'].map(name=>fn(app,name)),
  app.match(/^      function htmlEscape\(.+$/m)[0],
  fn(photos,'toggleViewerRecord'),fn(photos,'setViewerRecordMode')
].join('\n');

function fixture(){
  const nodes={};
  function create(){
    return {classList:{toggle(){}},setAttribute(){},focus(){},replaceChildren(){},
      appendChild(){},addEventListener(){},showModal(){}};
  }
  const c=vm.createContext({
    el:id=>nodes[id]??=create(),document:{createElement:create},
    state:{session:{user:{id:'JISU'}},activeTab:'records',viewerAlbum:{},engagementBusy:{}},
    currentUserId:()=> 'JISU',text:(el,s)=>el.textContent=s,clockTime:()=>'',localDateString:()=>'',
    isTripPost:()=>false,photoTargetReady:()=>true,calendarDay:()=>NaN
  });
  vm.runInContext(code,c);
  return c;
}

test('all 18 post drawings retain the author, label, order, neighboring graphemes and source',()=>{
  const c=fixture();
  assert.equal(c.stickerLabels.length,18);
  for(const [i,label] of c.stickerLabels.entries()){
    const token=c.postStickerToken(i);
    assert.equal(token,'\u2063['+label+']\u2063');
    for(const authorId of ['JISU','HAKONG']){
      const p=Object.freeze({authorId,body:'가👩‍👩‍👦'+token+token+'\n끝'});
      const html=c.postStickerMarkup(p,'');
      assert.equal(c.postStickerText(p.body),'가👩‍👩‍👦['+label+']['+label+']\n끝');
      assert.equal(html.split('class="reply-sticker"').length,3);
      assert.ok(html.includes('class="bean sticker'+i+' '+(i>=6?'baby':authorId==='HAKONG'?'flower':'sprout')+'"'));
      assert.ok(html.startsWith('가👩‍👩‍👦\n끝<span class="sticker-group">'));
      assert.equal(html.split(label).length,3);
      assert.ok(!html.includes('\u2063'));
    }
  }
});

test('typed text, old comment syntax, incomplete tokens, unknown names and untrusted HTML stay literal',()=>{
  const c=fixture(),token=c.postStickerToken(1);
  for(const body of ['[푹 자]','〔일콩·푹 자〕',token.slice(1),token.slice(0,-1),'\u2063[몰라]\u2063',
    '\u2063[푹\n자]\u2063','\u2063[<img>]\u2063','<script>안녕</script> & 😀']){
    assert.equal(c.postStickerText(body),body);
    assert.equal(c.postStickerMarkup({body},''),c.escapeHtml(body));
    const html=c.postStickerMarkup({body:body+token+body},'푹 자');
    assert.equal(html.split('class="reply-sticker"').length,2);
    assert.doesNotMatch(html,/<img|<script>/);
  }
  assert.equal(c.stickerText(token),token);
  assert.equal(c.stickerMarkup({content:token},''),token);
  assert.equal(c.stickerText(c.stickerToken(1)),'[푹 자]');
});

test('post search highlights literal spans across drawings without matching storage markers',async()=>{
  const c=fixture(),p={body:'가상 🐣'+c.postStickerToken(1)+' 내일'+c.postStickerToken(3)};
  const before=JSON.stringify(p);
  const literal={body:c.postStickerText(p.body)},other={body:'가상 🐣푹 자 내일토닥토닥'};
  const rows=[p,literal,other];
  for(const [query,words,names] of [
    ['🐣[푹 자] 내일','🐣 내일','푹 자'],['🐣[푹','🐣','푹'],['자] 내일',' 내일','자'],
    ['[푹 자] 내일[토닥토닥]',' 내일','푹 자토닥토닥'],['[토닥토닥]','','토닥토닥']
  ]){
    const sent=[];
    c.ensureSupabaseSession=async()=> 'mock';
    c.supabaseRequest=async request=>sent.push(request);
    c.unwrap=x=>x;
    const request={filters:{query,photo:true},offset:20,limit:20};
    await c.pagedRequest('search_posts',request);
    assert.ok(sent[0].filters.query&&p.body.includes(sent[0].filters.query));
    assert.equal(request.filters.query,query);
    assert.equal(sent[0].offset,20);
    c.state.searchQuery=query;
    assert.deepEqual(c.filteredPosts(rows),[p,literal]);
    assert.deepEqual(c.searchVisiblePosts(rows,query),[p,literal]);
    const html=c.postCard(p,true).innerHTML;
    assert.doesNotMatch(html,/\u2063/);
    const marked=section=>Array.from(section.matchAll(/<mark class="search-hit">(.*?)<\/mark>/g),m=>m[1]).join('');
    assert.deepEqual(html.split('<span class="sticker-group">').map(marked),[words,names]);
  }
  assert.deepEqual(c.searchVisiblePosts(rows,'\u2063'),[]);
  assert.equal(c.yearSearchFilters('2026','all',true,p.body).query,literal.body);
  assert.equal(JSON.stringify(p),before);
});

test('home, photo viewer, reaction picker and print show drawings or plain labels, retaining raw source',()=>{
  const c=fixture(),p=Object.freeze({id:'p',body:'<가상> '+c.postStickerToken(1)+'\n[푹 자] 〔일콩·푹 자〕',authorId:'HAKONG'});
  c.state.viewerPost=p;
  c.state.searchQuery='[푹 자]';
  c.setViewerRecordMode(false);
  assert.equal(c.el('viewerCaption').textContent,'<가상> [푹 자]');
  c.toggleViewerRecord();
  const view=c.el('viewerRecordBody').innerHTML;
  assert.match(view,/^&lt;가상&gt;\s+<mark class="search-hit">\[푹 자\]<\/mark> 〔일콩·푹 자〕<span class="sticker-group">/);
  assert.match(view,/class="bean sticker1 flower".*<mark class="search-hit">푹 자<\/mark>/);
  assert.doesNotMatch(view,/\u2063/);
  c.state.activeTab='home';
  const card=c.postCard(p,true).innerHTML;
  assert.match(card,/class="bean sticker1 flower"/);
  assert.doesNotMatch(card,/<mark|<가상>|\u2063/);
  c.openReactionPicker(p);
  assert.equal(c.el('reactionContext').textContent,'<가상> [푹 자]\n[푹 자] 〔일콩·푹 자〕');
  const print=c.buildPrintableBook({posts:[p]});
  assert.match(print,/&lt;가상&gt; \[푹 자\]<br>\[푹 자\] 〔일콩·푹 자〕/);
  assert.doesNotMatch(print,/<가상>|\u2063|reply-sticker/);
  assert.ok(p.body.includes(c.postStickerToken(1)));
});

test('news distinguishes posts, replies and other activity, clipping only at actual preview limits',()=>{
  const c=fixture();
  for(const [type,limit] of [['post',140],['reaction',80],['context',48]]){
    const get=preview=>type==='context'?c.stickerPreview(preview,limit,true):c.newsPreview({type,preview});
    const token=c.postStickerToken(1);
    assert.equal(get(token),'[푹 자]');
    assert.equal(get(c.stickerToken(1)),c.stickerToken(1));
    for(let i=2;i<token.length;i++){
      const tail=token.slice(0,i),prefix='가'.repeat(limit-i);
      assert.equal(get(prefix+tail),prefix+'…');
      assert.equal(get('짧은 '+tail),'짧은 '+tail);
    }
    const full='가'.repeat(limit-token.length)+token;
    assert.equal(get(full),c.postStickerText(full));
    assert.equal(c.newsPreview({type,commentId:'c',preview:token}),token);
  }
  for(const type of ['answer','month','handover','care']){
    assert.equal(c.newsPreview({type,preview:c.postStickerToken(1)}),c.postStickerToken(1));
  }
});
