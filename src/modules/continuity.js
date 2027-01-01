      function noteFault(area,kind){
        if(!state||!state.session||state.logoutBusy||navigator.onLine===false)return;
        var key=area+'/'+kind,now=Date.now();
        state.faultTimes=state.faultTimes||{};
        if(now-(state.faultTimes[key]||0)<600000)return;
        state.faultTimes[key]=now;
        callApi('apiNoteFaultV681',[state.session.token,VERSION,area,kind],8000).catch(function(){});
      }
      function handleRequestFailure(name,owner,error){
        if(!state.session||state.session.token!==owner||state.logoutBusy||!error||
           ['apiLoginV221','apiChangePinV320','apiLogoutV221','apiNoteFaultV681'].indexOf(name)>=0)return;
        if(error.code==='AUTH'){requestLoginAgain(owner);return;}
        var kind=error.timedOut?'TIMEOUT':error.unreached?'NETWORK':error.code;
        if(['NETWORK','TIMEOUT','FORMAT','SERVER'].indexOf(kind)<0)return;
        var area=/Activity|SeePosts|Month/.test(name)?'news':/Comment|Conversation|Reaction/.test(name)?'comments':
          /Image|Photo/.test(name)?'photos':/Care|Nursery/.test(name)?'care':/Post/.test(name)?'posts':/Home/.test(name)?'home':'other';
        noteFault(area,kind);
      }
      function requestLoginAgain(owner){
        if(!state.session||owner!==state.session.token||state.expiring===owner||state.logoutBusy)return;
        state.expiring=owner;
        stopAutoRefresh();
        setTimeout(function expire(){
          if(!state.session||state.session.token!==owner||state.logoutBusy)return;
          if(state.saving||state.composerClosing||state.checkinBusy||state.pastPhotos&&state.pastPhotos.saving){setTimeout(expire,60);return;}
          function visible(id){return !el(id).classList.contains('hidden');}
          var resume={user:currentUserId()},d=state.discussion;
          if(state.pastPhotos&&!state.pastPhotos.split){
            resume.screen='past';resume.photos=state.pastPhotos.rows.map(function(row){
              return {image:row.image,failed:!row.image,day:row.day,shot:row.shot};
            });
          }
          else if(visible('checkin')){persistCheckinDraft();resume.screen='checkin';}
          else if(visible('composer')){
            resume.screen='composer';
            var stored=saveDraft(true,true);
            var pending=state.pendingCleanup629||state.pendingRestored||state.composerMode==='edit'||state.saveAttempt||state.images&&state.images.length;
            if(stored===false||pending){
              resume.copy=pendingSnapshot(state.pendingSaveStatus||'draft');
              resume.temporary=true;
              if(stored&&state.pendingPersistChain){
                state.pendingPersistChain.then(function(){resume.temporary=false;},function(){});
              }
            }
          }
          else if(visible('nursery'))resume.screen='nursery';
          else if(visible('checklist')){
            resume.screen='checklist';resume.tab=preparationState.tab;resume.quick=el('checkItemInput').value;
          }else{
            var active=document.activeElement,source=active&&active.stickerSource;
            var input=source&&source.isConnected&&source.dataset.postId&&source.closest('.comment-form')?source:
              document.querySelector('#photoViewer.writing textarea')||
              (d&&el('discussionBody').querySelector('.comment-form textarea'))||
              document.querySelector('#feed .comment-form textarea:focus');
            var id=input&&input.dataset.postId||d&&d.id||state.expiredComment;
            if(id){
              if(input)rememberCommentDraft(input);
              resume.screen='discussion';resume.id=id;resume.target=d&&d.target;
              resume.draft=draftFor(id,(state.replyTargets[id]||{}).id);
            }else if(state.expenseJob&&visible('expenseSheet')){
              var expense=state.expenseJob;
              resume.screen='expenses';resume.key=expense.key;
              if(expense.dirty&&!expense.persist())resume.draft=expense.snapshot();
            }else if(state.monthJob&&visible('monthSheet')){
              var month=state.monthJob;
              resume.screen='month';resume.key=month.key;
              // 기기 보관에 실패한 내용만 같은 계정의 재로그인까지 메모리에 둔다.
              if(month.dirty&&!month.persist())resume.draft=month.snapshot();
            }
          }
          state.expiredComment='';
          clearSession();resetAppStateForLogout();state.expiring='';
          state.resumeWriting=resume;
          hide(el('appPage'));show(el('loginPage'));
          var button=document.querySelector('.user-btn[data-user="'+cssEscape(resume.user)+'"]');
          if(button)selectUser({currentTarget:button});
          setLoginStatus(resume.temporary?'기기 저장을 확인하지 못했어. 앱을 닫으면 내용이 사라질 수 있어. 같은 계정으로 다시 로그인해 줘.':'로그인이 만료됐어. 같은 계정으로 로그인하면 쓰던 곳으로 돌아갈게.');
        },0);
      }
      function resumeWriting(userId){
        var r=state.resumeWriting;
        state.resumeWriting=null;
        if(!r||r.user!==userId||currentUserId()!==userId)return;
        if(r.screen==='expenses')openExpenses(r.key,'',r.draft);
        if(r.screen==='month')openMonth(r.key,'',r.draft);
        if(r.screen==='discussion')openDiscussion(r.id,r.target||'',{draft:r.draft,write:!!r.draft});
        if(r.screen==='checkin')openCheckin();
        if(r.screen==='past')openPastPhotos(r.photos);
        if(r.screen==='composer'){
          openComposer();
          if(r.temporary&&state.draft629)state.draft629('stored',false);
        }
        if(r.screen==='nursery')openNursery();
        if(r.screen==='checklist'){openChecklist(r.tab);el('checkItemInput').value=r.quick||'';}
      }
