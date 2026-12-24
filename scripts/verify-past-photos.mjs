import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import {createHash} from 'node:crypto';

const source=file=>readFileSync(new URL('../src/'+file,import.meta.url));
const today=()=>'2026-12-24';
function ctx(){
  const c=vm.createContext({today,File,Uint8Array,DataView});
  vm.runInContext(source('modules/photodates.js')+'\n'+source('modules/pastphotos.js'),c);
  return c;
}
function be(n,size=4){const b=Buffer.alloc(size);b.writeUIntBE(n,0,size);return b;}
function box(name,...parts){
  const body=Buffer.concat(parts);return Buffer.concat([be(8+body.length),Buffer.from(name),body]);
}
function exif(day,little=true,pointer=0x8769,tag=0x9003){
  const n=(i,width=2)=>little?be(i,width).reverse():be(i,width);
  const stamp=Buffer.from(day.replaceAll('-',':')+' 23:59:59\0');
  return Buffer.concat([Buffer.from(little?'II':'MM'),n(42),n(8,4),n(1),n(pointer),n(4),n(1,4),n(26,4),n(0,4),
    n(1),n(tag),n(2),n(stamp.length,4),n(44,4),n(0,4),stamp]);
}
const jpeg=block=>{
  const data=Buffer.concat([Buffer.from('Exif\0\0'),block]);
  return new File([be(0xffd8ffe1),be(data.length+2,2),data,be(0xffd9,2)],'fixture.jpg',{type:'image/jpeg'});
};
function heif(day,internal){
  const header=box('ftyp',Buffer.from('heic'),be(0));
  const payload=Buffer.concat([be(6),Buffer.from('Exif\0\0'),exif(day)]);
  const info=box('iinf',be(0),be(1,2),box('infe',be(2<<24),be(7,2),be(0,2),Buffer.from('Exif\0')));
  const location=pos=>box('iloc',be(1<<24),be(0x4400,2),be(1,2),be(7,2),be(+internal,2),be(0,2),be(1,2),be(pos),be(payload.length));
  const meta=pos=>box('meta',be(0),info,location(pos),internal?box('idat',payload):Buffer.alloc(0));
  return new File([header,meta(internal?0:header.length+meta(0).length+8),internal?Buffer.alloc(0):box('mdat',payload)],'fixture.heic');
}
test('camera-local day is stable across EXIF byte orders and a leap day',async()=>{
  const c=ctx();
  for(const little of [true,false])assert.equal(await c.readPhotoDay(jpeg(exif('2024-02-29',little))),'2024-02-29');
});
test('no GPS directory, EXIF edit time, filename, file date or future date is used as a capture day',async()=>{
  const c=ctx();
  for(const block of [exif('2022-06-22',true,0x8825),exif('2020-01-01',true,0x8769,0x0132),
    exif('2025-02-29'),exif('2027-01-01'),exif('2024-02-29').subarray(0,48)])
    assert.equal(await c.readPhotoDay(jpeg(block)),'');
  assert.equal(await c.readPhotoDay(new File(['2020:03:01 12:00:00'],'2020-03-01.png',{lastModified:42})),'');
});
test('HEIF metadata is resolved from either mdat or idat, with missing metadata allowed',async()=>{
  const c=ctx();
  for(const internal of [false,true])assert.equal(await c.readPhotoDay(heif('2026-07-02',internal)),'2026-07-02');
  const fixture=readFileSync(new URL('./fixtures/rotated.heic',import.meta.url));
  assert.equal(await c.readPhotoDay(new File([fixture],'no-date.heic')),'');
});
test('PNG and WebP EXIF blocks use the same date rules',async()=>{
  const c=ctx(),t=exif('2023-02-18');
  const png=new File([Buffer.from([137,80,78,71,13,10,26,10]),be(t.length),Buffer.from('eXIf'),t,be(0)],'file.png');
  const webp=new File([Buffer.from('RIFF'),be(t.length+12).reverse(),Buffer.from('WEBPEXIF'),be(t.length).reverse(),t],'file.webp');
  for(const f of [png,webp])assert.equal(await c.readPhotoDay(f),'2023-02-18');
});
test('invalid metadata lengths, offsets and incomplete reads safely fall back to manual dates',async()=>{
  const c=ctx(),file=heif('2022-11-29',false);
  for(let n=0;n<file.size;n+=7)assert.equal(await c.readPhotoDay(file.slice(0,n)),'');
  const t=exif('2023-01-05');t.fill(255,4,8);
  assert.equal(await c.readPhotoDay(jpeg(t)),'');
  assert.equal(await c.readPhotoDay({slice(){throw Error('read failed');}}),'');
});
test('a manual date and an edit are never replaced or prompted, and a dismissed choice stays closed',()=>{
  const c=ctx(),nodes={},el=id=>nodes[id]??={replaceChildren(){},appendChild(){}};
  Object.assign(c,{el,hide:n=>n.hidden=true,show:n=>n.hidden=false,reactionButton(){},text(){},
    state:{images:[{id:'a',status:'ready',shotDay:'2026-12-10'}],composerMode:'create',recordDateManual:true}});
  c.paintPhotoDay();assert.ok(el('photoDay').hidden);
  c.state.recordDateManual=false;c.state.composerMode='edit';c.paintPhotoDay();assert.ok(el('photoDay').hidden);
  c.state.composerMode='create';c.paintPhotoDay();assert.equal(el('photoDay').hidden,false);
  el('keepPhotoDay').onclick();c.paintPhotoDay();assert.ok(el('photoDay').hidden);
  c.state.dismissedPhotoDay='';c.state.images[0].shotDay=today();c.paintPhotoDay();assert.ok(el('photoDay').hidden);
});
test('past photos are grouped by reviewed day in date order, preserving order within each record',()=>{
  const c=ctx(),r=(day,id)=>({day,image:{id}});
  const groups=c.pastGroups([r('2026-02-01',3),r('',0),r('2025-02-01',1),r('2027-01-01',4),r('2025-02-01',2)]);
  assert.deepEqual(structuredClone(groups.map(g=>g.images.map(x=>x.id))),[[1,2],[3]]);
});
function storage(){
  const c=ctx(),photos=new Map(),jobs=[],job={owner:'a',rows:[1,2].map(id=>({day:'2026-12-0'+id,image:{dataUrl:'x'+id,id}}))};
  let id=0;
  Object.assign(c,{state:{session:{token:'a'},pastPhotos:job},renderPastRows(){},outboxKey:()=>'mock',
    uuid:()=>String(++id),photoQueueKey:(key,i)=>key+i,idbSet:async(k,v)=>photos.set(k,v),idbRemove:async k=>photos.delete(k),
    readOutbox:()=>[],sharedWaiting:()=>[],saveOutbox:(k,items)=>jobs.push(...items),el(){},text(){},toast(){},
    scheduleCareFlush(){},resetPastPhotos(){c.state.pastPhotos=null;},renderOutbox(){}});
  return {c,photos,jobs,job};
}
test('duplicate save taps produce one group per date, without including photos in the manifest',async()=>{
  const {c,photos,jobs}=storage();
  await Promise.all([c.savePastPhotos(),c.savePastPhotos()]);
  assert.equal(jobs.length,2);assert.equal(photos.size,2);assert.ok(jobs.every(row=>row.pastPhotos&&row.id===row.payload.requestId));
  assert.ok(!JSON.stringify(jobs).includes('dataUrl'));
});
test('failed image storage or queue persistence leaves selections intact and starts no upload',async()=>{
  for(const scenario of ['idb','quota','switch']){
    const {c,photos,jobs,job}=storage();
    if(scenario==='quota')c.saveOutbox=()=>false;
    else c.idbSet=async(k,v)=>{if(scenario==='switch')c.state.session.token='b';else if(photos.size)throw Error('quota');photos.set(k,v);};
    await c.savePastPhotos();assert.equal(jobs.length,0);assert.equal(photos.size,0);assert.equal(job.rows.length,2);
  }
});
test('recompressed offline decoder is byte identical to the pinned upstream JavaScript',()=>{
  const raw=gunzipSync(source('vendor/libheif-1.23.7.js.gz'));
  assert.equal(createHash('sha256').update(raw).digest('hex'),'7fbdcc89c4cc527cb55e8befc9c5178fc5bef6500536dd9df7fcefa1b669663c');
});
