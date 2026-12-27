// Keep one self-contained HTML delivery for GitHub Pages, PWA and Android OTA.
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const read = file => readFileSync(resolve(root, file), 'utf8').replace(/\r\n/g, '\n');

// 줄 앞의 공백과 한 줄 전체가 주석인 줄만 뺀다. 줄바꿈과 나머지 글자는 그대로 두므로 동작이 바뀌지 않는다.
// 여러 줄 문자열이 있으면 공백도 내용이라 빼면 안 된다. 그런 문법이 들어오면 빌드를 멈춘다.
export function compactScript(source) {
  if (source.includes('`')) throw new Error('Template literals are not supported by the compact build.');
  if (/\\\n/.test(source)) throw new Error('Line continuations are not supported by the compact build.');
  if (/^\s*\/\*/m.test(source)) throw new Error('Block comments are not supported by the compact build.');
  return source.split('\n').map(line => line.trimStart()).filter(line => line && !line.startsWith('//')).join('\n');
}
const compactLines = source => source.split('\n').map(line => line.trimStart()).filter(Boolean).join('\n');

// Static markup only. Keep quoted content, metadata, ids and self-closing tags intact.
export function compactAttributes(html) {
  return html.replace(/<!--[\s\S]*?-->|<[a-zA-Z](?:[^"'<>]|"[^"]*"|'[^']*')*>/g, tag => {
    if (/^<(?:!|meta\b|link\b|details\b|input\b|textarea\b|select\b)|\/>$/.test(tag)) return tag;
    return tag.replace(/(\s[\w:-]+=)("[^"]*"|'[^']*')/g, (match, name, value) =>
      name.trim() !== 'id=' && /^"[a-zA-Z0-9_-]+"$/.test(value) ? name + value.slice(1,-1) : match
    );
  });
}

// Store only repeated substrings of static CSS. Leave login and hidden states available without JS.
// Each reference is an absolute offset into already restored CSS, never code or a user value.
export function packStyles(css) {
  const split=css.indexOf('\n.topbar{position:sticky');
  if(split<=0)throw new Error('Missing login style boundary');
  const prefix=css.slice(0,split), body=css.slice(split), seen=new Map();
  const digits='ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
  if(body.length>=262144)throw new Error('Style dictionary is full');
  // Follow earlier occurrences of the same six characters. Prefer the nearest
  // longest match and bound work even on highly repetitive input.
  const previous=new Int32Array(body.length);
  let encoded='';
  for(let i=0;i<body.length;){
    let at=0,n=0,depth=128;
    const limit=Math.min(69,body.length-i);
    for(let j=seen.get(body.slice(i,i+6));j>=0&&depth--&&n<limit;j=previous[j]){
      const available=Math.min(limit,i-j);
      if(available<=n||available<6)continue;
      let length=6;
      while(length<available&&body[j+length]===body[i+length])length++;
      if(length>n){at=j;n=length;}
    }
    if(n>=6){
      encoded+='~'+digits[at>>12]+digits[at>>6&63]+digits[at&63]+digits[n-6];
    }else{
      encoded+=body[i]==='~'?'~~':body[i]; n=1;
    }
    for(let k=i;k<i+n;k++){
      const key=body.slice(k,k+6);
      previous[k]=seen.get(key)??-1;
      seen.set(key,k);
    }
    i+=n;
  }
  const data=JSON.stringify(encoded).replace(/</g,'\\u003c').replace(/\u2028/g,'\\u2028').replace(/\u2029/g,'\\u2029');
  const restore='(function(s,d,style){var t="",i=0;function take(){var v=d.indexOf(s.charAt(i++));if(v<0||i>s.length)throw Error("CSS");return v;}while(i<s.length){var c=s[i++];if(c!=="~")t+=c;else if(s[i]==="~"){t+=c;i++;}else{var a=take()*4096+take()*64+take(),n=take()+6;if(a+n>t.length)throw Error("CSS");t+=t.slice(a,a+n);}}if(t.length!=='+body.length+')throw Error("CSS");style.textContent+=t;})('+data+',"'+digits+'",document.currentScript.previousElementSibling);';
  return '<style>'+prefix+'</style><script data-css>'+restore+'</script>';
}

// Four bytes per five digits. Omit quotes, backslash and HTML/script delimiters.
export function pack85(bytes) {
  const alphabet = Array.from({length:94},(_,i)=>i+33)
    .filter(n=>![34,36,38,39,47,60,62,92,96].includes(n));
  const packed = Buffer.alloc(Math.ceil(bytes.length / 4) * 5 + 1);
  packed[0] = 48 + (4 - bytes.length % 4) % 4;
  for(let i=0,k=1;i<bytes.length;i+=4,k+=5){
    let n=bytes[i]*16777216+(bytes[i+1]||0)*65536+(bytes[i+2]||0)*256+(bytes[i+3]||0);
    for(let j=4;j>=0;j--){packed[k+j]=alphabet[n%85];n=Math.floor(n/85);}
  }
  return packed.toString('ascii');
}

// compact:false는 검사에서 기능 단위로 코드를 꺼낼 때 쓴다. 두 결과가 같은 코드인지는 verify-build.mjs가 확인한다.
export function buildPage({ compact = true } = {}) {
  const heif = pack85(readFileSync(resolve(root, 'src/vendor/libheif-1.23.7.js.gz')));
  let app = read('src/app.js').replace(/^      \/\/ @include (modules\/[a-z]+\.js)\n/gm, (_, file) => read('src/' + file));
  if (app.includes('// @include ')) throw new Error('Unresolved source module');
  let styles = read('src/styles.css'), page = read('src/index.template.html');
  if (compact) {
    if (/<(pre|textarea)\b[^>]*>[^<]*\n/.test(page)) throw new Error('Preformatted HTML is not supported by the compact build.');
    app = compactScript(app); styles = compactLines(styles); page = compactAttributes(compactLines(page));
  }
  return page
    .replace(/<style>[\s\S]*?<\/style>/, () => compact ? packStyles(styles) : '<style>' + styles + '</style>')
    .replace(/<script>[\s\S]*?<\/script>/, () => '<script>' + (compact ? '\n' : '') + app.trimEnd().replace('__LIBHEIF_GZIP__', heif) + '\n</script>');
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const output = buildPage();
  if (Buffer.byteLength(output) > 2_000_000) throw new Error('HTML exceeds the Android OTA limit');
  if (process.argv.includes('--check')) {
    if (read('index.html') !== output) throw new Error('index.html is stale. Run npm run build.');
    console.log('Generated HTML matches feature sources.');
  } else {
    writeFileSync(resolve(root, 'index.html'), output);
    console.log('Built self-contained index.html. ' + Buffer.byteLength(output) + ' bytes');
  }
}
