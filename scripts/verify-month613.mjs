import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';

const source=readFileSync(new URL('../src/modules/duo.js',import.meta.url),'utf8');
const flush=()=>new Promise(resolve=>setImmediate(resolve));
function node(){
  const el={attrs:{},children:[],options:[],add(opt){this.options.push(opt);},
    setAttribute(k,v){this.attrs[k]=v;},append(...items){this.children.push(...items);},
    appendChild(item){this.append(item);},replaceChildren(){this.children.length=0;},
    contains(item){return this.children.includes(item);},focus(){this.focused=true;}};
  el.classList={
    contains(k){return el.className.split(' ').includes(k);},
    toggle(k,on){
      const set=new Set(el.className.split(' '));
      if(on)set.add(k);else set.delete(k);
      el.className=[...set].join(' ');
    }
  };
  return el;
}
function setup(){
  let active=true;
  const jobs=[],chosen=[],visited=[];
  const c=vm.createContext({
    document:{createElement:node},
    Option:function(label,value){this.label=label;this.value=value;},
    reactionButton:(className,textContent,onclick)=>Object.assign(node(),{className,textContent,onclick}),
    observeImage(id,button,variant){button.photo=id;assert.equal(variant,'thumbnail');},
    show:n=>n.hidden=false,hide:n=>n.hidden=true,text:(n,s)=>n.textContent=s,
    pagedRequest(name,params){
      assert.equal(name,'search_posts');
      return new Promise((resolve,reject)=>jobs.push({params,resolve,reject}));
    }
  });
  vm.runInContext(source,c);
  const box=c.monthPhotoPicker('2026-06',()=>active,id=>chosen.push(id));
  const [bar,status,grid,more]=box.children,[month,all]=bar.children;
  const nav=key=>c.monthNavigation(key,'2026-06',month=>visited.push(month)).children;
  return {jobs,bar,status,grid,more,month,all,chosen,nav,visited,leave(){active=false;}};
}
function page(ids,{revision='r1',nextOffset=ids.length,hasMore=false}={}){
  return {revision,nextOffset,hasMore,posts:ids.map(id=>({recordDate:'2026-06-01',images:[{id}]}))};
}
test('month choice respects the current year, clamps future months and supports a direct return',()=>{
  const {nav,visited}=setup();
  const [prev,toggle,next,panel]=nav('2025-11');
  const [year,month,choose,now]=panel.children;
  toggle.onclick();
  assert.equal(toggle.attrs['aria-expanded'],'true');
  assert.equal(year.value,'2025');assert.equal(month.value,'11');
  year.value='2026';year.onchange();
  assert.equal(month.value,'06');assert.equal(month.options.filter(x=>x.disabled).length,6);
  month.value='07';choose.onclick();assert.deepEqual(visited,[]);
  month.value='02';choose.onclick();now.onclick();prev.onclick();next.onclick();
  assert.deepEqual(visited,['2026-02','2026-06','2025-10','2025-12']);
  assert.equal(nav('2000-01')[0].disabled,true);assert.equal(nav('2026-06')[2].disabled,true);
});
test('month navigator closes on Escape or unchanged choice without reopening the draft',()=>{
  const {nav,visited}=setup();
  const [,toggle,,panel]=nav('2026-01');
  toggle.onclick();panel.onkeydown({key:'Escape',preventDefault(){},stopPropagation(){}});
  assert.equal(toggle.attrs['aria-expanded'],'false');assert.equal(toggle.focused,true);
  toggle.onclick();panel.children[2].onclick();assert.deepEqual(visited,[]);
  assert.equal(panel.classList.contains('hidden'),true);
});
test('picker loads just the chosen record month, pages by post and deduplicates photo ids',async()=>{
  const {jobs,more,grid,chosen}=setup();
  assert.equal(jobs.length,0);more.onclick();more.onclick();assert.equal(jobs.length,1);
  assert.deepEqual(JSON.parse(JSON.stringify(jobs[0].params)),{filters:{photo:true,month:'2026-06'},offset:0,limit:12});
  jobs[0].resolve(page(Array.from({length:12},(_,i)=>'p'+i),{hasMore:true}));await flush();
  more.onclick();assert.equal(jobs[1].params.offset,12);
  jobs[1].resolve(page(['p11','p12']));await flush();
  assert.equal(grid.children.length,13);assert.equal(more.hidden,true);
  const last=grid.children.at(-1);last.onclick();last.onclick();
  assert.deepEqual(chosen,['p12']);assert.equal(grid.children.length,0);
});
test('late monthly responses cannot replace all-period search or change the selected id',async()=>{
  const {jobs,month,all,more,grid,chosen,status}=setup();
  more.onclick();all.onclick();assert.equal('month' in jobs[1].params.filters,false);
  jobs[1].resolve(page(['all']));await flush();jobs[0].resolve(page(['late']));await flush();
  assert.match(status.textContent,/전체 기간/);assert.deepEqual(grid.children.map(x=>x.photo),['all']);
  const stale=grid.children[0];month.onclick();stale.onclick();
  assert.deepEqual(chosen,[]);assert.equal(jobs[2].params.offset,0);
  jobs[2].resolve(page(['new']));await flush();grid.children[0].onclick();
  assert.deepEqual(chosen,['new']);
});
test('picker offers a retry after a network failure and explains an empty month separately',async()=>{
  const {jobs,more,status,all}=setup();
  more.onclick();jobs[0].reject(new Error());await flush();
  assert.equal(more.disabled,false);assert.match(status.textContent,/다시 시도/);
  more.onclick();jobs[1].resolve(page([]));await flush();
  assert.match(status.textContent,/한마디/);assert.match(status.textContent,/전체 기간/);
  all.onclick();jobs[2].resolve(page([]));await flush();
  assert.match(status.textContent,/한마디/);assert.equal(more.hidden,true);
});
test('revision changes clear stale pages and restart pagination from zero',async()=>{
  const {jobs,more,status,grid}=setup();
  more.onclick();jobs[0].resolve(page(['old'],{hasMore:true}));await flush();
  more.onclick();jobs[1].resolve(page(['new'],{revision:'r2'}));await flush();
  assert.equal(grid.children.length,0);assert.match(status.textContent,/처음부터/);
  more.onclick();assert.equal(jobs[2].params.offset,0);
  jobs[2].resolve(page(['new'],{revision:'r2'}));await flush();
  assert.deepEqual(grid.children.map(x=>x.photo),['new']);
});
test('leaving a month or account prevents late results and selection of detached photos',async()=>{
  const {jobs,grid,chosen,more,leave}=setup();
  more.onclick();jobs[0].resolve(page(['first'],{hasMore:true}));await flush();
  more.onclick();leave();jobs[1].resolve(page(['late']));await flush();
  grid.children[0].onclick();assert.deepEqual(chosen,[]);
  assert.deepEqual(grid.children.map(x=>x.photo),['first']);
});
