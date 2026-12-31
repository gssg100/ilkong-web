import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=name=>readFileSync(new URL('../'+name,import.meta.url),'utf8');
test('public pages discourage indexing and restrict active content',()=>{
  for(const name of ['src/index.template.html','index.html','updates-6.9.1.html']){
    const head=read(name).split('</head>')[0];
    assert.match(head,/<meta name="robots" content="noindex,nofollow">/);
    assert.match(head,/http-equiv="Content-Security-Policy"/);
    if(name.startsWith('updates-'))assert.match(head,/default-src 'none'/);
    else{
      assert.match(head,/object-src 'none'/);
      const connect=head.match(/connect-src ([^"]+)/)[1];
      assert.match(connect,/^'self' /);
      assert.ok(!connect.includes('*'));
      const server=read('src/modules/api.js').match(/https:\/\/[a-z0-9-]+\.supabase\.co/)[0];
      assert.ok(connect.split(' ').includes(server));
    }
  }
  assert.match(read('refresh.html'),/content="noindex/);
});
test('recent updates and full historical notes stay accessible without duplicate versions',()=>{
  const src=read('src/app.js'),old=read('updates-6.9.1.html');
  const versions=Array.from(src.matchAll(/\{version:'([\d.]+)',date:/g),m=>m[1]);
  const archived=Array.from(old.matchAll(/<h2>v([\d.]+)<time/g),m=>m[1]);
  assert.equal(versions.length+archived.length,new Set([...versions,...archived]).size);
  assert.equal(versions.at(-1),archived[0].replace(/\d+\.0$/,n=>(parseInt(n)+1)+'.0'));
  assert.ok(archived.includes('6.22.0')&&archived.includes('6.36.0'));
  assert.match(src,/이전 업데이트 내역 보기/);
});
test('private environment files and signing materials stay excluded',()=>{
  const patterns=read('.gitignore').split(/\r?\n/);
  for(const name of ['.env','.env.*','*.jks','*.keystore','*.p12','*.pem','*.dump'])assert.ok(patterns.includes(name));
});
