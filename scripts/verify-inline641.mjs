import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
const src=name=>readFileSync(new URL('../src/modules/'+name+'.js',import.meta.url),'utf8');
const ctx=vm.createContext({});
vm.runInContext(src('stickers')+src('inline'),ctx);
const {stickerToken,postStickerToken,stickerMatches,postStickerMatches,inlineOffset,inlinePoint}=ctx;
test('post labels require both markers and never re-interpret old comments or ordinary words',()=>{
  for(let i=0;i<18;i++){
    const raw=postStickerToken(i);
    assert.equal(postStickerMatches(raw)[0].i,i);
    assert.equal(stickerMatches(raw).length,0);
    for(const s of [stickerToken(i),raw.slice(1),raw.slice(0,-1),raw.slice(1,-1),'[푹 자]','\u2063[없음]\u2063'])
      assert.equal(postStickerMatches(s).length,0);
  }
});
function fakeBox(parts){
  const box={};
  let last;
  for(const s of parts){
    const node={nodeType:typeof s==='string'?3:1,contains:()=>false};
    if(node.nodeType===3)node.textContent=s;
    else Object.assign(node,s);
    if(last)last.nextSibling=node;
    else box.firstChild=node;
    last=node;
  }
  return box;
}
for(const [name,token,find,limit] of [['comment',stickerToken,stickerMatches,300],['post',postStickerToken,postStickerMatches,5000]]){
  test(name+' cursor around adjacent matching chips, families and line breaks round-trips without splitting labels',()=>{
    const parts=['한👨‍👩‍👧‍👦',1,1,'가\n',17,' 끝'];
    const box=fakeBox(parts.map(i=>typeof i==='number'?{stickerRaw:token(i),textContent:'표시 이름 ×'}:i));
    const raw=parts.map(i=>typeof i==='number'?token(i):i).join('');
    const hits=find(raw);
    for(let i=0;i<=raw.length;i++){
      if(!hits.some(r=>r.start<i&&i<r.end))assert.equal(inlineOffset(box,...inlinePoint(box,i)),i);
    }
    const [first,second]=hits;
    assert.equal(inlineOffset(box,box,2),first.end);
    assert.equal(inlineOffset(box,box,3),second.end);
    assert.equal(raw.slice(0,second.start)+raw.slice(second.end),'한👨‍👩‍👧‍👦'+token(1)+'가\n'+token(17)+' 끝');
  });
  test(name+' all eighteen tokens survive the exact storage limit',()=>{
    for(let i=0;i<18;i++){
      const t=token(i),s='한'.repeat(limit-t.length)+t;
      assert.equal(find(s)[0].end,limit);
      assert.equal(find(s.slice(0,-1)).length,0);
    }
  });
}
