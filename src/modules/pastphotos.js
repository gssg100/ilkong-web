      function pastGroups(rows){
        var groups=new Map(),limit=today();
        rows.forEach(function(item){
          if(item.image&&isPhotoDay(item.day,limit)){
            if(!groups.has(item.day))groups.set(item.day,[]);
            groups.get(item.day).push(item.image);
          }
        });
        return Array.from(groups.keys()).sort().map(function(day){return {day:day,images:groups.get(day)};});
      }
      function pastActive(job){
        return !!(job&&job===state.pastPhotos&&state.session&&state.session.token===job.owner&&!state.logoutBusy);
      }
      function openPastPhotos(previous){
        if(!state.session||state.logoutBusy||state.pastPhotos)return;
        var job=state.pastPhotos={owner:state.session.token,rows:previous||[],busy:false,saving:false};
        el('pastPick').value='';el('pastCommonDay').value='';
        el('pastCommonDay').max=today();
        el('pastDialog').showModal();
        renderPastRows(job);
      }
      function resetPastPhotos(){
        state.pastPhotos=null;
        var box=el('pastDialog');
        if(box.open)box.close();
        el('pastItems').replaceChildren();el('pastPick').value='';el('pastCommonDay').value='';
        text(el('pastNotice'),'');text(el('pastSummary'),'');
      }
      function closePastPhotos(){
        var job=state.pastPhotos;
        if(!job||job.saving)return;
        if(job.rows.length&&!confirm('아직 남기지 않은 사진 선택을 취소할까? 휴대폰 사진은 그대로야.'))return;
        resetPastPhotos();
      }
      function updatePastSummary(job){
        if(!pastActive(job))return;
        var groups=pastGroups(job.rows),ready=groups.reduce(function(n,g){return n+g.images.length;},0);
        var any=job.rows.length,failed=job.rows.filter(function(r){return r.failed;}).length;
        var loaded=job.rows.filter(function(r){return r.image;}).length;
        var pending=any-loaded-failed,missing=loaded-ready;
        var notice=job.saving?'기기에 안전하게 보관하는 중…':job.busy?'사진을 준비하고 있어. 잠시만 기다려 줘.':
          failed?'열리지 않는 사진을 빼거나 다시 골라 줘.':ready!==any?'날짜가 비어 있는 사진은 직접 골라 줘.':'';
        text(el('pastNotice'),notice);
        var summary=['불러옴 '+loaded+'장'];
        if(pending)summary.push('준비 중 '+pending+'장');
        if(missing)summary.push('날짜 필요 '+missing+'장');
        if(failed)summary.push('불러오기 실패 '+failed+'장');
        if(any&&ready===any)summary.push(groups.length+'일치 기록');
        text(el('pastSummary'),any?summary.join(' · '):'사진을 고르면 날짜별로 정리해 줄게.');
        var result=el('pastGroups');
        result.replaceChildren();
        groups.forEach(function(group){
          var line=document.createElement('span');
          text(line,group.day.replace(/-/g,'. ')+' · '+group.images.length+'장');result.appendChild(line);
        });
        var disabled=job.busy||job.saving;
        el('pastClose').disabled=job.saving;
        el('pastChoose').disabled=disabled||any>=MAX_IMAGES;
        text(el('pastChoose'),any?'사진 추가 · '+any+' / '+MAX_IMAGES:'사진 고르기 · 최대 '+MAX_IMAGES+'장');
        el('pastDates').classList.toggle('hidden',!job.rows.some(function(row){return row.image&&!isPhotoDay(row.day,today());}));
        el('pastDates').disabled=disabled;
        el('pastApply').disabled=disabled||!isPhotoDay(el('pastCommonDay').value,today());
        el('pastSave').disabled=disabled||!any||ready!==any;
        text(el('pastSave'),groups.length&&ready===any?groups.length+'일치 기록 '+groups.length+'개 남기기':'기록 남기기');
      }
      function renderPastRows(job){
        if(!pastActive(job))return;
        var root=el('pastItems');
        root.replaceChildren();
        job.rows.forEach(function(row,i){
          var tile=document.createElement('div'),label=document.createElement('label'),desc=document.createElement('span');
          tile.className='past-item';
          if(row.image){
            var img=document.createElement('img');
            img.src=row.image.thumbnailDataUrl;img.alt='선택 사진 '+(i+1);tile.appendChild(img);
          }else{
            var empty=document.createElement('span');empty.className='past-placeholder';
            text(empty,row.failed?'실패':'준비 중');tile.appendChild(empty);
          }
          var date=document.createElement('input');
          date.type='date';date.min='1900-01-01';date.max=today();date.value=row.day;
          date.disabled=job.saving||job.busy||!row.image;
          date.setAttribute('aria-label',(i+1)+'번째 사진 기록 날짜');
          function explain(){
            text(desc,row.failed?'다시 골라 줘':!row.image?'사진을 읽고 있어':!row.day?'날짜 선택 필요':
              !isPhotoDay(row.day,today())?'오늘까지 선택 가능':row.day===row.shot?'촬영일':'직접 고른 날짜');
          }
          explain();
          date.oninput=date.onchange=function(){
            if(!pastActive(job)||job.saving)return;
            row.day=date.value;explain();updatePastSummary(job);
          };
          label.append(desc,date);tile.appendChild(label);
          var remove=reactionButton('past-remove','×',function(){
            if(!pastActive(job)||job.saving||job.busy)return;
            job.rows=job.rows.filter(function(r){return r!==row;});renderPastRows(job);
          });
          remove.setAttribute('aria-label',(i+1)+'번째 사진 빼기');remove.disabled=job.busy||job.saving;
          tile.appendChild(remove);root.appendChild(tile);
        });
        updatePastSummary(job);
      }
      async function choosePastFiles(files){
        var job=state.pastPhotos;
        if(!pastActive(job)||job.saving||job.busy||!files.length)return;
        if(files.length+job.rows.length>MAX_IMAGES){
          text(el('pastNotice'),'최대 '+MAX_IMAGES+'장 · 새로 고른 '+files.length+'장은 추가하지 않았어. '+(MAX_IMAGES-job.rows.length)+'장 이하로 다시 골라 줘.');return;
        }
        job.busy=true;
        var pending=Array.from(files,function(file){return {file:file,day:'',shot:''};});
        job.rows=job.rows.concat(pending);renderPastRows(job);
        for(var i=0;i<pending.length;i++){
          if(!pastActive(job))return;
          var row=pending[i],file=row.file;
          try{
            var shot=await readPhotoDay(file);
            if(!pastActive(job))return;
            var photo=await compressImageAdaptive(file);
            if(!pastActive(job))return;
            row.shot=row.day=shot;
            row.image={id:uuid(),status:'ready',dataUrl:photo.dataUrl,thumbnailDataUrl:photo.thumbnailDataUrl,
              width:photo.width,height:photo.height,uploadedPostId:'',uploadedImageId:''};
          }catch(error){row.failed=true;}
          delete row.file;renderPastRows(job);
        }
        job.busy=false;renderPastRows(job);
      }
      async function savePastPhotos(){
        var job=state.pastPhotos;
        if(!pastActive(job)||job.busy||job.saving||!job.rows.length)return;
        var groups=pastGroups(job.rows);
        if(groups.reduce(function(n,g){return n+g.images.length;},0)!==job.rows.length)return;
        var unique=new Set(job.rows.map(function(row){return row.image.dataUrl;}));
        if(unique.size!==job.rows.length&&!confirm('같아 보이는 사진이 있어. 선택한 사진을 모두 남길까?'))return;
        var key=outboxKey(),stored=[],extra=[],committed=false;
        job.saving=true;renderPastRows(job);
        try{
          for(var i=0;i<groups.length;i++){
            if(!pastActive(job))throw Error();
            var group=groups[i],id=uuid(),blobKey=photoQueueKey(key,id);
            await idbSet(blobKey,group.images);stored.push(blobKey);
            extra.push({id:id,kind:'post',pastPhotos:true,postId:'',payload:{requestId:id,recordDate:group.day,
              title:'',body:'',mood:'',category:'일상',imageCount:group.images.length}});
          }
          if(!pastActive(job))throw Error();
          var waiting=sharedWaiting(),last=waiting.length?Date.parse(waiting[waiting.length-1].at):0;
          var start=Math.max(Date.now(),(last||0)+1);
          extra.forEach(function(row,i){row.at=new Date(start+i).toISOString();});
          if(!saveOutbox(key,readOutbox(key).concat(extra)))throw Error();
          committed=true;
        }catch(error){
          await Promise.all(stored.map(function(key){return idbRemove(key).catch(function(){});}));
        }
        if(!pastActive(job))return;
        job.saving=false;
        if(!committed){
          renderPastRows(job);text(el('pastNotice'),'기기에 보관할 수 없어. 저장 공간을 확인하고 다시 눌러 줘. 전송은 시작하지 않았어.');return;
        }
        resetPastPhotos();renderOutbox();
        toast(groups.length+'건을 전송 대기에 넣었어.');
        var queue=el('sharedQueue');
        if(queue&&!queue.classList.contains('hidden')){
          queue.open=true;
          el('queueTitle').focus({preventScroll:true});
          queue.scrollIntoView({block:'center'});
        }
        scheduleCareFlush(500);
      }
      function bindPastPhotos(){
        var input=el('pastPick');
        el('openPastPhotos').onclick=function(){openPastPhotos();};
        el('pastClose').onclick=closePastPhotos;
        el('pastDialog').oncancel=function(event){event.preventDefault();closePastPhotos();};
        el('pastChoose').onclick=function(){input.click();};
        input.onchange=function(){var list=Array.from(input.files);input.value='';choosePastFiles(list);};
        el('pastCommonDay').oninput=el('pastCommonDay').onchange=function(){updatePastSummary(state.pastPhotos);};
        el('pastApply').onclick=function(){
          var job=state.pastPhotos,day=el('pastCommonDay').value;
          if(!pastActive(job)||job.saving||job.busy||!isPhotoDay(day,today()))return;
          job.rows.forEach(function(row){if(row.image&&!isPhotoDay(row.day,today()))row.day=day;});
          renderPastRows(job);
        };
        el('pastSave').onclick=savePastPhotos;
      }
