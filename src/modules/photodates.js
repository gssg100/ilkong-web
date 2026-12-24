      // Only traverse the image and EXIF directories. Never traverse GPS, maker notes or thumbnails.
      function originalPhotoDay(bytes,limit){
        try{
          var v=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
          function chars(i,n){if(i<0||i+n>bytes.length)return '';return String.fromCharCode.apply(null,bytes.subarray(i,i+n));}
          function tiff(base,end){
            var order=chars(base,2),little=order==='II';
            if(!little&&order!=='MM')return '';
            function number(pos,long){
              if(pos<base||pos+(long?4:2)>end)throw Error();
              return long?v.getUint32(pos,little):v.getUint16(pos,little);
            }
            if(number(base+2)!==42)return '';
            function directory(at,sub){
              var count=number(at);
              if(count>1024||at+2+12*count>end)return '';
              for(var i=0;i<count;i++){
                var p=at+2+i*12,tag=number(p);
                if(!sub&&tag===0x8769&&number(p+2)===4&&number(p+4,true)===1){
                  var nested=directory(base+number(p+8,true),true);
                  if(nested)return nested;
                }
                if(tag!==0x9003||number(p+2)!==2)continue;
                var size=number(p+4,true),offset=base+number(p+8,true);
                if(size<19||size>32||offset+size>end)continue;
                var date=chars(offset,19);
                if(!/^\d{4}:\d{2}:\d{2} ([01]\d|2[0-3]):[0-5]\d:[0-5]\d$/.test(date))continue;
                var day=date.slice(0,10).replace(/:/g,'-');
                if(isPhotoDay(day,limit))return day;
              }
              return '';
            }
            return directory(base+number(base+4,true),false);
          }
          function exif(at,end){
            if(chars(at,6)==='Exif\0\0')at+=6;
            return tiff(at,end);
          }
          if(v.getUint16(0)===0xffd8){
            for(var p=2;p+4<=bytes.length;){
              if(bytes[p++]!==255)break;
              while(bytes[p]===255)p++;
              var code=bytes[p++];
              if(code===218||code===217)break;
              var length=v.getUint16(p);
              if(length<2||p+length>bytes.length)break;
              if(code===225&&chars(p+2,6)==='Exif\0\0')return exif(p+2,p+length);
              p+=length;
            }
          }else if(chars(1,3)==='PNG'||chars(8,4)==='WEBP'){
            var webp=chars(8,4)==='WEBP';
            for(var q=webp?12:8;q+8<=bytes.length;){
              var type=chars(q+(webp?0:4),4),n=v.getUint32(q+(webp?4:0),webp);
              if(q+8+n>bytes.length)break;
              if(type===(webp?'EXIF':'eXIf'))return exif(q+8,q+8+n);
              q+=8+n+(webp?n%2:4);
            }
          }else return exif(0,bytes.length);
        }catch(error){}
        return '';
      }
      function isPhotoDay(value,limit){
        if(!/^\d{4}-\d{2}-\d{2}$/.test(value)||value<'1900-01-01'||value>limit)return false;
        var date=new Date(value+'T00:00:00Z');
        return isFinite(date.getTime())&&date.toISOString().slice(0,10)===value;
      }
      // HEIF stores the EXIF item separately. Look up its byte range by item id.
      async function heifDay(file,limit){
        async function part(pos,n){
          if(pos<0||n<0||n>1048576||pos+n>file.size)throw Error();
          return new Uint8Array(await file.slice(pos,pos+n).arrayBuffer());
        }
        function uint(b,pos,n){
          if(n>8||pos+n>b.length)throw Error();
          var x=0;
          for(var i=0;i<n;i++)x=x*256+b[pos+i];
          if(!Number.isSafeInteger(x))throw Error();
          return x;
        }
        function textAt(b,pos){return String.fromCharCode.apply(null,b.subarray(pos,pos+4));}
        function box(b,p){
          var n=uint(b,p,4),h=8;
          if(n===1){h=16;n=uint(b,p+8,8);}
          if(n<h)throw Error();
          return {kind:textAt(b,p+4),start:p+h,end:p+n};
        }
        var meta=null,offset=0;
        for(var k=0;k<48&&offset+8<=file.size;k++){
          var top=box(await part(offset,Math.min(16,file.size-offset)),0);
          if(top.kind==='meta'){meta=await part(offset+top.start,top.end-top.start);break;}
          offset+=top.end;
        }
        if(!meta)return '';
        var ids=new Set(),loc=null,base=0;
        for(var p=4;p+8<=meta.length;){
          var node=box(meta,p);
          if(node.end>meta.length)return '';
          if(node.kind==='iloc')loc=node;
          if(node.kind==='idat')base=offset+top.start+node.start;
          if(node.kind==='iinf'){
            for(var i=node.start+(meta[node.start]===0?6:8);i+8<=node.end;){
              var entry=box(meta,i),v=meta[entry.start],width=v===2?2:4;
              if(entry.end>node.end)return '';
              if(entry.kind==='infe'&&(v===2||v===3)&&textAt(meta,entry.start+6+width)==='Exif')ids.add(uint(meta,entry.start+4,width));
              i=entry.end;
            }
          }
          p=node.end;
        }
        if(!loc||!ids.size)return '';
        var pos=loc.start,version=meta[pos];
        function take(n){if(pos+n>loc.end)throw Error();var value=uint(meta,pos,n);pos+=n;return value;}
        if(version>2)return '';
        take(4);
        var a=take(1),b=take(1),total=take(version===2?4:2);
        if(total>4096)return '';
        for(var j=0;j<total;j++){
          var id=take(version===2?4:2),method=version?take(2)&15:0,ref=take(2),start=take(b>>4),extents=take(2);
          if(extents>256)return '';
          for(var e=0;e<extents;e++){
            if(version)take(b&15);
            var off=take(a>>4),len=take(a&15);
            if(!ids.has(id)||ref||method>1||(method===1&&!base)||extents!==1||len<12)continue;
            var bytes=await part((method?base:0)+start+off,Math.min(len,262144));
            var day=originalPhotoDay(bytes.subarray(4+uint(bytes,0,4)),limit);
            if(day)return day;
          }
        }
        return '';
      }
      async function readPhotoDay(file){
        try{
          var head=new Uint8Array(await file.slice(0,12).arrayBuffer()),limit=today();
          if(String.fromCharCode.apply(null,head.subarray(4,8))==='ftyp')return await heifDay(file,limit);
          return originalPhotoDay(new Uint8Array(await file.slice(0,1048576).arrayBuffer()),limit);
        }catch(error){return '';}
      }
      function paintPhotoDay(){
        var panel=el('photoDay'),list=el('photoDayChoices');
        if(!panel||!list)return;
        list.replaceChildren();hide(panel);
        if(state.recordDateManual||state.composerMode!=='create'||state.saveAttempt||state.answerPrompt||state.saving||state.offlineQueued)return;
        var days=[],missing=0,limit=today();
        if(state.images.some(function(x){return x.status==='queued'||x.status==='processing';}))return;
        state.images.forEach(function(item){
          if(item.status!=='ready')return;
          if(!item.shotDay||!isPhotoDay(item.shotDay,limit)){missing++;return;}
          if(!days.includes(item.shotDay))days.push(item.shotDay);
        });
        if(!days.some(function(day){return day<limit;}))return;
        var key=state.images.map(function(x){return x.id;}).join('/');
        if(state.dismissedPhotoDay===key)return;
        text(el('photoDayNote'),days.length===1&&!missing?'이 사진을 찍은 날로 기록할까?':'촬영일이 서로 다르거나 없는 사진이 있어. 이 글 전체에 쓸 날짜를 골라 줘.');
        days.sort().forEach(function(day){
          list.appendChild(reactionButton('secondary',day.replace(/-/g,'. ')+'로 남기기',function(){
            if(state.saving||state.composerMode!=='create'||state.recordDateManual||state.saveAttempt)return;
            el('recordDate').value=day;
            el('recordDate').dispatchEvent(new Event('change',{bubbles:true}));
            el('advancedFields').open=true;
            hide(panel);
          }));
        });
        el('keepPhotoDay').onclick=function(){state.dismissedPhotoDay=key;hide(panel);};
        show(panel);
      }
