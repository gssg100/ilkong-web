import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import vm from 'node:vm';
import {buildPage,pack85} from './build-web.mjs';

const html=buildPage({compact:false});
const functions=html.slice(html.indexOf('      async function isHeifPhoto('),html.indexOf('      function renderPreviews('));
const photo=(name,type='')=>new File([readFileSync(new URL('./fixtures/'+name,import.meta.url))],name,{type});

// Run the actual embedded decoder with the WebView's no-worker path.
// The graphics stubs retain pixel samples before libheif releases the planes.
function screen(){
  const context=vm.createContext({
    Blob,Response,DecompressionStream,atob,setTimeout,clearTimeout,console,
    location:{hostname:'ilkong.local'},
    ImageData:class { constructor(data,width,height){Object.assign(this,{data,width,height});} },
    createImageBitmap(img,options){
      const {data,width,height}=img;
      return {width,height,left:data.slice(0,3),right:data.slice(-4,-1),options};
    },
    document:{
      createElement(tag){assert.equal(tag,'script');return {remove(){}};},
      head:{appendChild(script){vm.runInContext(script.textContent,context);}}
    }
  });
  context.window=context;
  vm.runInContext(functions,context);
  return context;
}

test('packed vendor bytes match exactly, including padding and every byte value',()=>{
  const c=screen();
  const gz=readFileSync(new URL('../src/vendor/libheif-1.23.7.js.gz',import.meta.url));
  const encoded=html.match(/var compressed=unpack85\('([^']+)'\)/)[1];
  assert.equal(encoded,pack85(gz));
  assert.deepEqual(Buffer.from(c.unpack85(encoded)),gz);
  assert.ok(encoded.length < gz.toString('base64').length-60000);
  for(const len of [0,1,2,3,4,257,1024]){
    const sample=Buffer.from(Array.from({length:len},(_,i)=>255-(i%256)));
    assert.deepEqual(Buffer.from(c.unpack85(pack85(sample))),sample);
  }
  for(const broken of ['','1','0!','0!!!!!/','0abc<d','0~~~~~'])assert.throws(()=>c.unpack85(broken));
});

test('HEIF picker and fallback detect extension, type and container brands without treating ordinary files as HEIF',async()=>{
  assert.match(html, /id="photoInput"[^>]*accept="image\/\*,\.heic,\.heif,image\/heic,image\/heif"[^>]*multiple/);
  const c=screen();
  for(const file of [new File([],'IMG.HEIC'),new File([],'unknown',{type:'image/heif'}),new File([photo('primary.heif')],'untitled')]){
    assert.equal(await c.isHeifPhoto(file),true);
  }
  assert.equal(await c.isHeifPhoto(new File(['not a photo'],'bad.jpg')),false);
  await assert.rejects(c.loadHeifPhoto({name:'big.heif',size:49*1024*1024}),/48MB/);
});

test('a batch unpacks the bundled decoder once and releases it after inactivity',async()=>{
  const c=screen();
  let expires,attempts=0;
  const decode=c.unpack85;
  c.unpack85=s=>{attempts++;return decode(s);};
  c.setTimeout=(f,ms)=>{assert.equal(ms,30000);expires=f;return 1;};
  c.clearTimeout=()=>{};
  const first=c.heifSource();
  assert.equal(first,c.heifSource());
  await first;
  assert.equal(attempts,1);
  const one=await c.loadHeifPhoto(photo('rotated.heic'));
  const two=await c.loadHeifPhoto(photo('primary.heif'));
  assert.deepEqual([one.width,one.height],[64,96]);
  assert.ok(two.width&&two.height);assert.notEqual(one,two);
  assert.equal(attempts,1);
  expires();assert.equal(c.heifSourceJob,null);
  await c.heifSource();assert.equal(attempts,2);
});

test('a failed decoder unpack can be retried immediately',async()=>{
  const c=screen();let calls=0;
  const decode=c.unpack85;
  c.unpack85=s=>{if(!calls++)throw new Error('test');return decode(s);};
  await assert.rejects(c.heifSource(),/test/);
  const img=await c.loadHeifPhoto(photo('rotated.heic'));
  assert.deepEqual([img.width,img.height],[64,96]);assert.equal(calls,2);
});

test('native-supported photos bypass the converter and release the object URL',async()=>{
  const c=screen();
  let revoked=false;
  c.URL={createObjectURL:()=> 'blob:test',revokeObjectURL:url=>{revoked=url==='blob:test';}};
  c.Image=class {set src(value){this.onload();}};
  c.loadHeifPhoto=()=>assert.fail('native image should not trigger fallback');
  assert.ok(await c.loadImageFile(photo('rotated.heic')) instanceof c.Image);
  assert.ok(revoked);
});

test('a broken file does not prevent decoding the next photo, including HEIC container rotation',async()=>{
  const c=screen();
  c.URL={createObjectURL:()=> 'blob:test',revokeObjectURL(){}};
  c.Image=class {set src(value){this.onerror();}};
  await assert.rejects(c.loadImageFile(new File(['broken'],'bad.heic')),/HEIF/);
  const img=await c.loadImageFile(photo('rotated.heic'));
  assert.deepEqual([img.width,img.height],[64,96]);
  assert.ok(img.left[0]>200 && img.right[2]>200);
  assert.equal(c.ilkongHeifFactory,undefined);
});

test('multi-image HEIF selects the green primary picture instead of the first red and blue picture',async()=>{
  const c=screen();
  const img=await c.loadHeifPhoto(photo('primary.heif'));
  assert.deepEqual([img.width,img.height],[80,120]);
  assert.ok(img.left[1]>100 && img.left[0]<20 && img.left[2]<20);
});
