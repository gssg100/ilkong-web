      function scopedDraftKeys(user){
        var keys=['ilkong_outbox_v681_'+user,'ilkong_discussion_'+user,'ilkong_trip_'+user,'ilkong_task_'+user,'ilkong_consult_'+user,'ilkong_item_'+user,'ilkong_plan_draft_'+user,'ilkong_letter_draft_'+user,'ilkong_labor_v460_'+user,'ilkong_nursery_v600_'+user,'ilkong_care_queue_v672_'+user,'ilkong_health_drafts_'+user];
        try{
          for(var i=0;i<window.localStorage.length;i++){
            var key=window.localStorage.key(i);
            if(key&&(key.indexOf('ilkong_expense_draft_'+user+'_')===0||key.indexOf('ilkong_checkup_draft_'+user+'_')===0||key.indexOf('ilkong_month_draft_'+user+'_')===0))keys.push(key);
          }
        }catch(error){}
        return keys.filter(hasLocalDraft);
      }
      // Legacy measurements are no longer resumable. Keep them in the explicit logout deletion path.
      function logoutDraftKeys(user){
        var keys=scopedDraftKeys(user),legacy='ilkong_kick_v290_'+user;
        if(hasLocalDraft(legacy))keys.push(legacy);
        return keys;
      }
      function queueStatusLabel(){
        var rows=[],issues=[];
        try{rows=readOutbox();}catch(error){issues.push('일반');}
        try{rows=rows.concat(readCareQueue(null,true));}catch(error){issues.push('돌봄');}
        return [queueDisplay(rows,state.careFlush).label,issues.length?issues.join('·')+' 대기 목록 확인 필요':''].filter(Boolean).join(' · ');
      }
      function openSharedQueue(){
        renderOutbox();
        var box=el('sharedQueue');
        if(box.classList.contains('hidden')){toast('전송 대기 목록이 비었어.');return;}
        box.open=true;
        el('queueTitle').focus({preventScroll:true});
        box.scrollIntoView({block:'center'});
      }
      function renderDraftInbox(){
        var user=currentUserId(), root=el('familyDraftList');
        root.replaceChildren();
        if(!user)return;
        function add(label,open){
          var button=document.createElement('button');button.className='secondary family-option';button.type='button';
          button.textContent=label+'  ›';button.onclick=function(){if(currentUserId()===user){closeSettingsInner();open();}};
          root.appendChild(button);
        }
        var waiting=queueStatusLabel();
        if(waiting)add(waiting,openSharedQueue);
        showThreadDrafts(root);
        if(hasLocalDraft('ilkong_trip_'+user))add('여행 설정 이어 쓰기',openTripSheet);
        [['items','준비물'],['care','산후도우미 상담'],['tasks','할 일']].forEach(function(pair){
          var draft=readPrep(pair[0]);
          if(draft)add(pair[1]+' 이어 쓰기'+(draft.savedAt?' · '+formatOperationalTime(draft.savedAt):''),function(){openChecklist(pair[0]);});
        });
        if(hasComposerContent())add('작성 중인 기록',openComposer);
        if(hasCheckinDraft())add('오늘 한 줄',openCheckin);
        if(planEditor.dirty||hasLocalDraft(familyDraftKey('plan')))add('출산 계획서',openBirthPlan);
        if(hasLocalDraft(familyDraftKey('letter')))add('타임캡슐 편지',openCapsule);
        scopedDraftKeys(user).forEach(function(key){
          if(key===familyDraftKey('plan')||key===familyDraftKey('letter')||key===outboxKey()||key===careQueueKey())return;
          if(key===laborStorageKey())add('진통 이어 보기',openLaborTimer);
          else if(key===nurseryKey()){
            var saved=readNursery(),types=Object.keys(saved&&saved.drafts||{});
            if(!types.length&&saved&&saved.type)types=[saved.type];
            types.forEach(function(type){add('육아 기록 · '+type+' 이어 쓰기',function(){openNursery(type);});});
          }
          else if(key.indexOf('ilkong_expense_draft_')===0){
            var period=key.slice(-7);
            if(/^20\d\d-(0[1-9]|1[0-2])$/.test(period))add('공동 지출 · '+period,function(){openExpenses(period);});
          }else if(key.indexOf('ilkong_month_draft_')===0){
            var month=key.slice(-7);
            if(/^20\d\d-(0[1-9]|1[0-2])$/.test(month)&&readMonthDraft(month))add('우리의 한 달 · '+month,function(){openMonth(month);});
          }else if(key.indexOf('ilkong_checkup_draft_')===0){
            var date=key.slice(-10);
            if(isFinite(calendarDay(date)))add('검진노트 · '+date,function(){openCheckupNotes(date);});
          }else{
            var drafts={};try{drafts=JSON.parse(storageGet(key)||'{}');}catch(e){}
            Object.keys(drafts).sort().reverse().forEach(function(day){
              if(!isFinite(calendarDay(day)))return;
              add('건강 기록 · '+day,function(){
                resetHealthContext();el('healthDate').value=day;openHealthSheet();
              });
            });
          }
        });
        var first=root.children[waiting?1:0];
        if(first){
          var title=document.createElement('h4');
          text(title,'내 초안 · '+(root.childElementCount-(waiting?1:0))+'건');
          root.insertBefore(title,first);
        }else if(!waiting)text(root,'현재 보관 중인 초안이 없어.');
      }
      function loadFamilyChanges(){
        var token=state.session.token, root=el('familyChanges');
        var kinds={HEALTH_LOG:'건강 기록',BIRTH_PLAN:'출산 계획서',CHECKUP_NOTE_ADD:'검진노트 추가',CHECKUP_NOTE_EDIT:'검진노트 수정',CHECKUP_NOTE_DELETE:'검진노트 삭제'};
        var names={weight:'몸무게',systolic:'수축기',diastolic:'이완기',memo:'메모',supplements:'영양제',kickTenMinutes:'태동 시간',free:'메모'};
        BIRTH_PLAN_QUESTIONS.forEach(function(item){names[item.key]=item.q;});
        text(root,'확인 중…');
        callApi('apiGetHealthLogsV470',[token,'history'],16000).then(unwrap).then(function(data){
          if(!state.session||state.session.token!==token)return;
          if(!Array.isArray(data.history))throw new Error();
          root.replaceChildren();
          data.history.forEach(function(item){
            var row=document.createElement('p');row.className='family-status';
            var who=item.actor===currentUserId()?'나':item.actor==='JISU'?'지수':item.actor==='HAKONG'?'하콩':'가족';
            var fields=(item.fields||'').split(',').map(function(key){return names[key];}).filter(Boolean).join(' · ');
            text(row,[formatOperationalTime(item.at),who,kinds[item.kind],item.date,fields].filter(Boolean).join(' · '));
            root.appendChild(row);
          });
          if(!data.history.length)text(root,'아직 변경 이력이 없어.');
        }).catch(function(){if(state.session&&state.session.token===token)text(root,'이력을 확인하지 못했어. 다시 눌러 줘.');});
      }
      function openSettings(){
        if(el('familyDrafts').open)renderDraftInbox();
        el('verifyBackup').onclick=loadBackupProof;
        renderSessionInfo();
        renderOperationalHealth();
        renderNotifySettings();
        renderBirthSettings();
        renderCheckupSettings();
        renderCheckupSuggestion();
        refreshStorageReport();
        state.dialogReturnFocus=document.activeElement;
        show(el('settings'));settingsPage('');
        el('settings').querySelector('.sheet').scrollTop=0;
        el('closeSettings').focus();
      }

      function closeSettingsInner(){
        hide(el('settings'));
        restoreDialogFocus();
      }

      function closeSettings(){
        closeOverlaySheet('settings');
      }

      function renderSessionInfo(){
        if(!state.session) return;
        text(el('sessionInfo'),'이 기기에서 로그인 중');
      }
      function formatOperationalTime(value){
        if(!value)return '';
        var d=toKst(new Date(Number(value)||String(value)));
        if(!d||isNaN(d.getTime())) return '';
        return (d.getUTCMonth()+1)+'월 '+d.getUTCDate()+'일 '+pad2(d.getUTCHours())+':'+pad2(d.getUTCMinutes());
      }
      function hasLocalDraft(key){
        if(key.indexOf('ilkong_outbox_v681_')===0||key.indexOf('ilkong_care_queue_v672_')===0){
          try{return storageGet(key,true)!=null;}catch(error){return true;}
        }
        try { return !!storageGet(key); } catch(e){ return false; }
      }
      function renderOperationalHealth(){
        var userId=currentUserId();
        var summary='화면 '+releaseVersionLine()+' · Supabase 초고속 저장 · 실시간 푸시 알림';
        var details=[];
        if(state.lastSyncAt) details.push('마지막 동기화 '+formatOperationalTime(state.lastSyncAt));
        else details.push('아직 동기화 확인 전');
        if(state.lastSyncError) details.push('마지막 확인 실패: '+state.lastSyncError);
        var drafts=[];
        var waiting=userId&&queueStatusLabel();
        if(waiting)details.push(waiting);
        if(userId&&scopedDraftKeys(userId).some(function(key){return key!==outboxKey()&&key!==careQueueKey();})) drafts.push('댓글·일정·건강·돌봄 등 기기 초안');
        if(userId&&hasLocalDraft(draftKey(userId))) drafts.push('작성 중 기록');
        if(userId&&hasLocalDraft(checkinDraftKey(userId))) drafts.push('오늘 한 줄');
        if(state.pendingRestored||state.images.length||state.saveAttempt) drafts.push('사진 포함 임시저장');
        if(drafts.length||!waiting)details.push(drafts.length?('이 기기에 보관 중: '+drafts.join(' · ')):'보관 중인 임시저장 없음');
        var backupAt=userId?Number(storageGet(backupStatusKey(userId))||0):0;
        text(el('backupStatus'),backupAt?('이 기기에서 마지막 데이터 내보내기: '+formatOperationalTime(backupAt)):'이 기기에서 아직 데이터를 내보낸 적 없어');
        text(el('healthText'),summary);
        text(el('healthDetail'),details.join('\n'));
      }

      function clearLogoutReadCache(dropQueueOwner){
        // 캐시와 별개로 전송 대기 사진은 명시적으로 삭제를 선택했을 때만 계정 키로 찾는다.
        // 전송 요청 UUID에는 밑줄이 없으므로 비슷한 다른 계정의 접두사를 구분할 수 있다.
        var prefix=dropQueueOwner?'ilkong_outbox_v681_'+dropQueueOwner+'_':'';
        return Promise.all([
          state.imagePersistChain.catch(function(){}),
          state.homeSnapshotPersistChain.catch(function(){}),
          state.pendingPersistChain.catch(function(){})
        ]).then(function(){
          return openDb().then(function(db){
            return new Promise(function(resolve,reject){
              var tx=db.transaction(DB_STORE,'readwrite');
              var cursor=tx.objectStore(DB_STORE).openCursor();
              cursor.onsuccess=function(){
                var item=cursor.result;
                if(!item) return;
                var key=String(item.key||'');
                if(key===IMAGE_CACHE_INDEX_KEY||key.indexOf(IMAGE_CACHE_PREFIX)===0||key.indexOf('ilkong_home_snapshot_')===0) item.delete();
                else if(prefix&&key.indexOf(prefix)===0&&key.lastIndexOf('_')===prefix.length-1)item.delete();
                item.continue();
              };
              tx.oncomplete=function(){ db.close(); resolve(true); };
              tx.onerror=function(){ db.close(); reject(tx.error||new Error('기기 캐시를 지우지 못했어.')); };
              tx.onabort=function(){ db.close(); reject(tx.error||new Error('기기 캐시 정리가 중단됐어.')); };
            });
          });
        });
      }

      function clearLogoutNativeCache(){
        state.nativeCacheCleanupWarning=false;
        if(!window.IlkongDisk) return;
        if(typeof window.IlkongDisk.clearImages!=='function'){
          // 구버전 APK는 이미 저장된 네이티브 사진 파일을 삭제할 API가 없다.
          state.nativeCacheCleanupWarning=true;
          return;
        }
        try{
          if(window.IlkongDisk.clearImages()!==true) state.nativeCacheCleanupWarning=true;
        }catch(error){ state.nativeCacheCleanupWarning=true; }
      }

      function logout(){
        if(state.pushBusy||Object.values(state.engagementBusy||{}).some(Boolean)||tripBusy){toast('저장 결과를 확인하고 로그아웃해 줘.');return;}
        if(state.logoutBusy||!state.session) return Promise.resolve(false);
        if(state.checkinBusy||(state.labor&&state.labor.saving)||state.careFlush){
          toast('저장이 끝난 뒤 로그아웃해 줘.');return Promise.resolve(false);
        }
        if(typeof capsuleBusy!=='undefined'&&capsuleBusy)return Promise.resolve(false);
        if(typeof planEditor!=='undefined'&&(planEditor.busy||(planEditor.dirty&&!rememberPlan()))){
          toast('출산 계획서 저장 상태를 먼저 확인해 줘.');return Promise.resolve(false);
        }
        if(state.careFlush||state.offlineFlushBusy||state.checkinBusy){
          toast('전송 중이야. 끝난 뒤 로그아웃해 줘.');return Promise.resolve(false);
        }
        if(state.saving||state.composerClosing||state.composerMode==='edit'){
          toast('작성·수정 중인 기록을 마무리하고 로그아웃해 줘.');
          return Promise.resolve(false);
        }
        if(!confirm('이 기기에서 로그아웃할까? 웹 저장소에 내려받은 기록과 사진 캐시는 정리할게.')) return Promise.resolve(false);
        var oldUser=currentUserId(), keepDrafts=true;
        state.logoutBusy=true;
        return state.pendingPersistChain.catch(function(){}).then(function(){
          return idbGet(pendingSaveKey(oldUser));
        }).then(function(pending){
          if(currentUserId()!==oldUser) return false;
          var activeDraft=!!(state.pendingCleanup629||String(el('postTitle').value||'').trim()||String(el('postBody').value||'').trim()||state.selectedMood||state.images.length||state.saveAttempt);
          var hasDraft=logoutDraftKeys(oldUser).length>0||activeDraft||!!pending||hasLocalDraft(draftKey(oldUser))||hasLocalDraft(checkinDraftKey(oldUser));
          if(hasDraft&&!confirm('전송 대기 목록과 글·사진·한 줄·우리의 한 달·건강·검진·출산 계획서·준비물·상담·할 일·편지·진통·육아 초안을 이 기기에 보관할까? 같은 계정으로 다시 로그인하면 복구할 수 있지만, 공유 기기에서는 남아 있어.\n\n[확인] 보관하고 로그아웃 / [취소] 다른 선택')){
            if(!confirm('초안을 이 기기에서 삭제하고 로그아웃할까? 삭제하면 글과 첨부 사진을 복구할 수 없어.\n\n[확인] 초안 삭제 / [취소] 로그아웃 취소')) return false;
            keepDrafts=false;
          }
          if(!keepDrafts) return true;
          if(state.images.some(function(item){return !item.dataUrl;})){
            toast('보관할 수 없는 사진이 있어. 사진 처리가 끝나거나 실패한 사진을 다시 선택한 뒤 로그아웃해 줘.');
            return false;
          }
          var storedText=true;
          if(activeDraft) storedText=flushDraftSave();
          var hasActivePhotos=!!(state.images.length||state.saveAttempt||state.pendingCleanup629);
          return (hasActivePhotos&&storedText?persistPendingSave('logout'):Promise.resolve(true)).then(function(storedPhotos){
            if((activeDraft&&!storedText)||(hasActivePhotos&&!storedPhotos)){
              toast('초안을 기기에 보관하지 못했어. 로그아웃을 취소했어.');
              return false;
            }
            return true;
          });
        }).then(function(prepared){
          if(!prepared||currentUserId()!==oldUser) return false;
          return clearLogoutReadCache(keepDrafts?'':oldUser).then(function(){
            clearLogoutNativeCache();
            if(keepDrafts) return true;
            return idbRemove(pendingSaveKey(oldUser)).then(function(){
              storageRemove(draftKey(oldUser));
              storageRemove(checkinDraftKey(oldUser));
              logoutDraftKeys(oldUser).forEach(storageRemove);
              if(logoutDraftKeys(oldUser).length||hasLocalDraft(draftKey(oldUser))||hasLocalDraft(checkinDraftKey(oldUser)))throw new Error('기기 초안 삭제 실패');
              return true;
            });
          }).then(function(){
            // 서버 세션도 폐기를 시도한다. 네트워크가 끊겨도 기기 로그아웃은 진행하되 경고한다.
            var oldSession=state.session;
            if(!oldSession||oldSession.supabase!==true) return true;
            return supabaseRequest({op:'logout',token:String(oldSession.token)},8000)
              .then(function(){ return true; }).catch(function(){ return false; });
          }).then(function(serverRevoked){
            return clearSession().then(function(){
              stopAutoRefresh(); resetAppStateForLogout(); hide(el('appPage')); show(el('loginPage'));
              var message=keepDrafts?'로그아웃했어. 초안은 같은 계정으로 다시 로그인하면 이어 쓸 수 있어.':'로그아웃했어. 이 기기의 초안과 기록 캐시를 정리했어.';
              if(!serverRevoked) message+=' 서버 세션 폐기를 확인하지 못했어. 보안을 위해 필요하면 PIN을 변경해 줘.';
              if(state.nativeCacheCleanupWarning) message+=' 구형 안드로이드 앱의 사진 디스크 캐시는 지우지 못했을 수 있어. 앱 업데이트 뒤 재로그인·로그아웃하거나 앱 데이터를 정리해 줘.';
              setLoginStatus(message);
              return true;
            });
          });
        }).catch(function(error){
          toast('기기 자료를 안전하게 정리하지 못해 로그아웃을 중단했어: '+errorMessage(error));
          return false;
        }).then(function(done){ state.logoutBusy=false; return done; });
      }

      function resetAppStateForLogout(){
        exportBusy=false;
        el('exportData').disabled=false;
        text(el('exportStatus'),'');
        if(typeof resetWhatsNew633==='function')resetWhatsNew633();
        if(typeof resetPastPhotos==='function')resetPastPhotos();
        if(typeof resetOutbox==='function')resetOutbox();
        resetConversations();
        state.pushIssue='';pushBusy(false);
        if(typeof resetPush631==='function')resetPush631();
        state.loginAttemptGeneration++;
        state.loginBusy=false;
        resetFamilyInterface();state.lastGuide=null;
        state.followingReaction='';
        if(el('reactionPicker').open) el('reactionPicker').close();
        el('reactionChoices').replaceChildren();el('beanStage').replaceChildren();text(el('reactionContext'),'');
        state.composerClosing=false;
        state.editStartGeneration=null;
        if(el('composerExit')&&el('composerExit').open) el('composerExit').close();
        cancelDraftSave(true);
        if(state.searchApplyTimer){ clearTimeout(state.searchApplyTimer); state.searchApplyTimer=null; }
        state.searchApplyPending=false;
        if(state.pendingFeedRenderTimer){ clearTimeout(state.pendingFeedRenderTimer); state.pendingFeedRenderTimer=null; }
        state.pendingFeedRender=null;
        if(state.compositionTarget) state.compositionTarget.__ilkongImeComposing=false;
        clearCompositionWatchdog();
        state.imeComposing=false;
        state.commentComposing=false;
        state.compositionTarget=null;
        state.compositionSerial++;
        state.homeApplyGeneration++;
        state.pagedFeeds={};
        state.questionAnswerBusy=false;
        state.checkupBusy=false;
        state.checkupEdit=null;state.checkupSuggestion='';
        el('checkupDateInput').value='';text(el('checkupStatus'),'');text(el('checkupSuggestText'),'');
        hide(el('checkupNotes'));
        if(typeof resetHealthContext==='function'){
          resetHealthContext();resetPlanEditor();
          hide(el('healthSheet'));hide(el('birthPlanSheet'));
          el('familyDrafts').open=false;
          ['familyChanges','familyDraftList','healthBpList','healthSupplements','answerPrompt'].forEach(function(id){el(id).replaceChildren();});
          el('answerBody').value='';state.answerPrompt='';
        }
        if(typeof resetNoteContext==='function') resetNoteContext();
        if(typeof resetPreparationContext==='function') resetPreparationContext();
        ['checkupSave','checkupClear','checkupDateInput'].forEach(function(id){if(el(id))el(id).disabled=false;});
        hide(el('settings'));
        hide(el('composer'));
        hide(el('checkin'));hide(el('write645'));
        hide(el('toast'));
        hide(el('laborTimer'));
        stopLaborTimer();
        state.labor=null;
        resetNursery();state.homeSummaryChecklistError=false;state.checklistSerial=(state.checklistSerial||0)+1;
        hide(el('feedMore'));
        var extras=el('homeExtras');
        if(extras&&extras.parentNode===el('feed'))el('homeUpdates').appendChild(extras);
        el('feed').innerHTML='';
        text(el('feedStatus'),'최신 기록을 불러오는 중이야…');
        show(el('feedStatus'));
        if(state.imageObserver) state.imageObserver.disconnect();
        state.home=null;
        state.homeDateKey=''; state.homeFromSnapshot=false; state.dateRefreshNeeded=false;
        hide(el('dateFreshness'));
        state.queuedView=null; state.recordsStale=false; hide(el('recordsFresh'));
        state.offlineQueued=false; state.offlineFlushBusy=false; state.homeRecordPublished='';
        clearTimeout(state.offlineFlushTimer); state.offlineFlushTimer=null;
        hide(el('offlineBanner')); hide(el('homeRecordStatus'));
        state.homeSummaryChecklist=[];
        state.homeSummaryChecklistAt=0;
        state.homeSummaryChecklistLoading=false;
        state.checkinWish=''; state.checkinMood=''; state.checkinCondition=''; state.checkinAttempt=null; state.checkinBusy=false; state.recordView='list';
        state.lastSyncAt=0; state.lastSyncError='';
        state.revision='';
        state.homeFingerprint='';
        state.images=[];
        state.openComments={};
        state.commentDrafts={};
        state.replyTargets={}; state.commentOperations={};
        state.engagementBusy={};state.favoriteBusy={};
        state.pendingEngagementUpdates={};
        state.hasMore=false;
        state.nextOffset=0;
        state.loadingMore=false; state.loadingAll=false; state.loadingAllPromise=null; state.loadedCount=PAGE_SIZE;
        state.refreshing=false;
        state.refreshPromise=null;
        state.checkingUpdates=false;
        state.imageCache={};
        state.imageCacheOrder=[];
        state.imageInFlight={};
        state.imagePersistentReads={};
        state.imagePersistentKnown={};
        state.imagePersistChain=Promise.resolve();
        state.imageLoadQueue=[];
        state.imageLoadActive=0;
        state.imageLoadSerial=0;
        state.imageBatchSupport=null;
        state.imageDataApiName='';
        Object.keys(state.imageFallbackTimers||{}).forEach(function(key){ clearTimeout(state.imageFallbackTimers[key]); });
        state.imageFallbackTimers={};
        state.imageObserver=null;
        state.selectedUser='';
        state.dialogReturnFocus=null; state.composerMode='create'; state.editingPostId=''; state.editAttempt=null; state.composerBackup=null; state.searchQuery=''; state.viewFilter='ALL'; state.monthFilter=''; state.activeTab=''; state.tabViews={}; hide(el('recoveryBanner')); closePhotoViewer();
        el('searchInput').value=''; el('viewFilter').value='ALL'; el('monthFilter').value='';
        state.catFilter=''; state.rangeFrom=''; state.rangeTo=''; state.recordSegment='ALL';
        state.recordFavorite=state.recordTrip=false;state.recordFilterDraft=null;
        delete el('libraryActiveFilters').dataset.labels;el('toggleLibraryFilters').setAttribute('aria-label','검색 필터');
        el('rangeFrom').value=''; el('rangeTo').value=''; el('libraryPeriodType').value='all';
        hide(el('monthFilterField')); hide(el('rangeFilterFields')); hide(el('libraryFilterPanel')); hide(el('libraryActiveFilters')); hide(el('rangeWarning'));
        text(el('libraryActiveFilters'),''); text(el('rangeWarning'),''); text(el('toggleLibraryFilters'),'필터');
        el('toggleLibraryFilters').setAttribute('aria-expanded','false');
        el('rangeFrom').removeAttribute('aria-invalid'); el('rangeTo').removeAttribute('aria-invalid');
        el('favoriteShortcuts').innerHTML=''; el('shortcutChoices').innerHTML='';
        resetComposerView();
        el('pin').value='';
        var buttons=document.querySelectorAll('.user-btn');
        for(var i=0;i<buttons.length;i++){ buttons[i].classList.remove('active'); buttons[i].setAttribute('aria-pressed','false'); }
      }


      function loadBackupProof(){
        if(!state.session)return;
        var token=state.session.token,root=el('restoreStatus');
        text(root,'검증 기록을 확인하는 중…');
        callApi('apiGetHealthLogsV470',[token,'backupProof'],16000).then(unwrap).then(function(data){
          if(!state.session||state.session.token!==token)return;
          var p=data.proof||{};
          var restored=!!(p.backupAt&&p.restoredAt&&p.databaseVerified===true&&p.referencesVerified===true&&p.hashesVerified===true&&
            Number.isInteger(p.originals)&&p.originals>0&&p.originals===p.restoredOriginals&&Number.isInteger(p.thumbnails)&&p.thumbnails>=0&&p.thumbnails===p.restoredThumbnails);
          text(root,'전체 백업 · '+(p.backupAt||'확인 전')+'\n독립 복원 · '+(restored?p.restoredAt:'확인 전')+
            '\n원본·썸네일 검증 · '+(restored?p.originals+'개 / '+p.thumbnails+'개':'확인 전'));
        }).catch(function(){if(state.session&&state.session.token===token)text(root,'검증 결과를 불러오지 못했어. 다시 시도해 줘.');});
      }
