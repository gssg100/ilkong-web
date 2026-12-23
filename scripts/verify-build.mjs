// 배포 파일은 검사용 파일과 같은 코드여야 하고, 서버 지역 지정은 기록을 두 번 저장하지 않아야 한다.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import vm from 'node:vm';
import {buildPage,compactScript} from './build-web.mjs';

const readable=buildPage({compact:false}),shipped=readFileSync(new URL('../index.html',import.meta.url),'utf8').replace(/\r\n/g,'\n');
const part=(html,tag)=>html.split('<'+tag+'>')[1].split('</'+tag+'>')[0];

test('the shipped page only drops indentation and whole-line comments',()=>{
  assert.equal(shipped,buildPage(),'index.html must be built from src');
  for(const tag of ['script','style']){
    // 문자열과 정규식 안의 공백까지 비교하려고 줄 앞 공백만 지우고 견준다.
    const lines=part(readable,tag).split('\n').map(line=>line.trimStart()).filter(line=>line&&!(tag==='script'&&line.startsWith('//')));
    assert.deepEqual(part(shipped,tag).trim().split('\n'),lines);
  }
  new vm.Script(part(shipped,'script'));new vm.Script(part(readable,'script'));
  assert.ok(Buffer.byteLength(shipped)<1_900_000,'keep room for the next features');
});

test('the compact build refuses syntax whose whitespace is content',()=>{
  assert.throws(()=>compactScript('var a=`\n  b`;'));
  assert.throws(()=>compactScript("var a='x\\\n  y';"));
  assert.throws(()=>compactScript('/*\n // not a comment\n*/'));
  assert.equal(compactScript("  var url='https://a'; // 끝 주석\n    // 줄 주석\n\n  b();"),"var url='https://a'; // 끝 주석\nb();");
});

const api=readFileSync(new URL('../src/modules/api.js',import.meta.url),'utf8').replace(/\r\n/g,'\n');
const pick=(from,to)=>api.slice(api.indexOf(from),api.indexOf(to));
function network(plan,online=true){
  const sent=[],c=vm.createContext({Promise,Date,JSON,Error,Object,String,setTimeout:(f,ms)=>setTimeout(f,ms===450?0:ms),clearTimeout,AbortController,
    window:{AbortController,navigator:{onLine:online},crypto:{randomUUID:()=>'id-'+(++c.n)}},navigator:{onLine:online},n:0,uuid:()=>'u',
    SUPABASE_API_EXEC:'https://x/api',SUPABASE_PUBLIC_KEY:'k',ensureSupabaseSession:()=>Promise.resolve('token'),
    fetch(url,options){
      sent.push({url,body:JSON.parse(options.body)});const step=plan[Math.min(sent.length-1,plan.length-1)];
      if(step==='down')return Promise.reject(new TypeError('Failed to fetch'));
      if(step==='hang')return new Promise((_,no)=>options.signal.addEventListener('abort',()=>no(new DOMException('aborted','AbortError'))));
      return Promise.resolve({ok:step.status<300,status:step.status,json:()=>step.json===undefined?Promise.reject(new Error('html')):Promise.resolve(step.json)});
    }});
  vm.runInContext(pick('      var SUPABASE_REGION=','      function ensureSupabaseSession(){')+pick('      function callSupabaseDirect(','      function callApi('),c);
  return {c,sent,urls:()=>sent.map(x=>x.url.includes('forceFunctionRegion=ap-northeast-1')?'tokyo':'auto')};
}
const good={status:200,json:{ok:true,data:1}};

test('requests run next to the database',async()=>{
  const n=network([good]);
  await n.c.supabaseRequest({op:'home'});await n.c.callSupabaseDirect('apiAddCommentV280',['s','p']);
  assert.deepEqual(n.urls(),['tokyo','tokyo']);
});

test('a read moves to another region once when the region is unreachable',async()=>{
  for(const failure of ['down',{status:503},{status:546,json:{code:'WORKER_LIMIT',message:'x'}}]){
    const n=network([failure,good]);
    assert.equal((await n.c.supabaseRequest({op:'search_posts'})).data,1);
    await n.c.supabaseRequest({op:'home'});
    assert.deepEqual(n.urls(),['tokyo','auto','auto'],'later requests skip the broken region');
  }
});

test('a save is resent with the same request number, never as a second record',async()=>{
  const n=network(['down',good]);
  await n.c.callSupabaseDirect('apiStartPostV221',['s',{title:'a'}]);
  assert.deepEqual(n.urls(),['tokyo','auto']);
  assert.deepEqual(n.sent[0].body,n.sent[1].body);
  assert.ok(n.sent[0].body.requestId);
});

test('login, PIN changes and real server answers are not resent',async()=>{
  for(const call of [n=>n.c.supabaseRequest({op:'login'}),n=>n.c.callSupabaseDirect('apiChangePinV320',['s'])]){
    const n=network(['down',good]);await assert.rejects(call(n));assert.equal(n.sent.length,1);
  }
  for(const status of [401,409,500]){
    const n=network([{status,json:{ok:false,code:status===401?'AUTH':'CONFLICT',error:'안내'}}]);
    await assert.rejects(n.c.supabaseRequest({op:'home'}),/안내/);
    await assert.rejects(n.c.supabaseRequest({op:'home'}));
    assert.deepEqual(n.urls(),['tokyo','tokyo'],'an app answer proves the region works');
  }
});

test('being offline does not turn the region off, and a timeout waits only once',async()=>{
  const off=network(['down'],false);
  await assert.rejects(off.c.supabaseRequest({op:'home'}));await assert.rejects(off.c.supabaseRequest({op:'home'}));
  assert.deepEqual(off.urls(),['tokyo','tokyo']);
  const slow=network(['hang',good]);
  await assert.rejects(slow.c.supabaseRequest({op:'home'},20));
  await slow.c.supabaseRequest({op:'home'});
  assert.deepEqual(slow.urls(),['tokyo','auto']);
});
