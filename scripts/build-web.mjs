// Keep one self-contained HTML delivery for GitHub Pages, PWA and Android OTA.
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const read = file => readFileSync(resolve(root, file), 'utf8').replace(/\r\n/g, '\n');
const heif = readFileSync(resolve(root, 'src/vendor/libheif-1.23.7.js.gz')).toString('base64');
const app = read('src/app.js').replace(/^      \/\/ @include (modules\/[a-z]+\.js)\r?\n/gm, (_, file) => read('src/' + file))
  .replace('__LIBHEIF_GZIP__', heif);
if (app.includes('// @include ')) throw new Error('Unresolved source module');
const output = read('src/index.template.html')
  .replace(/<style>[\s\S]*?<\/style>/, () => '<style>' + read('src/styles.css') + '</style>')
  .replace(/<script>[\s\S]*?<\/script>/, () => '<script>' + app.trimEnd() + '\n</script>');
if (Buffer.byteLength(output) > 2_000_000) throw new Error('HTML exceeds the Android OTA limit');
if (process.argv.includes('--check')) {
  if (read('index.html') !== output) throw new Error('index.html is stale. Run npm run build.');
  console.log('Generated HTML matches feature sources.');
} else {
  writeFileSync(resolve(root, 'index.html'), output);
  console.log('Built self-contained index.html.');
}
