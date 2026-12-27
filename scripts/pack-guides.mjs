// Only these ten checked-in tables are data. Never pack executable code,
// family content, settings, credentials or the latest release metadata.
const names=[
  'PREGNANCY_GUIDE','PRENATAL_TESTS','NUTRITION_GUIDE','FOOD_SAFETY',
  'DANGER_SIGNS','PARTNER_TIPS','DAILY_TIPS','WAITING_QUESTIONS',
  'BABY_QUESTIONS','FAMILY_QUESTIONS'
];

// Accept a small literal grammar. Convert unquoted keys, plain single-quoted
// strings and trailing commas to JSON, without executing the source.
export function guideLiteral(source){
  const text=source.replace(/^[ \t]*\/\/[^\n]*/gm,'');
  const tokens=/\s+|'[^'\\\r\n]*'|(?:[a-zA-Z_]\w*|\d+)(?=\s*:)|\d+|[{},:\[\]]/y;
  let json='';
  for(let i=0;i<text.length;){
    tokens.lastIndex=i;
    const item=tokens.exec(text);
    if(!item)throw Error('Unsupported guide literal');
    const s=item[0];
    i=tokens.lastIndex;
    if(/^\s/.test(s)||s===','&&/^\s*[\]}]/.test(text.slice(i)))continue;
    if(s[0]==="'")json+=JSON.stringify(s.slice(1,-1));
    else if(/^\w/.test(s)&&/^\s*:/.test(text.slice(i)))json+=JSON.stringify(s);
    else json+=s;
  }
  return JSON.parse(json);
}

// Canonical Huffman code over Unicode code points. Alphabet entries are
// grouped by code length. Within each length the characters have consecutive
// codes, so the browser needs only the groups and a short prefix counter.
function guideCode(text){
  const counts=new Map();
  for(const c of text)counts.set(c,(counts.get(c)||0)+1);
  const nodes=Array.from(counts,([char,weight])=>({char,weight}));
  while(nodes.length>1){
    nodes.sort((a,b)=>b.weight-a.weight);
    const a=nodes.pop(),b=nodes.pop();
    nodes.push({weight:a.weight+b.weight,a,b});
  }
  const groups=[];
  function visit(node,depth){
    if(node.char!==undefined){
      while(groups.length<=depth)groups.push('');
      groups[depth]+=node.char;
    }else{
      visit(node.a,depth+1);visit(node.b,depth+1);
    }
  }
  visit(nodes[0],0);
  const codes=new Map();
  let code=0;
  for(let width=1;width<groups.length;width++){
    code*=2;
    for(const c of groups[width])codes.set(c,(code++).toString(2).padStart(width,'0'));
  }
  const bits=Array.from(text,c=>codes.get(c)).join('');
  const bytes=Buffer.alloc(Math.ceil(bits.length/8));
  for(let i=0;i<bits.length;i++)if(bits[i]==='1')bytes[i>>3]|=128>>(i&7);
  return {groups,bytes,length:bits.length};
}

// The app only calls JSON.parse after a complete decode. This function has
// no browser, network or storage dependencies and also runs during the build.
function restoreGuideData(s,alphabet,groups,length,check){
  if(s.length!==5*Math.ceil(length/32))throw Error('Guide length');
  var table=groups.map(function(row){return Array.from(row);});
  var level=0,code=0,text='',hash=0;
  for(var i=0;i<s.length;){
    var n=0;
    for(var j=0;j<5;j++){
      var digit=alphabet.indexOf(s[i++]);
      if(digit<0)throw Error('Guide digit');
      n=n*85+digit;
    }
    if(n>4294967295)throw Error('Guide word');
    for(j=31;j>=0&&length>0;j--,length--){
      var row=table[++level];
      if(!row)throw Error('Guide prefix');
      code=code*2+((n>>>j)&1);
      if(code<row.length){
        text+=row[code];level=0;code=0;
      }else code-=row.length;
    }
  }
  for(i=0;i<text.length;i++)hash=(hash*31+text.charCodeAt(i))|0;
  if(length||level||check!==hash)throw Error('Guide data');
  return JSON.parse(text);
}

function scriptValue(value){
  return JSON.stringify(value).replace(/[<>/\x60\u2028\u2029]/g,c=>'\\u'+c.charCodeAt(0).toString(16).padStart(4,'0'));
}

export function packGuides(app,pack85,alphabet){
  const data=[];
  for(const name of names){
    const literal=new RegExp('^      var '+name+'=([\\[{][^;]*?^      [\\]}]);','gm');
    const matches=Array.from(app.matchAll(literal));
    if(matches.length!==1)throw Error('Expected one guide table: '+name);
    const index=data.push(guideLiteral(matches[0][1]))-1;
    app=app.replace(literal,'      var '+name+'=guideBook633()['+index+'];');
  }
  const text=JSON.stringify(data);
  const {bytes,groups,length}=guideCode(text);
  let hash=0;
  for(let i=0;i<text.length;i++)hash=(hash*31+text.charCodeAt(i))|0;
  const args=[pack85(bytes).slice(1),String.fromCharCode(...alphabet),groups,length,hash];
  if(JSON.stringify(restoreGuideData(...args))!==text)throw Error('Guide round trip failed');
  // Function hoisting lets earlier tables share one decode. Keeping this
  // declaration beside the weekly tables also makes that module standalone.
  const restore=restoreGuideData.toString().replace(/\r?\n/g,'\n        ');
  const helper='      function guideBook633(){\n'+
    '        if(!guideBook633.data)guideBook633.data=('+restore+')('+args.map(scriptValue).join(',')+');\n'+
    '        return guideBook633.data;\n      }\n';
  const marker='      var WAITING_QUESTIONS=guideBook633()';
  if(!app.includes(marker))throw Error('Missing guide reader boundary');
  return app.replace(marker,()=>helper+marker);
}
