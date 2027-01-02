      function outboxKey(){return 'ilkong_outbox_v681_'+currentUserId();}
      function photoQueueKey(key,id){return key+'_'+id;}
      function readOutbox(key){
        var raw=storageGet(key||outboxKey(),true),rows=raw==null?[]:JSON.parse(raw);
        if(!Array.isArray(rows)||rows.some(function(r){return !r||!r.id||['comment','post','checkin'].indexOf(r.kind)<0||(r.kind==='comment'?!r.content:!r.payload);}))throw new Error('전송 대기 목록을 확인해 줘.');
        return rows;
      }
      function saveOutbox(key,rows){
        return rows.length?storageSet(key,JSON.stringify(rows)):removeDeviceDraft(key);
      }
      function patchOutbox(key,row,change){
        var rows=readOutbox(key),idx=rows.findIndex(function(item){return item.id===row.id;});
        if(idx<0)return false;
        if(change)Object.assign(rows[idx],change);
        else rows.splice(idx,1);
        if(!saveOutbox(key,rows))return false;
        if(!change&&row.kind==='post'&&row.payload.imageCount)idbRemove(photoQueueKey(key,row.id)).catch(function(){});
        return true;
      }
      function sharedWaiting(){
        if(!state.session)return [];
        var rows=readOutbox().concat(readCareQueue());
        return rows.sort(function(a,b){return String(a.at||'').localeCompare(String(b.at||''));});
      }
      function storeWaiting(row){
        if(!state.session||state.logoutBusy)return false;
        var key=outboxKey(),rows;
        try{rows=sharedWaiting();}catch(error){return false;}
        if(rows.some(function(item){return item.id===row.id;}))return true;
        var last=rows.length?Date.parse(rows[rows.length-1].at):0;
        row.at=row.at||new Date(Math.max(Date.now(),(last||0)+1)).toISOString();
        var saved;
        try{saved=saveOutbox(key,readOutbox(key).concat(row));}catch(error){return false;}
        if(saved){renderOutbox();scheduleCareFlush(2000);}
        return saved;
      }
      function queueComment(postId,parent,raw,operation,earlier,input){
        var id=parent&&parent.id||'';
        if(!storeWaiting({id:operation,kind:'comment',postId:postId,parent:id,content:raw.trim(),earlier:earlier})){
          toast('대기 목록에 저장하지 못했어. 댓글을 복사하고 저장 공간을 확인해 줘.');return;
        }
        delete state.commentOperations[postId+'\n'+id];
        var active=(state.replyTargets[postId]||{}).id||'';
        var visible=input.isConnected&&input.dataset.postId===postId;
        var d=draftFor(postId,id),value=active===id&&visible?input.value:d&&d.value||'';
        if(value.startsWith(raw))value=value.slice(raw.length);
        writeThreadDraft(postId,id,value,false,{name:parent&&parent.name,quote:parent&&parent.quote});
        if(active===id){
          if(value)state.commentDrafts[postId]=value;
          else{delete state.commentDrafts[postId];delete state.replyTargets[postId];}
          if(visible){input.value=value;resizeCommentInput(input);replyStatus(input);}
          syncPhotoDraft(postId,value);
          var post=findPost(postId);
          if(post)updateEngagement(postId,{}, {deferWhileCommentInput:true});
        }
        toast('댓글을 기기에 보관했어. 연결되면 보낼게.');
      }
      function queueCheckin(payload,attempt){
        if(!storeWaiting({id:payload.requestId,kind:'checkin',payload:payload,postId:attempt.postId})){
          persistCheckinDraft();toast('한 줄을 대기 목록에 저장하지 못했어. 저장 공간을 확인해 줘.');return;
        }
        storageRemove(checkinDraftKey(currentUserId()));
        state.checkinAttempt=null;state.checkinWish='';state.checkinMood='';state.checkinCondition='';
        el('checkinNote').value='';
        closeOverlaySheet('checkin');renderHomeRecord();
        toast('한 줄을 기기에 보관했어. 연결되면 보낼게.');
      }
      function queuePost(snapshot){
        var owner=state.session.token,key=outboxKey(),attempt=snapshot.saveAttempt,id=attempt.requestId;
        var row={id:id,kind:'post',pastPhotos:!!snapshot.pastPhotos,at:new Date(snapshot.savedAt).toISOString(),postId:attempt.postId,
          payload:{requestId:id,recordDate:snapshot.date,title:snapshot.title.trim(),body:snapshot.body.trim(),
            mood:snapshot.mood,category:snapshot.category,imageCount:snapshot.images.length}};
        var photoKey=photoQueueKey(key,id);
        var store=snapshot.images.length?idbSet(photoKey,snapshot.images):Promise.resolve(true);
        return store.then(function(){
          if(!state.session||owner!==state.session.token||!storeWaiting(row)){
            if(snapshot.images.length)idbRemove(photoKey).catch(function(){});
            return false;
          }
          state.offlineQueued=false;state.queuedView=null;state.editQueueTime=0;
          clearComposer();hide(el('composer'));renderOfflineBanner();restoreDialogFocus();
          toast('기록을 기기에 보관했어. 연결되면 보낼게.');
          return clearPendingSave().then(function(){return true;});
        },function(){return false;});
      }
      function firstQueuedPost(){
        if(!state.session)return null;
        try{return sharedWaiting().find(function(r){return r.kind==='post';});}catch(error){return null;}
      }
      function viewQueuedPost(row){
        if(state.offlineQueued)return openComposer();
        if(!row||!state.session||state.careFlush||state.offlineFlushBusy||state.saving)return;
        if(hasComposerContent()||state.pendingRestored){toast('작성 중인 기록을 먼저 정리해 줘.');return;}
        var key=outboxKey(),user=currentUserId(),owner=state.session.token,p=row.payload;
        function current(){return state.session&&state.session.token===owner&&!state.logoutBusy;}
        state.offlineFlushBusy=true;
        var load=p.imageCount?idbGet(photoQueueKey(key,row.id)):Promise.resolve([]);
        return load.then(function(images){
          if(!current())return;
          if(!Array.isArray(images)||images.length!==p.imageCount)throw Error();
          var signature=JSON.stringify({recordDate:p.recordDate,title:p.title,body:p.body,category:p.category,mood:p.mood,imageIds:images.map(function(item){return item.id;})});
          var snapshot={mode:'create',pastPhotos:!!row.pastPhotos,status:'queued',userId:user,date:p.recordDate,recordDateManual:true,title:p.title,body:p.body,
            mood:p.mood,category:p.category,images:images,savedAt:Date.parse(row.at),saveAttempt:{requestId:row.id,postId:row.postId||'',signature:signature}};
          return idbSet(pendingSaveKey(user),snapshot).then(function(){
            if(current())return restorePendingSave(user);
          }).then(function(restored){
            if(!current())return;
            if(!restored||!patchOutbox(key,row,null)){
              resetComposerView();clearPendingSave();throw Error();
            }
            state.offlineQueued=true;state.editQueueTime=snapshot.savedAt;
            state.offlineFlushBusy=false;renderOutbox();openComposer();
          });
        }).catch(function(){if(current())toast('대기 중인 글을 열지 못했어. 저장 공간을 확인해 줘.');})
          .finally(function(){if(current()){state.offlineFlushBusy=false;renderOfflineBanner();}});
      }
      function returnQueuedPost(){
        var snapshot=pendingSnapshot('queued'),owner=state.session.token;
        snapshot.savedAt=state.editQueueTime||snapshot.savedAt;
        state.offlineFlushBusy=true;
        return queuePost(snapshot).then(function(moved){
          if(!state.session||state.session.token!==owner)return;
          state.offlineFlushBusy=false;
          if(!moved)scheduleOfflineFlush(1500);
          renderOfflineBanner();renderOutbox();
        });
      }
      function sendWaiting(row,owner){
        var key=outboxKey();
        function current(){return state.session&&state.session.token===owner&&!state.logoutBusy;}
        function check(){if(!current())throw new Error('계정 변경');}
        function finished(){
          check();
          if(!patchOutbox(key,row,null))throw new Error('대기 목록을 갱신하지 못했어.');
        }
        if(row.kind==='comment'){
          var args=[owner,row.postId,row.content,row.parent,row.id];
          if(Array.isArray(row.earlier)&&row.earlier.length)args.push(row.earlier);
          return callApi('apiAddCommentV280',args,20000).then(unwrap).then(function(data){
            finished();
            if(row.parent)forgetLater(row.postId,row.parent);
            updateEngagement(row.postId,data,{deferWhileCommentInput:true,commentChange:true});
          });
        }
        var photoKey=photoQueueKey(key,row.id);
        return (row.payload.imageCount?idbGet(photoKey):Promise.resolve([])).then(function(images){
          check();
          if(!Array.isArray(images)||images.length!==row.payload.imageCount){
            var e=new Error('기기에 저장된 사진을 확인해 줘.');e.code='INCOMPLETE';throw e;
          }
          var start=row.postId?Promise.resolve({postId:row.postId}):callApi('apiStartPostV221',[owner,row.payload],22000).then(unwrap);
          return start.then(function(result){
            check();
            var pid=result&&result.postId;
            if(!pid||(!row.postId&&!patchOutbox(key,row,{postId:pid})))throw new Error('기록 번호를 보관하지 못했어.');
            function upload(index){
              check();
              if(index===images.length)return callApi('apiFinishPostV221',row.pastPhotos?[owner,pid,{pastPhotos:true}]:[owner,pid],22000).then(unwrap).then(finished);
              var item=images[index];
              if(item.uploadedPostId===pid)return upload(index+1);
              var data={clientImageId:item.id,dataUrl:item.dataUrl,thumbnailDataUrl:item.thumbnailDataUrl,order:index,width:item.width,height:item.height};
              return callApi('apiUploadPostImageV221',[owner,pid,data],30000).then(unwrap).then(function(saved){
                check();
                if(!saved||!saved.imageId)throw new Error('사진 번호를 확인하지 못했어.');
                item.uploadedPostId=pid;item.uploadedImageId=saved.imageId;
                return idbSet(photoKey,images).then(function(){return upload(index+1);});
              });
            }
            return upload(0);
          });
        });
      }
      function resetOutbox(){
        state.faultTimes={};state.resumeWriting=null;state.expiredComment='';state.expiring='';state.editQueueTime=0;
        el('checkItemInput').value='';el('checkinNote').value='';
        el('sharedQueue').open=false;el('queueList').replaceChildren();hide(el('sharedQueue'));
      }
      function renderOutbox(){
        var root=el('queueList'),box=el('sharedQueue'),owner=currentUserId(),busy=!!state.careFlush;
        if(state.settingsGroup==='drafts'&&el('familyDrafts').open&&!el('settings').classList.contains('hidden'))renderDraftInbox();
        root.replaceChildren();
        var rows;
        try{rows=sharedWaiting().filter(function(row){return !careHeld652(row);});}catch(error){text(el('queueTitle'),'대기 목록을 읽지 못했어. 기기 저장 공간을 확인해 줘.');show(box);return;}
        var damaged=typeof careQueueDamaged==='function'&&careQueueDamaged();
        box.classList.toggle('hidden',!rows.length&&!damaged);
        renderOfflineBanner();
        if(!rows.length&&!damaged){box.open=false;return;}
        var view=queueDisplay(rows,busy),careLabels=careQueueLabels(rows);
        text(el('queueTitle'),[view.label,damaged?'돌봄 대기 목록 확인 필요':''].filter(Boolean).join(' · '));
        if(damaged)text(root,'돌봄 대기 목록을 읽지 못했어. 기존 내용은 그대로 두고 돌봄 전송을 멈췄어.');
        view.rows.forEach(function(row){
          var line=document.createElement('div'),desc=document.createElement('span');
          var kind=row.kind==='comment'?row.parent?'답글':'댓글':row.kind==='checkin'?'한 줄':row.kind==='post'?'기록':'돌봄';
          var preview=row.pastPhotos?row.payload.recordDate+' · 사진 '+row.payload.imageCount+'장':row.content||(row.kind==='checkin'?row.payload.body:row.payload.title||row.payload.body)||'사진';
          if(row.kind==='comment')preview=stickerText(preview);
          else if(row.kind==='post'&&!row.payload.title)preview=postStickerText(preview);
          text(desc,kind+' · '+(row.kind?previewText(preview,28):careLabels.get(row.id))+(row.error?' · 전송 확인 필요':''));
          line.appendChild(desc);
          if(row.kind==='post'){
            var edit=reactionButton('secondary','전송 대기 글 확인',function(){if(owner===currentUserId())viewQueuedPost(row);});
            edit.disabled=busy||!!state.offlineQueued;line.appendChild(edit);
          }
          function change(value){
            if(currentUserId()!==owner||state.careFlush)return;
            var saved=row.kind?patchOutbox(outboxKey(),row,value):patchCareRow(careQueueKey(),row.id,value);
            if(!saved)toast('목록을 변경하지 못했어.');
            renderCareQueue();
          }
          if(row.error){
            var retry=reactionButton('secondary','재시도',function(){change({error:''});flushCareQueue();});
            retry.disabled=busy;line.appendChild(retry);
          }
          var cancel=reactionButton('home-text-button','취소',function(){
            if(currentUserId()!==owner||state.careFlush)return;
            if(row.kind?confirm('이 기기에서 전송 대기를 취소할까? 이미 공유된 기록은 남아 있어.'):confirmCareCancel(careLabels.get(row.id)))change(null);
          });
          cancel.disabled=busy;line.appendChild(cancel);root.appendChild(line);
        });
        if(!view.waiting)return;
        var send=reactionButton('secondary','지금 보내기',function(){if(currentUserId()===owner)flushCareQueue();});
        send.disabled=busy||navigator.onLine===false;root.appendChild(send);
      }
