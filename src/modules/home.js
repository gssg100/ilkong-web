      function previousHomeMonth(day){
        var date=new Date(day.slice(0,7)+'-01T00:00:00Z');
        date.setUTCMonth(date.getUTCMonth()-1);
        return date.toISOString().slice(0,7);
      }

      function renderHomeMonth(day){
        var card=el('homeMonthCard'),owner=currentUserId(),month=previousHomeMonth(day);
        var last=state.homeMonthVisit,login=state.loginAttemptGeneration;
        if(last&&last.owner===owner&&last.month===month&&last.login===login)return;
        var visit=state.homeMonthVisit={owner:owner,month:month,login:login};
        var button=el('homeMonthOpen'),later=el('homeMonthLater');
        button.onclick=later.onclick=null;
        var key='ilkong_month_invite_'+owner;
        if(!owner||month<'2000-01'||storageGet(key)===month){hide(card);return;}
        text(el('homeMonthLabel'),month.slice(0,4)+'년 '+Number(month.slice(5))+'월 · 우리의 한 달');
        function current(){
          if(state.homeMonthVisit!==visit||owner!==currentUserId()||login!==state.loginAttemptGeneration||state.logoutBusy)return false;
          if(month===previousHomeMonth(today()))return true;
          renderHomeMonth(today());return false;
        }
        function remember(){
          if(!visit.seen)visit.seen=storageSet(key,month);
        }
        button.onclick=function(){
          if(!current())return;
          remember();hide(card);hide(el('moreSheet'));openMonth(month,'moreSheet');
        };
        later.onclick=function(){
          if(!current())return;
          remember();hide(card);el('openMemories').focus({preventScroll:true});
        };
        show(card);
      }

      function syncEmptyCare(empty){
        el('homeCareLast').dataset.empty=empty?'yes':'no';
      }

      function hasComposerContent(){
        return state.composerMode==='edit'||state.images.length>0||!!(state.saveAttempt||state.selectedMood||
          el('postTitle').value.trim()||el('postBody').value.trim()||el('category').value!=='일상');
      }

      function hasCheckinDraft(){
        if(!state.session) return false;
        try{
          var draft=JSON.parse(storageGet(checkinDraftKey(currentUserId()))||'null');
          return !!(draft&&(draft.note||draft.mood||draft.condition||draft.wish||draft.attempt));
        }catch(error){return false;}
      }

      function openHomeComposer(event){
        if(state.saving||state.offlineFlushBusy) return;
        openComposer(event);
      }

      function renderHomeRecord(){
        var button=el('quickWrite'), status=el('homeRecordStatus');
        if(!button||!status) return;
        var queued=!!state.offlineQueued, draft=!!(state.session&&hasComposerContent()), checkin=hasCheckinDraft();
        var busy=!!(state.saving||state.offlineFlushBusy);
        text(button,state.saving?'저장 중…':queued?'전송 대기 글 확인':draft?'이어서 쓰기':'오늘은 어땠어?');
        var line=el('quickLine');
        line.classList.toggle('hidden',!checkin);
        line.disabled=!!state.checkinBusy;
        button.disabled=busy;
        var photo=el('quickPhoto');
        if(photo){
          photo.disabled=busy;
          // While queued, both actions would open the same pending post.
          photo.classList.toggle('hidden',queued);
          var blocked=state.composerMode==='edit'||(state.saveAttempt&&state.saveAttempt.postId);
          var label=blocked?'글 확인':draft?'초안에 추가':'사진';
          if(photo.dataset.label!==label){
            photo.dataset.label=label;
            if(photo.lastChild)photo.lastChild.nodeValue=' '+label;
            photo.setAttribute('aria-label',blocked?'작성 중인 글 확인':draft?'작성 중인 초안에 사진 추가':'사진');
          }
        }
        if(state.activeTab==='question')syncQuestionDraftAction();
        var message=state.saving?'기록을 저장하는 중이야.'
          :queued||state.pendingRestored?''
          :draft||checkin?((draft?(state.composerMode==='edit'?'수정 중인 기록':'새 글'):'')+(draft&&checkin?' · ':'')+(checkin?'한 줄':'')+' · 아직 공유 전')
          :'';
        text(status,message);
        status.classList.toggle('hidden',!message);
      }
