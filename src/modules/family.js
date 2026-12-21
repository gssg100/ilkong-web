      // Device drafts are scoped by signed-in family member, just like check-in notes.
      function familyDraftKey(kind){return 'ilkong_'+kind+'_draft_'+currentUserId();}
      function readFamilyDraft(kind){
        if(!currentUserId())return null;
        try{return JSON.parse(storageGet(familyDraftKey(kind))||'null');}catch(error){return null;}
      }
      function removeDeviceDraft(key){
        try{window.localStorage.removeItem(key);return true;}catch(error){return false;}
      }
      function rememberPlan(){
        if(!currentUserId()||!planEditor.dirty||!planEditor.draft)return false;
        var record={base:planEditor.base,draft:planEditor.draft,conflicts:(planEditor.conflicts||[]).map(function(f){return f.key;})};
        var ok=storageSet(familyDraftKey('plan'),JSON.stringify(record));
        text(el('planDraftHint'),ok?'이 기기에 임시 보관 중 · 저장하면 두 사람이 볼 수 있어.':'기기에 보관하지 못했어. 화면을 닫기 전에 저장해 줘.');
        return ok;
      }
      function recoverPlan(){
        var data=readFamilyDraft('plan');
        if(!data||!data.base||!data.draft||typeof data.draft!=='object'||Array.isArray(data.draft))return;
        planEditor.base=data.base;planEditor.draft=data.draft;planEditor.dirty=true;
        planEditor.conflicts=BIRTH_PLAN_QUESTIONS.concat([{key:'free',q:'그 밖에 남길 말'}]).filter(function(f){
          return Array.isArray(data.conflicts)&&data.conflicts.indexOf(f.key)>=0;
        });
      }
      function rememberLetter(){
        var value=el('capsuleBody').value;
        if(!currentUserId())return false;
        var ok=value?storageSet(familyDraftKey('letter'),JSON.stringify({body:value,requestId:state.letterAttempt||''})):removeDeviceDraft(familyDraftKey('letter'));
        text(el('letterDraftHint'),!ok?'기기에 보관하지 못했어. 내용을 확인해 줘.':value?'이 기기에 임시 보관 중 · 아직 봉인 전':'봉인 전에는 이 기기에만 초안으로 보관해.');
        return ok;
      }
      function recoverLetter(){
        var data=readFamilyDraft('letter');
        el('capsuleBody').value=data&&typeof data.body==='string'?data.body:'';
        state.letterAttempt=data&&validClientRequestId(data.requestId)?data.requestId:'';
        text(el('letterDraftHint'),state.letterAttempt?'전송 결과를 확인하지 못한 편지야. 그대로 다시 보내면 중복을 방지해.':el('capsuleBody').value?'이 기기에서 작성 중이던 편지를 불러왔어.':'봉인 전에는 이 기기에만 초안으로 보관해.');
      }
      function askDraftExit(id,title,keep,drop,finish){
        var dialog=el('draftExit'),owner=state.session&&state.session.token;
        if(dialog.open||!owner)return;
        text(el('draftExitTitle'),title+' 작성을 그만할까?');
        text(el('draftExitError'),'');
        function choose(action){
          if(!state.session||state.session.token!==owner||!dialog.open)return;
          if(!action()){
            text(el('draftExitError'),'기기 저장 공간을 확인하고 다시 시도해 줘. 작성 내용은 그대로 있어.');
            return;
          }
          dialog.close();
          if(finish)finish();else closeOverlaySheet(id);
          renderHomeRecord();
        }
        el('draftKeep').onclick=function(){choose(keep);};
        el('draftDrop').onclick=function(){choose(drop);};
        dialog.showModal();
      }
      function closeFamilyEditor(id){
        if(!state.session||state.logoutBusy)return;
        if(id==='nursery'){
          var care=state.nursery;
          if(care&&care.busy)return;
          if(care&&care.dirty)return askDraftExit(id,'육아 기록',rememberCare,function(){
            if(!removeDeviceDraft(nurseryKey()))return false;
            fillCare(care,null);renderFamilyActions(state.home&&state.home.app.pregnancy);return true;
          });
        }
        if(id==='healthSheet'){
          if(healthState.saving||healthState.profileSaving)return;
          if(healthState.profileEdited){
            var profile=healthState.profileBase||{};
            if((el('healthStartWeight').value!==String(profile.startWeight||'')||el('healthHeight').value!==String(profile.heightCm||''))&&
              !confirm('저장 전인 키와 몸무게 기준값 변경은 취소할까? 날짜별 건강 기록은 따로 관리돼.'))return;
            healthState.profileEdited=false;
            el('healthStartWeight').value=profile.startWeight||'';
            el('healthHeight').value=profile.heightCm||'';
          }
          var day=healthState.date;
          if(day&&healthState.drafts[day])return askDraftExit(id,day+' 건강 기록',function(){
            return storageSet('ilkong_health_drafts_'+currentUserId(),JSON.stringify(healthState.drafts));
          },function(){
            var copy=Object.assign({},healthState.drafts),key='ilkong_health_drafts_'+currentUserId();
            delete copy[day];
            if(!(Object.keys(copy).length?storageSet(key,JSON.stringify(copy)):removeDeviceDraft(key)))return false;
            healthState.drafts=copy;healthState.saveError='';fillHealthFormForDate();renderHealthAlert();return true;
          });
        }
        if(id==='checkupNotes'){
          if(noteState.busy||state.checkupBusy)return;
          if(el('noteScheduleDate').value!==(noteState.scheduleBase||'')&&!confirm('아직 저장하지 않은 검진 날짜 변경은 취소할까? 노트는 따로 관리돼.'))return;
          if(noteFormDirty()){
            var date=el('noteDate').value;
            return askDraftExit(id,'검진노트',function(){
              if(!date)return false;
              return storeNoteDraft()===true;
            },function(){
              if(date&&!removeDeviceDraft(noteDraftKey(date)))return false;
              fillNoteForm(noteForDate(date),date);noteState.error='';return true;
            });
          }
        }
        if(id==='birthPlanSheet'){
          if(planEditor.busy&&planEditor.ready){toast('저장이 끝나면 닫아 줘.');return;}
          if(planEditor.dirty)return askDraftExit(id,'출산 계획서',rememberPlan,function(){
            if(!removeDeviceDraft(familyDraftKey('plan')))return false;
            resetPlanEditor();return true;
          });
        }
        if(id==='capsule'){
          if(capsuleBusy)return;
          if(el('capsuleBody').value)return askDraftExit(id,'편지',rememberLetter,function(){
            if(!removeDeviceDraft(familyDraftKey('letter')))return false;
            el('capsuleBody').value='';state.letterAttempt='';return true;
          });
        }
        if(id==='checkin'){
          if(state.checkinBusy)return;
          if(state.checkinMood||state.checkinCondition||state.checkinWish||state.checkinAttempt||el('checkinNote').value.trim()){
            return askDraftExit(id,'오늘 한 줄',persistCheckinDraft,function(){
              if(!removeDeviceDraft(checkinDraftKey(currentUserId())))return false;
              restoreCheckinDraft();return true;
            });
          }
        }
        closeOverlaySheet(id);
      }
      function reviewLetter(){
        if(capsuleBusy||!state.session)return;
        var body=el('capsuleBody').value.trim(),info=state.letterInfo;
        if(!body){toast('편지 내용을 먼저 적어 줘.');return;}
        if(!info||!info.openDate){toast('개봉일을 먼저 확인해 줘.');loadCapsules();return;}
        text(el('letterDate'),info.opened?'이미 개봉일이 지났어. 보내면 두 사람이 바로 읽을 수 있어.':
          '개봉 예정일 '+info.openDate+' · '+(info.basis==='BIRTH'?'출생일':'예정일')+' 기준이야. 날짜 설정에 따라 바뀔 수 있어.');
        text(el('letterPreview'),body);
        text(el('letterConfirm'),info.opened?'지금 공유하기':'확인하고 봉인하기');
        el('letterReview').showModal();
      }
      function resetFamilyInterface(){
        ['draftExit','letterReview'].forEach(function(id){var dialog=el(id);if(dialog.open)dialog.close();});
        ['letterPreview','letterDate','capsuleOpenNote','capsuleList','capsuleStatus','careLastRows','careLastStatus','bookResult','bookStatus','bookEstimate','planDraftHint','letterDraftHint'].forEach(function(id){text(el(id),'');});
        ['capsuleBody','checkinNote','bookFrom','bookTo','pinCurrent','pinNew','pinNew2'].forEach(function(id){el(id).value='';});
        ['capsule','bookMaker','moreSheet','tripSheet','guidebook','lapseViewer','homeCareLast','libraryResetNow'].forEach(function(id){hide(el(id));});
        el('bookFrom').disabled=el('bookTo').disabled=el('capsuleBody').disabled=false;
        state.letterInfo=null;state.letterAttempt='';state.letterSeq=(state.letterSeq||0)+1;
        el('composerExit').querySelectorAll('button').forEach(function(b){b.disabled=false;});
        el('composerExit').removeAttribute('aria-busy');
        state.careHome=null;state.settingsGroup='';state.sheetReturn={};capsuleBusy=false;bookBusy=false;
        if(state.bookUrl){URL.revokeObjectURL(state.bookUrl);state.bookUrl='';}
      }
