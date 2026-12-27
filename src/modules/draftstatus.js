      // The status describes the current editor only. Never render a previous writer's acknowledgement.
      function bindDraftStatus629(){
        var panel=el('draftStatus629'),retry=el('draftRetry629'),label=el('draftText629'),serial=0;
        function paint(kind,message,action){
          panel.dataset.state=kind;
          if(label.textContent!==message) text(label,message);
          if(!message){hide(panel);hide(retry);return;}
          show(panel);
          if(action){text(retry,action);show(retry);}else hide(retry);
        }
        function failed(stored){
          var edit=state.composerMode==='edit',saved=edit&&state.editAttempt&&state.editAttempt.bodySaved;
          var post=edit?state.editingPostId:state.saveAttempt&&state.saveAttempt.postId;
          var done=state.images.filter(function(item){return post&&item.uploadedImageId&&String(item.uploadedPostId)===String(post);}).length;
          var lead=saved?'글 저장 완료 · 사진 변경 확인 필요':done?'사진 '+done+'/'+state.images.length+'장 전송 · 저장 미완료':'저장을 마치지 못했어.';
          paint('error',lead+(stored?'':' 기기 보관도 실패했어. 이 창을 닫지 마.'),'이어서 저장');
        }
        retry.onclick=function(){
          if(state.saving||state.composerClosing||state.logoutBusy||!state.session||el('composer').classList.contains('hidden'))return;
          if(retry.dataset.mode==='send')requestComposerSave();
          else if(isImeComposing(state.compositionTarget))scheduleDraftSave();
          else saveDraft(true,true);
        };
        state.draft629=function(event,value){
          var job=++serial,token=state.session&&state.session.token,revision=state.composerMutationGeneration;
          if(!token||state.logoutBusy||state.composerClosing||el('composer').classList.contains('hidden'))return;
          retry.dataset.mode='send';
          if(event==='failed'){failed(value);return;}
          if(event==='open'){
            if(!state.offlineQueued&&(composerDraftLocked()||state.editAttempt&&state.editAttempt.bodySaved||state.pendingSaveStatus==='failed'&&(state.editAttempt||state.saveAttempt)))failed(true);
            else paint('','');
            return;
          }
          if(event==='sending'){paint('working',value);return;}
          if(state.saving)return;
          if(isImeComposing(state.compositionTarget)){paint('working','입력한 글자가 완성되면 기기에 보관할게.');return;}
          if(event==='typing'){paint('working','기기에 보관 중…');return;}
          if(typeof value!=='boolean')paint('working','기기에 보관 중…');
          Promise.resolve(value).then(function(ok){
            if(job!==serial||state.composerMutationGeneration!==revision||state.saving||state.logoutBusy||state.composerClosing||
               !state.session||state.session.token!==token||el('composer').classList.contains('hidden')||isImeComposing(state.compositionTarget))return;
            if(!ok){
              retry.dataset.mode='local';
              paint('error','기기 보관 실패 · 이 창을 닫지 말고 저장 공간을 확인해 줘.','다시 보관');
            }else if(state.images.some(function(x){return x.status==='error';})){
              paint('error','변환에 실패한 사진은 다시 골라 줘.');
            }else if(state.images.some(function(x){return x.status!=='ready';})){
              paint('working','사진 준비 중 · 아직 보관이 끝나지 않았어.');
            }else if(state.editAttempt&&state.editAttempt.bodySaved){
              failed(true);
            }else paint('saved',state.images.length?'글과 사진을 이 기기에 보관했어.':'이 기기에 보관했어.');
          });
        };
      }
