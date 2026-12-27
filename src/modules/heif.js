      // Native image loading runs first. Some pickers return no MIME type or extension.
      async function isHeifPhoto(file){
        if(/\.hei[cf]$/i.test(file.name||'')||/^image\/hei[cf](-sequence)?$/i.test(file.type||'')) return true;
        var bytes=new Uint8Array(await file.slice(0,128).arrayBuffer());
        if(bytes.length<12||String.fromCharCode(...bytes.slice(4,8))!=='ftyp') return false;
        var end=Math.min(bytes.length,new DataView(bytes.buffer).getUint32(0));
        for(var pos=8;pos+4<=end;pos+=4){
          if(pos!==12&&/^(hei[csxm]|hev[csxm]|mif1|msf1)$/.test(String.fromCharCode(...bytes.slice(pos,pos+4)))) return true;
        }
        return false;
      }

      // Self-contained for use both inside a worker and under the APK's no-worker CSP.
      async function decodeHeifBitmap(lib,file){
        var context=lib.heif_context_alloc(),handle,decoded;
        try {
          var result=lib.heif_context_read_from_memory(context,new Uint8Array(await file.arrayBuffer()));
          if(result.code!==lib.heif_error_Ok) throw new Error('Invalid file');
          handle=lib.heif_js_context_get_primary_image_handle(context);
          if(!handle||handle.code) throw new Error('No primary image');
          var width=lib.heif_image_handle_get_width(handle),height=lib.heif_image_handle_get_height(handle);
          if(width<1||height<1||width*height>52000000) throw new Error('size');
          decoded=await lib.heif_js_decode_image2(handle,lib.heif_colorspace_RGB,lib.heif_chroma_interleaved_RGBA);
          var plane=decoded.channels.find(function(channel){return channel.id===lib.heif_channel_interleaved;});
          if(!plane||plane.width!==width||plane.height!==height) throw new Error('Invalid pixels');
          var row=width*4,rgba;
          if(plane.stride===row){
            rgba=new Uint8ClampedArray(plane.data.buffer,plane.data.byteOffset,row*height);
          } else {
            rgba=new Uint8ClampedArray(row*height);
            for(var y=0;y<height;y++) rgba.set(plane.data.subarray(y*plane.stride,y*plane.stride+row),y*row);
          }
          var scale=Math.min(1,1600/Math.max(width,height));
          return await createImageBitmap(new ImageData(rgba,width,height),{
            resizeWidth:Math.max(1,Math.round(width*scale)),resizeHeight:Math.max(1,Math.round(height*scale)),resizeQuality:'high'
          });
        } finally {
          if(decoded&&decoded.image) lib.heif_image_release(decoded.image);
          if(handle&&!handle.code) lib.heif_image_handle_release(handle);
          lib.heif_context_free(context);
        }
      }

      async function heifWorkerMessage(event){
        try {
          var bitmap=await decodeHeifBitmap(libheif(),event.data);
          self.postMessage(bitmap,[bitmap]);
        } catch(error){ self.postMessage(error.message==='size'?'size':'decode'); }
      }

      async function runHeifWorker(source,file){
        var url=URL.createObjectURL(new Blob([source,'\n',decodeHeifBitmap.toString(),'\nself.onmessage=',heifWorkerMessage.toString()],{type:'text/javascript'}));
        var worker,timer;
        try {
          worker=new Worker(url);
          return await new Promise(function(resolve,reject){
            timer=setTimeout(function(){ reject(new Error('timeout')); },60000);
            worker.onerror=function(){reject(new Error('worker'));};
            worker.onmessage=function(event){
              if(typeof event.data==='string') reject(new Error(event.data));
              else resolve(event.data);
            };
            worker.postMessage(file);
          });
        } finally {
          clearTimeout(timer);
          if(worker) worker.terminate();
          URL.revokeObjectURL(url);
        }
      }

      // 여러 장을 연달아 고를 때 앱에 들어 있는 변환기 코드만 잠시 재사용한다.
      // 사진과 디코더 작업 공간은 각 파일의 Worker가 끝나면 함께 해제한다.
      var heifSourceJob=null,heifSourceTimer=null;
      // Restore 12 or 13 low bits per pair. Only the bundled decoder uses this alphabet.
      function unpack90(s){
        var size=s.length-1,pad='0123456789AB'.indexOf(s[0]);
        if(size%2||pad<0||!size&&pad)throw Error('Invalid bundle length');
        var digits=new Int16Array(128).fill(-1),d=0,out=new Uint8Array(Math.ceil(size*13/16));
        for(var n=32;n<=126;n++)if([39,47,60,92,96].indexOf(n)<0)digits[n]=d++;
        var bits=0,held=0,k=0;
        for(var i=1;i<s.length;i+=2){
          var hi=digits[s.charCodeAt(i)],lo=digits[s.charCodeAt(i+1)];
          if(!(hi>=0&&lo>=0))throw Error('Invalid bundle digit');
          var code=hi*90+lo,width=code<92?12:13,value=code>=4096?code+92:code;
          if(i+2===s.length){
            width-=pad;
            if(value>>>width)throw Error('Invalid bundle padding');
          }
          bits|=value<<held;
          held+=width;
          while(held>=8){out[k++]=bits&255;bits>>>=8;held-=8;}
        }
        if(held)throw Error('Incomplete bundle byte');
        return out.subarray(0,k);
      }
      async function unpackHeifSource(){
        var compressed=unpack90('__LIBHEIF_GZIP__');
        var stream=new Blob([compressed]).stream().pipeThrough(new DecompressionStream('gzip'));
        return new Response(stream).text();
      }
      function heifSource(){
        if(!heifSourceJob){
          var job=unpackHeifSource();
          heifSourceJob=job;
          job.catch(function(){if(heifSourceJob===job)heifSourceJob=null;});
        }
        clearTimeout(heifSourceTimer);
        heifSourceTimer=setTimeout(function(){heifSourceJob=null;heifSourceTimer=null;},30000);
        if(heifSourceTimer&&heifSourceTimer.unref)heifSourceTimer.unref();
        return heifSourceJob;
      }

      async function loadHeifPhoto(file){
        if(!await isHeifPhoto(file)) throw new Error('이 사진을 읽지 못했어. 다른 사진을 골라 줘.');
        if(file.size>48*1024*1024) throw new Error('48MB 이하의 사진을 골라 줘.');
        if(typeof DecompressionStream==='undefined') throw new Error('브라우저를 업데이트하거나 JPG로 골라 줘.');
        try {
          // Only the bundled libheif-js code is executable. File data stays separate.
          var source=await heifSource();
          if(location.hostname!=='ilkong.local'&&typeof Worker!=='undefined') return await runHeifWorker(source,file);
          var script=document.createElement('script');
          try {
            script.textContent='(function(){'+source+'\nwindow.ilkongHeifFactory=libheif;})();';
            document.head.appendChild(script);
            var lib=window.ilkongHeifFactory();
          } finally {
            script.remove();
            delete window.ilkongHeifFactory;
          }
          return await decodeHeifBitmap(lib,file);
        } catch(error){
          if(error.message==='size') throw new Error('5,200만 화소 이하의 사진을 골라 줘.');
          throw new Error('HEIF 사진을 열지 못했어. 다른 사진이나 JPG를 골라 줘.');
        }
      }
