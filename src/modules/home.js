      function previousHomeMonth(day){
        var date=new Date(day.slice(0,7)+'-01T00:00:00Z');
        date.setUTCMonth(date.getUTCMonth()-1);
        return date.toISOString().slice(0,7);
      }

      function renderHomeMonth(day){
        var card=el('homeMonthCard'),owner=currentUserId(),month=previousHomeMonth(day);
        var last=state.homeMonthVisit,login=state.loginAttemptGeneration;
        if(last&&last.owner===owner&&last.month===month&&last.login===login)return;
        if(last&&last.observer)last.observer.disconnect();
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
          if(visit.observer){visit.observer.disconnect();visit.observer=null;}
          if(!visit.seen)visit.seen=storageSet(key,month);
        }
        button.onclick=function(){
          if(!current())return;
          remember();openMonth(month);
        };
        later.onclick=function(){
          if(!current())return;
          remember();hide(card);el('questionsHome645').focus({preventScroll:true});
        };
        show(card);
        // 화면 밖에 있거나 다른 창에 가려진 카드는 다음 방문에 다시 보여 준다.
        if(typeof IntersectionObserver==='function'){
          visit.observer=new IntersectionObserver(function(entries){
            if(entries.some(function(entry){return entry.intersectionRatio>=0.5;})&&
              !document.hidden&&state.activeTab==='home'&&!overlayOpen()&&current())remember();
          },{threshold:0.5,rootMargin:'-68px 0px -64px'});
          visit.observer.observe(card);
        }
      }

      function syncEmptyCare(empty){
        var box=el('homeCareLast'),button=el('openNursery');
        box.dataset.empty=empty?'yes':'no';
        if(!state.session||readNursery()||readCareQueue().length)return;
        text(button,empty?'첫 돌봄 기록 ›':'돌봄 기록 ›');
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
        text(button,state.saving?'저장 중…':queued?'전송 대기 글 확인':draft?'이어서 쓰기':'기록 남기기');
        var libraryWrite=el('libraryCompose');
        if(libraryWrite){libraryWrite.disabled=busy;text(libraryWrite,queued?'전송 대기 글 확인':draft?'기록 이어 쓰기':'＋ 기록 쓰기');}
        var line=el('quickLine');
        text(line,checkin?'한 줄 계속':'한 줄');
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
        if(el('write645')&&!el('write645').classList.contains('hidden')){
          var post=el('writePost645'),add=el('writePhoto645'),one=el('writeLine645');
          post.disabled=add.disabled=busy;
          one.disabled=line.disabled;
          add.classList.toggle('hidden',queued);
          text(post,draft||queued||busy?button.textContent:'글 남기기');
          text(add,draft||blocked?photo.getAttribute('aria-label'):'사진 남기기');
          text(one,checkin?'한 줄 이어 쓰기':'오늘 한 줄');
        }
        if(state.activeTab==='question')syncQuestionDraftAction();
        var message=state.saving?'기록을 저장하는 중이야.'
          :queued||state.pendingRestored?''
          :draft||checkin?((draft?(state.composerMode==='edit'?'수정 중인 기록':'새 글'):'')+(draft&&checkin?' · ':'')+(checkin?'한 줄':'')+' · 아직 공유 전')
          :state.session&&(state.homeRecordPublished===today()||(!state.homeFromSnapshot&&hasTodayRecordForCurrentUser()))?'저장 완료 · 상대도 볼 수 있어':'';
        text(status,message);
        status.classList.toggle('hidden',!message);
      }
