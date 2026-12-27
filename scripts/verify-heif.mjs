import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { gunzipSync } from 'node:zlib';
import vm from 'node:vm';
import {buildPage,pack85,pack90} from './build-web.mjs';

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
  const extract=page=>page.match(/var compressed=unpack90\('([^']+)'\)/)[1];
  const encoded=extract(html);
  assert.equal(encoded,pack90(gz));
  assert.equal(extract(buildPage()),encoded);
  assert.ok(encoded.includes('$$')&&encoded.includes('$&'),'replacement patterns must remain literal');
  assert.doesNotMatch(encoded,/[\x00-\x1f\x27\x2f\x3c\x5c\x60\x7f-\uffff]|-->/);
  const restored=Buffer.from(c.unpack90(encoded));
  assert.deepEqual(restored,gz);
  const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
  assert.equal(sha(restored),'b9045dd7e1cba30de48b39db58b3f2493e204bd06dd99029ace1eb0dbbe66c6b');
  assert.equal(sha(gunzipSync(restored)),'7fbdcc89c4cc527cb55e8befc9c5178fc5bef6500536dd9df7fcefa1b669663c');
  assert.ok(encoded.length < gz.toString('base64').length-60000);
  assert.ok(encoded.length < pack85(gz).length-12000);
  for(const len of [0,1,2,3,4,257,1024]){
    const sample=Buffer.from(Array.from({length:len},(_,i)=>255-(i%256)));
    assert.deepEqual(Buffer.from(c.unpack90(pack90(sample))),sample);
  }
});

test('every first 13-bit pattern, including both edges of the short code range, round-trips',()=>{
  const c=screen(),alphabet=Array.from({length:95},(_,i)=>String.fromCharCode(32+i))
    .filter(ch=>!"'/<\x5c\x60".includes(ch)).join('');
  assert.equal(alphabet.length,90);
  const codes=new Set();
  for(let value=0;value<8192;value++){
    const sample=Buffer.from([value&255,value>>>8]),packed=pack90(sample);
    const first=alphabet.indexOf(packed[1])*90+alphabet.indexOf(packed[2]);
    const short=(value&4095)<92;
    assert.equal(first,short?value&4095:value<4096?value:value-92);
    assert.equal(packed[0],short?'8':'9');
    assert.deepEqual(Buffer.from(c.unpack90(packed)),sample);
    codes.add(first);
  }
  assert.equal(codes.size,8100);
});

test('seeded byte sequences exercise every final padding length',()=>{
  const c=screen(),pads=new Set();
  let seed=632;
  for(let size=0;size<=512;size++){
    const sample=Buffer.alloc(size);
    for(let i=0;i<size;i++){
      seed=(Math.imul(seed,1664525)+1013904223)>>>0;
      sample[i]=seed>>>24;
    }
    const encoded=pack90(sample);
    pads.add(encoded[0]);
    assert.deepEqual(Buffer.from(c.unpack90(encoded)),sample);
  }
  assert.deepEqual(pads,new Set('0123456789AB'));
});

test('truncated blocks, invalid digits, misaligned bytes and nonzero padding fail closed',()=>{
  const c=screen();
  for(const broken of ['','1','0!','0!!!!!/','0abc<d','0~~~~~','C  ','4 /','4< ','4 \t','4é ','4 가','0  ','5  ']){
    assert.throws(()=>c.unpack90(broken));
  }
  const full=pack90(Buffer.from([255]));
  assert.equal(full[0],'5');
  assert.throws(()=>c.unpack90('5~~'),/padding/);
  assert.throws(()=>c.unpack90('4'+full.slice(1)),/byte/);
  assert.throws(()=>c.unpack90(full.slice(0,-1)),/length/);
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
  const decode=c.unpack90;
  c.unpack90=s=>{attempts++;return decode(s);};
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
  const decode=c.unpack90;
  c.unpack90=s=>{if(!calls++)throw new Error('test');return decode(s);};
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
