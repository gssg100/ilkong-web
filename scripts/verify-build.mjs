// 배포 파일은 검사용 파일과 같은 코드여야 하고, 서버 지역 지정은 기록을 두 번 저장하지 않아야 한다.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import vm from 'node:vm';
import {guideLiteral} from './pack-guides.mjs';
import {buildPage,compactScript,compactDomCalls,compactAttributes,packStyles,styleMatches} from './build-web.mjs';

const readable=buildPage({compact:false}),shipped=readFileSync(new URL('../index.html',import.meta.url),'utf8').replace(/\r\n/g,'\n');
const part=(html,tag)=>html.split('<'+tag+'>')[1].split('</'+tag+'>')[0];

function restoreStyles(page){
  const scripts=[...page.matchAll(/<script data-css>([\s\S]*?)<\/script>/g)];
  assert.equal(scripts.length,1);
  const style={textContent:part(page,'style')};
  assert.ok(style.textContent.includes('.hidden{')&&style.textContent.includes('.login-status{'));
  vm.runInNewContext(scripts[0][1],{document:{currentScript:{previousElementSibling:style}}},{timeout:2000});
  return style.textContent;
}
// Recover the ordinary property calls before the existing line-by-line ASI
// check. Read back the emitted constants independently from the built script.
function expandDomCalls(script){
  const header="(function () {'use strict';";
  assert.ok(script.startsWith(header));
  const declaration=script.slice(header.length).match(/^const ([^;]+);/);
  assert.ok(declaration);
  const names=new Map();
  for(const part of declaration[1].split(',')){
    assert.match(part,/^(?:\$(?:[a-zA-Z]{1,2}|\d[a-zA-Z]|[a-zA-Z]\d|\d+)|[A-Z]{2}|[a-z][A-Z0-9]|[A-Z][a-z0-9])='[a-zA-Z0-9가-힣. #?!:_·…()_-]+'$/);
    const [key,value]=part.split('=');
    assert.ok(!names.has(key));
    names.set(key,value.slice(1,-1));
  }
  let body=script.slice(header.length+declaration[0].length);
  const calls=body.match(/^const ((?:(?:_[a-zA-Z0-9]|[a-zA-Z]_)=[a-zA-Z0-9]+,?)+);/);
  if(calls){
    const refs=new Map(calls[1].split(',').map(pair=>pair.split('=')));
    assert.equal(refs.size,calls[1].split(',').length);
    body=body.slice(calls[0].length).replace(/unpack90\('[^']*'\)|(?<![.$\u200c\u200d\p{ID_Continue}])(?:_[a-zA-Z0-9]|[a-zA-Z]_)(?=\()/gu,
      token=>refs.get(token)||token);
  }
  if(body.includes('var $_,state = $_ = {')){
    body=body.replace('var $_,state = $_ = {',()=>'var state = {')
      .replace(/unpack90\('[^']*'\)|\$_(?=[.[])/g,s=>s==='$_'?'state':s);
  }
  // An arbitrary five- or six-byte sequence, including "[$H]", can occur by
  // coincidence inside the base-90 HEIF archive. Compare it verbatim.
  return header+body.replace(/unpack90\('[^']*'\)|(\$(?:\d[a-zA-Z]|[a-zA-Z]\d|[2-9]\d*|[01]\d+))|\[(\$[a-zA-Z]{1,2}|[A-Z]{2})\]|\b([a-z][A-Z0-9]|[A-Z][a-z0-9])\b/g,(all,id,key,short)=>{
    if(short)return names.has(short)?"'"+names.get(short)+"'":all;
    if(id){assert.ok(names.has(id));return "'"+names.get(id)+"'";}
    if(!key||(!key.startsWith('$')&&!names.has(key)))return all;
    assert.ok(names.has(key));
    return '.'+names.get(key);
  });
}

test('DOM calls preserve the receiver and leave strings, comments, regex and optional chains intact',()=>{
  const src=[
    '    (function () {',"      'use strict';",
    "var o={value:3,appendChild:function(n){return this.value+n;}};",
    "var a=o.appendChild(4);",
    "var t='x.appendChild(1)';",
    'var s="a.createElement(2)";',
    "var r=/x.appendChild(1)/; // test o.appendChild(1)",
    "var v=o?.appendChild(5);",
    "var b=o.appendChild?.(6);",
    "return [a,t,s,r.source,v,b];","    })();"
  ].join('\n');
  const out=compactDomCalls(src);
  assert.ok(out.includes('var a=o[$b](4);'));
  for(const line of src.split('\n').slice(4,9))assert.ok(out.includes(line));
  assert.deepEqual(Array.from(vm.runInNewContext(out)),Array.from(vm.runInNewContext(src)));
  assert.equal(expandDomCalls(compactScript(out)),compactScript(src));
  assert.throws(()=>compactDomCalls(src.replace('var a=', 'var $a=')),/Reserved DOM/);
  assert.throws(()=>compactDomCalls("not an IIFE"),/strict app scope/);
});

test('state member shortcut is reversible and preserves the shared object and unrelated receivers',()=>{
  const src=["    (function () {","      'use strict';",
    "      var state = {","        value:4,other:3","      };",
    "var box={},copy=state.other;box.state={value:20};",
    "state.value++;",
    "function read(){return ++state.value;}",
    "var n=read();",
    "var info='state.value';",
    "var match=/state.value/.test(info);",
    "return [copy,state.value,n,info,match,box.state.value].join('|');","    })();"].join('\n');
  const built=compactDomCalls(src);
  assert.ok(built.includes('$_['));
  assert.ok(built.includes("var info='state.value'"));
  assert.equal(expandDomCalls(compactScript(built)),compactScript(src));
  assert.equal(vm.runInNewContext(built),'3|6|6|state.value|true|20');
  for(const line of ['var $_=2;','state={value:8};','function test(state){return state.value;}',
    'function test(...state){return state.length;}','function test({state}){}',
    'var st\\u0061te;','var st\\u{61}te;','box. state.value=3;']){
    const sample=src.replace('var n=read();',()=>line+'\nvar n=read();');
    const result=compactDomCalls(sample);
    assert.ok(!result.includes('var $_,state'));
    assert.equal(expandDomCalls(compactScript(result)),compactScript(sample));
    assert.equal(vm.runInNewContext(result),vm.runInNewContext(sample));
  }
});

test('private helper aliases retain function identity, arguments, hoisting and method receivers',()=>{
  const src=["    (function () {","      'use strict';",
    "var _a=1,reads=0,obj={value:5};","var early=calendarDay(++reads);",
    "      function calendarDay(n){return n+reads;}",
    "obj['calendar'+'Day']=function(n){return this.value+n;};",
    "var second=calendarDay(++reads);",
    "return [early,second,obj.calendarDay(2),reads,_a,'calendarDay(7)'].join('/');","    })();"].join('\n');
  const out=compactDomCalls(src);
  assert.match(out,/;const _b=calendarDay;/);
  assert.ok(out.includes('var early=_b(++reads);')&&out.includes('function calendarDay(n)'));
  assert.equal(vm.runInNewContext(out),'2/4/7/2/1/calendarDay(7)');
  assert.equal(expandDomCalls(compactScript(out)),compactScript(src));
  for(const line of ['calendarDay=function(){return 3;};','function nested(calendarDay){return calendarDay();}',
    'function nested(){function calendarDay(){return 0;}}',
    'function nested(){function\ncalendarDay(){return 0;}}','var other={calendarDay(){return 2;}};',
    'var _\\u0062=1;','var other=calendarDay;','obj. calendarDay(7);']){
    const changed=src.replace('var second=',()=>line+'\nvar second=');
    const result=compactDomCalls(changed);
    assert.doesNotMatch(result,/;const _\w=calendarDay;/);
    assert.equal(expandDomCalls(compactScript(result)),compactScript(changed));
    assert.equal(vm.runInNewContext(result),vm.runInNewContext(changed));
  }
});

test('additional private calls skip both reserved spellings and nested bindings',()=>{
  const first=Array.from('abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789',s=>'_'+s+'=0');
  const src=["    (function () {","      'use strict';",
    "var "+first.join(',')+",a_=2;",
    "      function calendarDay(n){return n+1;}",
    "function inside(b_){return calendarDay(b_)+a_;}",
    "return inside(8);","    })();"].join('\n');
  const out=compactDomCalls(src);
  assert.match(out,/;const c_=calendarDay;/);
  assert.equal(vm.runInNewContext(out),11);
  assert.equal(expandDomCalls(compactScript(out)),compactScript(src));
  const full=src.replace("var ","var "+Array.from('abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ',s=>s+'_=0').join(',')+",");
  assert.doesNotMatch(compactDomCalls(full),/=calendarDay;/);
});

test('property aliases preserve reads, writes, calls, chained access and evaluation order',()=>{
  const src=[
    '    (function () {',"      'use strict';",
    'var reads=0,writes=0,lookups=0,data=4;',
    'var obj={get value(){reads++;return data;},set value(v){writes++;data=v;},',
    'append:function(v){return this.value+v;},dataset:{postId:123},checked:true};',
    'function get(){lookups++;return obj;}',
    'get().value+=3;',
    'var result=get().append(get().dataset.postId);',
    'delete obj.checked;',
    'var none=null,missing=none?.dataset.postId;',
    'var suffix={value한글:1,value$end:2,value_:3,value3:4};',
    'return [result,missing,obj.checked,data,lookups,reads,writes,',
    'suffix.value한글,suffix.value$end,suffix.value_,suffix.value3];',
    '    })();'
  ].join('\n');
  const out=compactDomCalls(src);
  assert.ok(!out.includes('get().value')&&!out.includes('get().dataset.postId'));
  assert.ok(out.includes('none?.dataset')&&out.includes('suffix.value한글,suffix.value$end,suffix.value_,suffix.value3'));
  assert.deepEqual(Array.from(vm.runInNewContext(out)),Array.from(vm.runInNewContext(src)));
  assert.equal(expandDomCalls(compactScript(out)),compactScript(src));
  for(const alias of ['$Z','$ab','$ZZ','$\\u005A','\\u0024A','\\u{024}y']){
    assert.throws(()=>compactDomCalls(src.replace('var reads=', 'var '+alias+'=')),/Reserved DOM/);
  }
});

test('two letter aliases keep the receiver, property updates and quoted labels intact',()=>{
  const src=["    (function () {","      'use strict';",
    "var obj={checkupDate:4,contains:function(n){return n===this.checkupDate;}};",
    "obj.checkupDate++;",
    "return [obj.contains(5),'obj.checkupDate'].join(' ');","    })();"].join('\n');
  const built=compactDomCalls(src);
  assert.match(built,/obj\[[A-Z]{2}\]\(5\)/);
  assert.equal(vm.runInNewContext(built),'true obj.checkupDate');
  assert.equal(expandDomCalls(compactScript(built)),compactScript(src));
});
test('short keys cannot shadow locals, nested parameters, globals or escaped identifiers',()=>{
  const src=["    (function () {","      'use strict';",
    "var AA=3,obj={contains:function(n){return n===this.checkupDate;},checkupDate:9};",
    "function test(AB){",
    "return obj.contains(AA+AB+AC);}",
    "return [test(2),[AA],'[AD]'].join(' ');","    })();"].join('\n');
  const built=compactDomCalls(src);
  assert.ok(built.includes('obj[AE]('));
  assert.equal(vm.runInNewContext(built,{AC:4}),'true 3 [AD]');
  assert.equal(expandDomCalls(compactScript(built)),compactScript(src));
  const caps=Array.from('ABCDEFGHIJKLMNOPQRSTUVWXYZ');
  const all=caps.flatMap(x=>caps.map(y=>x+y)).join(' ');
  for(const altered of [
    src.replace('var AA','var \\u0041A'),
    src.replace('test(AB)','test(A\\u{00042})'),
    src.replace('[AD]',all)
  ]){
    const fallback=compactDomCalls(altered);
    assert.match(fallback,/obj\[\$[a-zA-Z]{2}\]\(/);
    assert.equal(vm.runInNewContext(fallback,{AC:4}),vm.runInNewContext(altered,{AC:4}));
    assert.equal(expandDomCalls(compactScript(fallback)),compactScript(altered));
  }
});

test('quoted slashes and escaped quotes are isolated from comments, regex and division',()=>{
  const untouched=[
    "var re=/['\"/]/.test('a/b')&&obj.value;",
    "var half='a/b'&&obj.value/2;",
    "var n=obj.value; // 'obj.value' /"
  ];
  const src=["    (function () {","      'use strict';",
    "var obj={value:8};",
    "var a='it\\'s obj.value </b>'+obj.value;",
    'var b="x/\\\"obj.value\\\""+obj.value;',
    ...untouched,
    "return [a,b,re,half,n].join('|');","    })();"].join('\n');
  const out=compactDomCalls(src);
  for(const line of untouched)assert.ok(out.includes(line));
  assert.equal(out.match(/\+obj\[\$[a-zA-Z]\]/g).length,2);
  assert.equal(vm.runInNewContext(out),vm.runInNewContext(src));
  assert.equal(expandDomCalls(compactScript(out)),compactScript(src));
});

test('id aliases share only names and leave strings, member calls and repeated lookups intact',()=>{
  const src=["    (function () {","      'use strict';",
    "var hits=0;function el(id){return id+(++hits);}",
    'var s="el(\'abcdefghij\')";',
    "var example={el:function(x){return x;}};example.el('abcdefghij');",
    "return [el('abcdefghij'),el('abcdefghij'),el('abcdefghij'),s];","    })();"].join('\n');
  const out=compactDomCalls(src);
  assert.match(out,/return \[el\(\$2\),el\(\$2\)/);
  assert.ok(out.includes("example.el('abcdefghij')"));
  assert.deepEqual(Array.from(vm.runInNewContext(out)),['abcdefghij1','abcdefghij2','abcdefghij3',"el('abcdefghij')"]);
  assert.equal(expandDomCalls(compactScript(out)),compactScript(src));
  assert.throws(()=>compactDomCalls(src.replace('var hits','var $2')),/Reserved id/);
});
test('two-character labels avoid locals, object keys, parameters, globals and quoted text',()=>{
  const rows=Array.from({length:1900},(_,i)=>"'선택 항목 "+i+"'").join(',');
  const src=["    (function () {","      'use strict';",
    "var aA=1,obj={aB:2},word='aC';",
    "function sum(aD){return aA+obj.aB+aD+aE+a0+Aa;}",
    "var one=["+rows+"],two=["+rows+"],three=["+rows+"];",
    "return [sum(3),word,one,two,three].join('|');","    })();"].join('\n');
  const out=compactDomCalls(src),globals={aE:4,a0:5,Aa:6};
  assert.ok(out.includes("aF='선택 항목 8'"));
  assert.ok(out.includes("a1='선택 항목 ")&&out.includes("Ab='선택 항목 ")&&out.includes("$10='선택 항목 "));
  assert.equal(expandDomCalls(compactScript(out)),compactScript(src));
  assert.equal(vm.runInNewContext(out,globals),vm.runInNewContext(src,globals));
  for(const name of ['\\u0061A','a\\u{000041}','a\\u0030']){
    const escaped=src.replace('var aA=','var '+name+'=');
    const built=compactDomCalls(escaped);
    assert.ok(built.includes("$10='선택 항목 8'"));
    assert.equal(expandDomCalls(compactScript(built)),compactScript(escaped));
  }
});
test('mixed id aliases round-trip every boundary before returning to decimal ids',()=>{
  const rows=Array.from({length:1150},(_,i)=>"'선택 항목 "+i+"'").join(',');
  const src=["    (function () {","      'use strict';",
    "var a\\u0041=1;",
    "var one=["+rows+"],two=["+rows+"],three=["+rows+"];",
    "var lookup={},values=one.map(function(x,i){lookup[x]=i;return lookup[two[i]]+lookup[three[i]];});",
    "return values.join(',')+'a'.replace(/(a)/,'$1');","    })();"].join('\n');
  const out=compactDomCalls(src);
  for(const [i,key] of [[99,'$99'],[100,'$0a'],[619,'$9Z'],[620,'$a0'],[1139,'$Z9'],[1140,'$100']]){
    assert.ok(out.includes(key+"='선택 항목 "+(i-2)+"'"),key);
  }
  assert.equal(expandDomCalls(compactScript(out)),compactScript(src));
  assert.equal(vm.runInNewContext(out),vm.runInNewContext(src));
  for(const key of ['$0a','$1Z','$9Z','$a0','$Z9','$1\\u005A']){
    assert.throws(()=>compactDomCalls(src.replace('var one=', 'var '+key+'=')),/Reserved id/);
  }
});
test('pooled labels remain ordinary string values without changing keys, directives or function names',()=>{
  const src=["    (function () {","      'use strict';",
    "var a=['가상 항목','가상 항목','가상 항목'];",
    "var b={other:2,'가상 항목':1};",
    "var f=function(){return'가상 항목';};",
    "var untouched=\"'가상 항목'\";",
    "var ignored='가상 항목'; // '가상 항목'",
    "var regular=/가상 항목/.test('가상 항목');",
    "return [a.join('-'),b['가상 항목'],f(),regular,untouched,ignored,a[0]==='가상 항목'];","    })();"].join('\n');
  const out=compactDomCalls(src);
  assert.ok(out.includes('var a=[$2,$2,$2];'));
  for(const line of src.split('\n').slice(3,8))assert.ok(out.includes(line));
  assert.deepEqual(Array.from(vm.runInNewContext(out)),Array.from(vm.runInNewContext(src)));
  assert.equal(expandDomCalls(compactScript(out)),compactScript(src));
});
test('release metadata, API calls and isolated worker text do not rely on pooled labels',()=>{
  const rows=["var RELEASE_INFO = {","notes:['important','important','important']","};",
    "async function decodeHeifBitmap(){","var o={","};","return ['important','important','important'];","}",
    "async function runHeifWorker(){}",
    "callApi('apiLongRequestName');".repeat(4),
    "if(document.readyState==='loading')return;".repeat(4)];
  const src=["    (function () {","      'use strict';",...rows,
    "return ['important','important','important'];","    })();"].join('\n');
  const out=compactDomCalls(src);
  assert.ok(out.includes(rows.join('\n')));
  assert.ok(out.includes('return [$2,$2,$2];'));
  assert.equal(expandDomCalls(compactScript(out)),compactScript(src));
  assert.throws(()=>compactDomCalls(src.replace("async function runHeifWorker(){}","")),/Unclosed standalone/);
});

test('serialized HEIF worker functions do not depend on app-scope aliases',()=>{
  const worker=part(shipped,'script').split('async function decodeHeifBitmap(')[1].split('async function runHeifWorker(')[0];
  assert.ok(worker.includes('async function heifWorkerMessage('));
  assert.doesNotMatch(worker,/\[(?:\$[A-Za-z]{1,2}|[A-Z]{2})\]|\$\d+|\$[A-Za-z]\d/);
});

// Compare every character at the original line boundaries. A missing newline
// is legal only after punctuation that cannot end a comment or rely on ASI.
function verifyScript(lines,script){
  let pos=0;
  for(const [i,line] of lines.entries()){
    assert.ok(script.startsWith(line,pos),'script differs on source line '+(i+1));
    pos+=line.length;
    if(i===lines.length-1)break;
    if(script[pos]==='\n')pos++;
    else assert.ok(!line.includes('/')&&[';',',','{'].includes(line.at(-1)),'unsafe join on source line '+(i+1));
  }
  assert.equal(pos,script.length,'unexpected script suffix');
}

test('restored styles and shipped script match the readable build line by line',()=>{
  assert.equal(shipped,buildPage(),'index.html must be built from src');
  const styles=part(readable,'style').split('\n').map(line=>line.trimStart()).filter(Boolean);
  assert.deepEqual(restoreStyles(shipped).trim().split('\n'),styles);
  const lines=part(readable,'script').split('\n').map(line=>line.trimStart()).filter(line=>line&&!line.startsWith('//'));
  const app=part(shipped,'script').trim(),expanded=expandDomCalls(app);
  verifyScript(lines,expanded);
  assert.ok(Buffer.byteLength(expanded)-Buffer.byteLength(app)>43000);
  new vm.Script(part(shipped,'script'));new vm.Script(part(readable,'script'));
  assert.ok(Buffer.byteLength(shipped)<1_900_000,'keep room for the next features');
});

test('CSS references round-trip repeated Unicode, escaped delimiters, literal tildes and closing tags',()=>{
  const head='.hidden{display:none}.login-status{color:black}\n.topbar{position:sticky}';
  for(const body of ['~~~','a~b </script> 🌱 가나'.repeat(12),'a'.repeat(99000),'영문"123\\\n'.repeat(1520)]){
    assert.equal(restoreStyles(packStyles(head+body)),head+body);
  }
  assert.throws(()=>packStyles('body{}'),/login/);
  assert.throws(()=>packStyles(head+'a'.repeat(262144)),/full/);
});

test('style packing can reuse an older rule after a shorter prefix match',()=>{
  const head='.hidden{display:none}.login-status{color:black}\n.topbar{position:sticky}';
  const rule='.card{border-color:var(--text);padding:12px 14px 16px}';
  const css=head+rule+'.card{margin:0}\n'+rule;
  const page=packStyles(css);
  assert.equal(page,packStyles(css));
  assert.equal(restoreStyles(page),css);
  const body=css.slice(css.indexOf('\n.topbar')),at=body.lastIndexOf(rule);
  const {lengths,distances}=styleMatches(body);
  assert.equal(lengths[at],rule.length);
  assert.equal(at-distances[at],body.indexOf(rule));
});

test('style dictionary round-trips all literal widths, overlapping runs and long-distance references',()=>{
  const head='.hidden{display:none}.login-status{color:black}\n.topbar{position:sticky}';
  const alphabet=Array.from({length:65536},(_,i)=>String.fromCharCode(i)).join('');
  const body=alphabet+alphabet.slice(0,257)+'aaa'.repeat(90)+'😀'.repeat(400);
  const packed=packStyles(head+body);
  assert.equal(restoreStyles(packed),head+body);
  const {lengths,distances}=styleMatches(body);
  assert.equal(distances[alphabet.length],65536);
  assert.equal(lengths[alphabet.length],257);
  assert.ok(distances.some((d,i)=>d>0&&d<lengths[i]));
});

test('damaged or truncated style data fails before changing the login style',()=>{
  const head='.hidden{display:none}.login-status{color:black}\n.topbar{position:sticky}';
  const page=packStyles(head+'.card{margin:8px}'.repeat(260));
  const code=page.split('<script data-css>')[1].split('</script>')[0];
  const start=code.lastIndexOf('})("')+4;
  assert.ok(start>4);
  for(const bad of [code.slice(0,start)+'9'+code.slice(start+1),code.slice(0,start+1)+code.slice(start+6)]){
    const style={textContent:'login'};
    assert.throws(()=>vm.runInNewContext(bad,{document:{currentScript:{previousElementSibling:style}}},{timeout:2000}),/CSS/);
    assert.equal(style.textContent,'login');
  }
});

test('attribute compaction preserves every template attribute, quoted text and accessibility label',()=>{
  const tags=page=>page.replace(/<(style|script)>[\s\S]*?<\/\1>/g,'')
    .split('\n').map(l=>l.trimStart()).filter(Boolean).join('\n');
  const before=tags(readable),after=tags(shipped.replace(/<script data-css>[\s\S]*?<\/script>/,''));
  const requote=html=>html.replace(/(\s[\w:-]+=)([a-zA-Z0-9_-]+)(?=\s|>)/g,'$1"$2"');
  assert.equal(requote(after),requote(before));
  const original='<button id="k" class="a" aria-label="두 단어" data-count="3" data-key="a=b" title="a > b">';
  assert.equal(requote(compactAttributes(original)),original);
  for(const fixed of ['<input type="text" maxlength="12">','<span id="k" title="a b">','<br class="a"/>','<!-- <b role="x"> -->']){
    assert.equal(compactAttributes(fixed),fixed);
  }
});

test('the compact build refuses syntax whose whitespace is content',()=>{
  assert.throws(()=>compactScript('var a=`\n  b`;'));
  assert.throws(()=>compactScript("var a='x\\\n  y';"));
  assert.throws(()=>compactScript('/*\n // not a comment\n*/'));
  assert.equal(compactScript("  var url='https://a'; // 끝 주석\n    // 줄 주석\n\n  b();"),"var url='https://a'; // 끝 주석\nb();");
});

test('script joining preserves ASI, inline comments, quoted spaces and regular expressions',()=>{
  const source=[
    'function f(){','return','3;','}','var a=1','var b=2','++a; // ending;','b++;',
    'var t="a  b";','var r=/a  b/;','[a,','b,','f(),r.test(t)]'
  ];
  const result=compactScript(source.join('\n'));
  assert.equal(result,'function f(){return\n3;}\nvar a=1\nvar b=2\n++a; // ending;\nb++;var t="a  b";var r=/a  b/;\n[a,b,f(),r.test(t)]');
  verifyScript(source,result);
  assert.deepEqual(Array.from(vm.runInNewContext(result)),[2,3,undefined,true]);
  for(const bad of [result.replace('return\n','return'),result.replace('ending;\n','ending;'),
    result.replace('a  b','a b'),result.replace('/a  b/','/a b/'),result+' ']){
    assert.throws(()=>verifyScript(source,bad));
  }
  for(const bad of ['a(); /* comment\nb(); */','<!-- comment;\na();','--> comment;\na();','a();\u2028b();','a();\u2029b();','a();\rb();']){
    assert.throws(()=>compactScript(bad));
  }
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

const guideNames=[
  'PREGNANCY_GUIDE','PRENATAL_TESTS','NUTRITION_GUIDE','FOOD_SAFETY',
  'DANGER_SIGNS','PARTNER_TIPS','DAILY_TIPS','WAITING_QUESTIONS',
  'BABY_QUESTIONS','FAMILY_QUESTIONS'
];
const guideReader=part(readable,'script').match(/^      function guideBook633\(\)\{[^]*?^      \}/m)[0];

test('packed guide and question tables exactly match every original literal, in order',()=>{
  const original=['app.js','modules/questions.js'].map(name=>
    readFileSync(new URL('../src/'+name,import.meta.url),'utf8').replace(/\r\n/g,'\n')
  ).join('\n');
  const declarations=guideNames.map(name=>{
    const match=original.match(new RegExp('^      var '+name+'=[^]*?^      [\\]}];','m'));
    assert.ok(match,name);
    return match[0];
  });
  // Evaluate the trusted, checked-in literal declarations independently of
  // the build parser. Run with the reader at the end to exercise hoisting.
  const expected=vm.runInNewContext(declarations.join('\n')+'\nJSON.stringify(['+guideNames.join(',')+']);');
  const calls=guideNames.map(name=>{
    const match=part(readable,'script').match(new RegExp('^      var '+name+'=guideBook633\\(\\)\\[\\d+\\];','m'));
    assert.ok(match,name);
    return match[0];
  });
  const context=vm.createContext({});
  vm.runInContext(calls.join('\n')+'\n'+guideReader,context);
  const actual=JSON.stringify(guideNames.map(name=>context[name]));
  assert.equal(actual,expected);
  assert.equal(context.guideBook633(),context.guideBook633());
  assert.ok(Buffer.byteLength(declarations.join('\n'))-Buffer.byteLength(calls.join('\n')+guideReader)>15000);
});

test('the data parser accepts plain literal tables and rejects executable syntax',()=>{
  assert.deepEqual(guideLiteral("{4:{test:'두 단어',rows:[1,2,],},}"),{'4':{test:'두 단어',rows:[1,2]}});
  assert.deepEqual(guideLiteral("[\n // local label\n '한 줄 🌱', 'a,b:c[]',]"),['한 줄 🌱','a,b:c[]']);
  for(const bad of ["[fn()]","[1+1]","[name]","{get foo(){}}","['a' + 'b']","[...items]","[String(2)]","['bad\\n']"]){
    assert.throws(()=>guideLiteral(bad));
  }
});

test('truncated, invalid and altered guide payloads fail before a table can be used',()=>{
  const packed=guideReader.match(/\}\)\("([^"]+)",/)[1];
  for(const bad of [packed.slice(5),'/'+packed.slice(1),(packed[0]==='!'?'#':'!')+packed.slice(1)]){
    const changed=guideReader.replace(packed,()=>bad);
    assert.throws(()=>vm.runInNewContext(changed+'\nguideBook633();'),/Guide/);
  }
});
