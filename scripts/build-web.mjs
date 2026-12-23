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

// compact:false는 검사에서 기능 단위로 코드를 꺼낼 때 쓴다. 두 결과가 같은 코드인지는 verify-build.mjs가 확인한다.
export function buildPage({ compact = true } = {}) {
  const heif = readFileSync(resolve(root, 'src/vendor/libheif-1.23.7.js.gz')).toString('base64');
  let app = read('src/app.js').replace(/^      \/\/ @include (modules\/[a-z]+\.js)\n/gm, (_, file) => read('src/' + file));
  if (app.includes('// @include ')) throw new Error('Unresolved source module');
  let styles = read('src/styles.css'), page = read('src/index.template.html');
  if (compact) {
    if (/<(pre|textarea)\b[^>]*>[^<]*\n/.test(page)) throw new Error('Preformatted HTML is not supported by the compact build.');
    app = compactScript(app); styles = compactLines(styles); page = compactLines(page);
  }
  return page
    .replace(/<style>[\s\S]*?<\/style>/, () => '<style>' + styles + '</style>')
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
