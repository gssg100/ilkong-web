import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import vm from 'node:vm';
import {beanStyles} from './bean-art.mjs';

const moduleSource=readFileSync(new URL('../src/modules/reactions.js',import.meta.url),'utf8');
const keys=['🫶','😂','🥹','❤️','🤗','💪'];
const labels=['고마워','웃겨','감동이야','사랑해','안아줄게','힘내'];
const who=(index,mine)=>({mine,emoji:keys[index],name:mine?'A':'B'});
function boot(flower=false){
  const document={createElement(tag){
    return {tag,children:[],attrs:{},setAttribute(k,v){this.attrs[k]=v;},
      replaceChildren(...rows){this.children=rows;},append(...rows){this.children.push(...rows);},
      appendChild(row){this.children.push(row);},addEventListener(k,f){this[k]=f;}};
  }};
  const c=vm.createContext({document,currentUserId:()=>flower?'HAKONG':'JISU'});
  vm.runInContext(moduleSource,c);
  return c;
}

test('all 36 pairs look the same to either viewer, in either server order',()=>{
  const a=boot(),b=boot(true);
  const combos=new Set(),titles=new Set();
  for(let i=0;i<6;i++)for(let j=0;j<6;j++){
    const left=who(i,true),right=who(j,false);
    const cases=[[a,[left,right]],[a,[right,left]],[b,[who(i,false),who(j,true)]],[b,[who(j,true),who(i,false)]]];
    const sample=JSON.stringify(cases.map(c=>c[1]));
    let reference;
    for(const [ctx,people] of cases){
      const scene=ctx.beanScene({people});
      const root=ctx.document.createElement('span');
      ctx.drawBeans(root,scene);
      assert.ok(scene.title);
      const [art,words]=root.children;
      assert.deepEqual(art.children.map(x=>x.className),['bean sprout'+i,'bean flower'+j]);
      assert.ok(art.children.every(x=>x.attrs['aria-hidden']==='true'));
      assert.equal(words.children[0].textContent,scene.title);
      const lines=words.children.slice(1);
      assert.equal(lines.length,2);
      for(const [n,line] of lines.entries()){
        assert.equal(line.className,'bean-line');
        assert.equal(line.children[0].textContent,n===ctx.beanSlot()?'내 공감 · ':'B의 공감 · ');
        assert.equal(line.children[1].textContent,labels[n===0?i:j]);
      }
      const actual=[scene.title,scene.kind,art.children.map(x=>x.className)];
      if(reference)assert.deepEqual(actual,reference);
      reference=actual;
      titles.add(scene.title);combos.add(actual[2].join('/'));
      assert.equal(scene.kind.includes('whole'),i===3&&j===3);
      assert.equal(scene.kind.includes('hug'),i===4||j===4);
    }
    assert.equal(JSON.stringify(cases.map(c=>c[1])),sample);
  }
  assert.equal(combos.size,36);
  assert.equal(titles.size,21);
});

test('solo and blank scenes never manufacture the other person or imply a read',()=>{
  for(const ctx of [boot(),boot(true)]){
    for(const value of [null,{}, {people:[]},{my:'',counts:{}}])assert.equal(ctx.beanScene(value),null);
    for(let i=0;i<6;i++)for(const mine of [true,false]){
      const person=who(i,mine);
      const scene=ctx.beanScene({people:[person]});
      assert.equal(scene.kind,'solo');
      assert.equal(scene.beans.length,1);
      assert.equal(scene.beans[0].slot,mine?ctx.beanSlot():1-ctx.beanSlot());
      assert.equal(scene.title,'');
      assert.equal(scene.beans[0].owner,mine?'내 공감':'B의 공감');
      assert.equal(scene.beans[0].label,labels[i]);
      const root=ctx.document.createElement('div');
      ctx.paintPeople(root,{my:mine?keys[i]:'',people:[person]},{id:'p'});
      assert.equal(root.children[0].attrs['aria-label'],'이 글에 공감 · '+(mine?'내 공감':'B의 공감')+' · '+labels[i]+(mine?' · 변경 또는 취소':''));
      assert.equal(ctx.beanScene({people:[person,person]}),null);
    }
  }
});

test('legacy counts keep the same characters for matches, mixed pairs and cancellation',()=>{
  for(const ctx of [boot(),boot(true)]){
    for(const [my,n,count] of [['🫶',2,2],['😂',1,2],['',1,1],['🫶',1,1],['',0,0]]){
      const scene=ctx.beanScene({my,counts:{'🫶':n,'😂':my==='😂'?1:0}});
      assert.equal(scene?.beans.length||0,count);
      if(count===2)assert.equal(scene.beans[ctx.beanSlot()].index,keys.indexOf(my));
    }
  }
});

test('unknown reactions render plain text only and read-only records have no click action',()=>{
  const ctx=boot(),root=ctx.document.createElement('div');
  const bad='<img src=x>';
  ctx.paintPeople(root,{people:[{mine:false,emoji:bad,name:bad}]},{id:'p'});
  assert.equal(root.children[0].tag,'button');
  assert.equal(root.children[1].textContent,bad+'의 공감 '+bad);
  assert.equal(root.children[1].children.length,0);
  ctx.paintPeople(root,{people:[{mine:false,emoji:keys[3],name:bad}]});
  const chip=root.children[0];
  assert.equal(chip.tag,'span');
  assert.equal(chip.click,undefined);
  assert.deepEqual(chip.children[1].children[0].children.map(c=>c.textContent),[bad+'의 공감 · ','사랑해']);
  ctx.paintPeople(root,{people:[]});
  assert.equal(root.children.length,0);
});

test('viewing an existing scene opens its own picker and performs no write',()=>{
  const ctx=boot(),root=ctx.document.createElement('div');
  const post={id:'a'},comment={id:'b'};
  const calls=[];
  ctx.openReactionPicker=(p,c)=>calls.push([p.id,c?.id]);
  for(const item of [undefined,comment]){
    ctx.paintPeople(root,{my:keys[3],people:[who(3,true),who(3,false)]},post,item);
    const chip=root.children[0];
    assert.equal(chip.tag,'button');
    assert.equal(chip.attrs['aria-haspopup'],'dialog');
    assert.match(chip.attrs['aria-label'],/둘이 만든 하트.*내 공감 · 사랑해.*B의 공감 · 사랑해.*변경 또는 취소/);
    chip.click();
  }
  assert.deepEqual(calls,[['a',undefined],['a','b']]);
});

test('every expression has distinct self-contained vector art, including the joined paws',()=>{
  const css=beanStyles();
  const art=Array.from(css.matchAll(/url\("data:image\/svg\+xml,([^"]+)"\)/g),m=>decodeURIComponent(m[1]));
  assert.equal(art.length,31);
  assert.equal(new Set(art).size,31);
  for(const svg of art){
    assert.match(svg,/^<svg .*viewBox="0 0 120 120".*<\/svg>$/);
    assert.doesNotMatch(svg,/href|<script|<foreignObject|<image|<animate|url\(|\son\w+=/i);
  }
  for(const name of ['sprout','flower'])for(let i=0;i<6;i++){
    assert.ok(css.includes('.bean.'+name+i+'{'));
    assert.ok(css.includes('.bean-pair:not(.solo) .bean.'+name+i+'{'));
  }
});

test('a missing name never changes whose reaction it is, including cached counts',()=>{
  const ctx=boot();
  for(const name of ['',null,undefined,'   ']){
    assert.equal(ctx.reactionOwner({mine:false,name}),'상대의 공감');
    assert.equal(ctx.reactionOwner({mine:true,name}),'내 공감');
  }
  assert.equal(ctx.beanScene({counts:{'🫶':1}}).beans[0].owner,'상대의 공감');
  assert.equal(ctx.reactionQuote('🌙'),'🌙');
});

test('picker choices give a quoted action or cancellation',()=>{
  const ctx=boot();
  for(const [i,key] of keys.entries()){
    assert.equal(ctx.reactionActionLabel(key,false),'“'+labels[i]+'”로 공감하기');
    assert.equal(ctx.reactionActionLabel(key,true),'“'+labels[i]+'” 공감 취소하기');
  }
});
