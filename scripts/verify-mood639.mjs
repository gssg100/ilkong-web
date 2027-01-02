import assert from 'node:assert/strict';
import test from 'node:test';
import vm from 'node:vm';
import {buildPage} from './build-web.mjs';

const page=buildPage({compact:false});
const display=['🥰 행복','😴 피곤','🥹 뭉클','😟 걱정','😂 웃김'];
const noop=()=>{};
function item(){
  return {
    textContent:'',value:'',attrs:{},classList:{toggle(k,v){this[k]=v;}},
    getAttribute(k){return this.attrs[k];},setAttribute(k,v){this.attrs[k]=v;},
    addEventListener(k,fn){this[k]=fn;},focus(){this.focused=true;},
    querySelector(){return this.child??=item();},querySelectorAll(){return [];}
  };
}
function buttons(key){
  const rows=page.matchAll(new RegExp('<button [^>]* '+key+'="([^"]+)">([^]*?)</button>','g'));
  return Array.from(rows,([,emoji,html])=>{
    const b=item();b.attrs[key]=emoji;b.textContent=html.replace(/<[^>]+>/g,'');return b;
  });
}
function setup(){
  const composer=buttons('data-mood'),checkin=buttons('data-checkin-mood'),saved=[];
  const elements={},el=id=>elements[id]??=item();
  const state={selectedMood:'',composerMode:'create',checkinMood:'',activeTab:'records'};
  const c=vm.createContext({
    el,state,saved,composer,checkin,document:{createElement:item,querySelectorAll(selector){
      return {'#moodChoices .mood-btn':composer,'.checkin-mood':checkin,'.checkin-condition':[]}[selector];
    }},
    text:(node,value)=>node.textContent=value,saveDraft:()=>saved.push(state.selectedMood),
    markComposerMutation:noop,composerDraftLocked:()=>false,today:()=>'2026-12-30',
    formatKoreanDate:v=>v,checkinRetryDay:()=>'',clockTime:noop,localDateString:noop,
    calendarDay:()=>NaN,recordSearchQuery:noop,titleForDisplay:noop,isTripPost:()=>false,searchCommentSummaryHtml:()=>''
  });
  vm.runInContext(page.match(/var moodLabels=.*?;/)[0],c);
  vm.runInContext(page.match(/var WISH652=.*?;/)[0],c);
  for(const name of ['bindComposerMood','wish652','renderWish652','favoriteText652','whenLabel652','renderMoodChoices','selectMood','renderCheckinChoices',
    'renderCheckinDay','renderComposerDateHint','postCard','escapeHtml','filteredPosts']){
    const body=page.match(new RegExp('^      function '+name+'\\([^]*?^      }','m'));
    assert.ok(body,name);vm.runInContext(body[0],c);
  }
  c.bindComposerMood();
  return c;
}
test('mood summary follows the body and comes before photos, with matching check-in names',()=>{
  const c=setup();
  assert.match(page,/id="normalBodyField"[^]*?<\/div>\s*<details id="moodField"[^>]* open>\s*<summary id="moodSummary">[^]*?<\/details>\s*<div id="wishField652"[^]*?<\/div><\/div>\s*<div id="photoField"/);
  assert.match(page,/id="moodChoices"[^>]*aria-labelledby="moodLabel" aria-describedby="moodHint"/);
  assert.deepEqual(c.composer.map(b=>b.textContent),display);
  assert.deepEqual(c.checkin.map(b=>b.textContent),display.slice(0,4));
  assert.deepEqual(c.checkin.map(b=>b.attrs['data-checkin-mood']),c.composer.slice(0,4).map(b=>b.attrs['data-mood']));
});
test('one mood at a time, tap again to clear, no change to the body or check-in',()=>{
  const c=setup();
  c.state.checkinMood='😴';c.renderCheckinChoices();
  c.el('postBody').value='가상 글';
  for(const [i,button] of c.composer.entries()){
    button.click();
    assert.equal(c.state.selectedMood,display[i].split(' ')[0]);
    assert.equal(c.el('moodValue').textContent,display[i]);
    assert.equal(c.el('moodSummary').focused,true);
    assert.deepEqual(c.composer.map(b=>b.attrs['aria-pressed']),display.map((v,n)=>String(n===i)));
  }
  c.composer[4].click();
  assert.equal(c.el('moodValue').textContent,'선택');
  assert.ok(c.composer.every(b=>b.attrs['aria-pressed']==='false'));
  assert.deepEqual(c.saved,['🥰','😴','🥹','😟','😂','']);
  assert.equal(c.el('postBody').value,'가상 글');
  assert.equal(c.state.checkinMood,'😴');assert.equal(c.checkin[1].attrs['aria-pressed'],'true');
});
test('restored and locked drafts retain their mood without triggering writes',()=>{
  const c=setup();
  c.state.selectedMood='🥹';c.renderMoodChoices();
  assert.equal(c.el('moodValue').textContent,'🥹 뭉클');
  c.state.saving=true;c.composer[3].click();
  c.state.saving=false;c.composerDraftLocked=()=>true;c.composer[2].click();
  assert.equal(c.state.selectedMood,'🥹');assert.deepEqual(c.saved,[]);
});
test('selected date updates the mood labels independently for writing and check-in',()=>{
  const c=setup();
  for(const day of ['2026-12-29',c.today()]){
    const label=day===c.today()?'내 기분':'그날 기분';
    c.el('recordDate').value=day;c.renderComposerDateHint();
    assert.equal(c.el('moodLabel').textContent,label);
    c.state.checkinDay={first:day,chosen:day,confirmed:c.today()};c.renderCheckinDay();
    assert.equal(c.el('checkinMoodLabel').textContent,label+' · 선택');
  }
});
test('post badges show words but mood filters and saved values still use the original emoji',()=>{
  const c=setup();
  const posts=c.composer.map(b=>Object.freeze({mood:b.attrs['data-mood']}));
  for(const [i,post] of posts.entries()){
    assert.ok(c.postCard(post,true).innerHTML.includes(display[i]+'</span>'));
    c.state.catFilter='MOOD:'+post.mood;
    assert.deepEqual(c.filteredPosts(posts),[post]);
    assert.ok(page.includes('value="'+c.state.catFilter+'"'));
  }
  assert.ok(c.postCard({mood:'<old>'},true).innerHTML.includes('&lt;old&gt;'));
  assert.ok(c.postCard({mood:'constructor'},true).innerHTML.includes('>constructor</span>'));
});
test('a wish is the first line of the body, replaces itself and leaves the rest of the text alone',()=>{
  const c=setup(),field=c.el('postBody');field.maxLength=60;field.value='오늘은 길었다\n내일 봐';
  c.state.compositionTarget=null;c.isImeComposing=()=>false;c.scheduleDraftSave=()=>c.saved.push(field.value);c.toast=m=>c.note=m;
  vm.runInContext(page.match(/^      function chooseWish652\([^]*?^      }/m)[0],c);
  const pick=label=>c.chooseWish652({textContent:label});
  pick('안아 줘');assert.equal(field.value,'지금 내 마음 · 안아 줘\n오늘은 길었다\n내일 봐');assert.equal(c.wish652(),'안아 줘');
  pick('들어줬으면 해');assert.equal(field.value,'지금 내 마음 · 들어줬으면 해\n오늘은 길었다\n내일 봐');
  pick('들어줬으면 해');assert.equal(field.value,'오늘은 길었다\n내일 봐');
  assert.equal(c.saved.length,3);
  field.value='가'.repeat(55);pick('안아 줘');assert.equal(field.value,'가'.repeat(55));assert.match(c.note,/글자 수/);
  c.state.saving=true;field.value='';pick('안아 줘');assert.equal(field.value,'');
});
