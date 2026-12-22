      // 검진 일정과 질문·결과를 한 화면에서 이어 쓴다.
      var noteState={owner:'',busy:false,loading:false,loaded:false,seq:0,editingId:'',attempt:null,notes:[],baseline:'',date:'',error:'',version:undefined,conflict:false};
      function noteFormData(){
        return {checkupDate:el('noteDate').value,questions:el('noteQuestions').value,result:el('noteResult').value,weight:el('noteWeight').value,bloodPressure:el('noteBp').value,babySize:el('noteBabySize').value};
      }
      function noteDraftKey(date){
        return 'ilkong_checkup_draft_'+currentUserId()+'_'+date;
      }
      function storeNoteDraft(){
        var data=noteFormData();
        if(!state.session||!isFinite(calendarDay(data.checkupDate))) return;
        var key=noteDraftKey(data.checkupDate);
        if(!noteFormDirty()){ storageRemove(key); return; }
        if(!storageSet(key,JSON.stringify({data:data,baseline:noteState.baseline,id:noteState.editingId,version:noteState.version,attempt:noteState.attempt}))){
          noteState.error='이 기기에 초안을 보관하지 못했어. 화면을 닫기 전에 저장해 줘.';return false;
        }
        return true;
      }
      function restoreNoteDraft(date){
        if(!state.session||!isFinite(calendarDay(date))) return;
        var draft;
        try{draft=JSON.parse(storageGet(noteDraftKey(date))||'null');}catch(error){return;}
        if(!draft||!draft.data||!draft.baseline) return;
        var latest=noteForDate(date);
        fillNoteForm(draft.data,date);
        noteState.editingId=draft.id||'';
        noteState.version=draft.version;
        noteState.baseline=draft.baseline;
        noteState.attempt=draft.attempt||null;
        noteState.conflict=(latest&&latest.id||'')!==noteState.editingId||!!(latest&&latest.version!==noteState.version);
        renderNoteFormState('이 기기에 보관한 미저장 노트를 불러왔어.');
      }
      function compareCheckupDraft(){
        if(!noteState.conflict||noteState.loading||noteState.busy) return;
        var data=noteFormData(), base=JSON.parse(noteState.baseline), id=noteState.editingId;
        return loadCheckupNotes().then(function(ok){
          if(!ok||!noteState.conflict) return;
          var latest=id?noteState.notes.find(function(item){return item.id===id;}):noteForDate(data.checkupDate);
          if(!latest){noteState.orphan=true;renderNoteFormState('다른 기기에서 지운 노트야. 입력은 이 기기에 보관했어.');return;}
          var fields={questions:'물어볼 것',result:'검진 결과',weight:'체중',bloodPressure:'혈압',babySize:'아기 크기'};
          var overlap=Object.keys(fields).filter(function(key){
            return data[key]!==base[key]&&String(latest[key]||'')!==base[key]&&String(latest[key]||'')!==data[key];
          });
          if(overlap.length&&!confirm(overlap.map(function(key){
            return fields[key]+'\n현재 저장된 내용: '+(latest[key]||'비어 있음')+'\n내 입력: '+(data[key]||'비어 있음');
          }).join('\n\n')+'\n\n겹치는 칸에 내 입력을 유지할까? 취소하면 미저장 상태로 돌아가.'))return;
          var merged=Object.assign({},latest);
          Object.keys(fields).forEach(function(key){if(data[key]!==base[key]) merged[key]=data[key];});
          fillNoteForm(latest);
          var baseline=noteState.baseline;
          fillNoteForm(merged);
          noteState.baseline=baseline;
          storeNoteDraft();
          renderNoteFormState('최신 내용과 합쳤어. 확인하고 저장해 줘.');
        });
      }
      function rescueNoteDraft(){
        if(!noteState.orphan||noteState.busy||noteState.loading||!state.session)return;
        var mine=noteFormData();
        if(!confirm('삭제된 원본은 그대로 두고 이 내용으로 새 노트를 만들까?'))return;
        fillNoteForm(null,mine.checkupDate);
        var base=noteState.baseline;
        fillNoteForm(mine);noteState.baseline=base;noteState.error='';
        storeNoteDraft();renderNoteFormState('새 노트로 복사했어. 내용을 확인하고 저장해 줘.');
      }
      function discardNoteDraft(){
        if(noteState.busy||noteState.loading||!state.session||!confirm('이 기기의 미저장 내용만 버릴까?'))return;
        var date=el('noteDate').value;
        storageRemove(noteDraftKey(date));fillNoteForm(noteForDate(date),date);noteState.error='';renderNoteFormState();
      }
      function copyNoteText(){
        var data=noteFormData();
        var value=Object.keys(data).map(function(k){return data[k];}).filter(Boolean).join('\n');
        if(navigator.clipboard)navigator.clipboard.writeText(value).then(function(){toast('노트 내용을 복사했어.');}).catch(function(){prompt('내용을 선택해서 복사해 줘.',value);});
        else prompt('내용을 선택해서 복사해 줘.',value);
      }
      function noteFormDirty(){
        return JSON.stringify(noteFormData())!==noteState.baseline;
      }
      function fillNoteForm(note,date){
        note=note||{};
        noteState.editingId=note.id||''; noteState.version=note.version; noteState.conflict=false; noteState.orphan=false; noteState.attempt=null;
        el('noteDate').value=note.checkupDate||date||'';
        el('noteQuestions').value=note.questions||''; el('noteResult').value=note.result||'';
        el('noteWeight').value=note.weight||''; el('noteBp').value=note.bloodPressure||''; el('noteBabySize').value=note.babySize||'';
        noteState.date=el('noteDate').value; noteState.baseline=JSON.stringify(noteFormData());
        el('noteResultDetails').open=!!(note.result||note.weight||note.bloodPressure||note.babySize);
      }
      function resetNoteContext(){
        var token=state.session&&state.session.token||'';
        if(noteState.owner===token) return;
        noteState.carryDate='';noteState.questionsOpen=false;noteState.requestedDate='';noteState.owner=token; noteState.seq++; noteState.notes=[]; noteState.busy=false; noteState.loading=false; noteState.loaded=false; noteState.error='';
        fillNoteForm(null,''); renderNoteList(null);
        text(el('noteScheduleStatus'),''); el('noteScheduleDate').value='';
        el('noteHistory').open=false;
      }
      function noteForDate(date){
        return noteState.notes.filter(function(note){return note.checkupDate===date;}).sort(function(a,b){return String(b.updatedAt||'').localeCompare(String(a.updatedAt||''));})[0]||null;
      }
      function openCheckupNotes(targetDate){
        if(!state.session) return;
        resetNoteContext(); openOverlaySheet('checkupNotes');
        var pregnancy=state.home&&state.home.app&&state.home.app.pregnancy||{};
        var date=pregnancy.valid!==false&&pregnancy.checkupDate||'';
        noteState.scheduleBase=date;noteState.scheduleFailed=false;el('noteScheduleDate').value=date;
        text(el('noteScheduleStatus'),date?'다음 검진 · '+formatKoreanDate(date):'예정된 검진이 없어. 날짜를 정해두면 홈에서도 볼 수 있어.');
        if(typeof targetDate==='string'&&isFinite(calendarDay(targetDate))){
          if(noteState.busy)return;
          if(noteFormDirty()&&el('noteDate').value!==targetDate){
            storeNoteDraft();
            if(!el('noteDate').value||noteState.error){renderNoteFormState('현재 노트를 저장하거나 초안을 정리한 뒤 이동해 줘.');return;}
          }else if(noteFormDirty()){loadCheckupNotes();return;}
          fillNoteForm(noteForDate(targetDate),targetDate);
          noteState.requestedDate=targetDate;
        }else if(!el('noteDate').value) fillNoteForm(null,date||today());
        hide(el('weightChartBox')); loadCheckupNotes();
      }
      function renderNoteFormState(message){
        var rescue=el('noteRescue');
        if(rescue)rescue.classList.toggle('hidden',!noteState.orphan);
        if(el('discardNoteDraft'))el('discardNoteDraft').classList.toggle('hidden',!noteFormDirty()&&!noteState.conflict);
        var compare=el('compareCheckupNote');if(compare)compare.classList.toggle('hidden',!noteState.conflict);
        var locked=noteState.busy||noteState.loading||!noteState.loaded||state.checkupBusy;
        ['noteDate','noteQuestions','noteResult','noteWeight','noteBp','noteBabySize','newCheckupNote','saveCheckupNote','saveCheckupNoteBottom'].forEach(function(id){el(id).disabled=locked;});
        var status=message||(noteState.orphan?'다른 기기에서 원본을 지웠어. 새 노트로 복사하거나 초안을 정리해 줘.':'')||noteState.error||(noteState.busy?'저장하는 중…':noteState.loading?'기존 노트를 확인하는 중…':noteFormDirty()?'아직 저장하지 않은 내용이 있어.':noteState.editingId?'저장된 노트를 이어 쓰는 중이야.':'질문을 먼저 저장하고 검진 후 결과를 덧붙여봐.');
        text(el('noteStatus'),status);
        if(typeof renderNoteProgress==='function')renderNoteProgress();
        if(typeof renderNoteActions==='function')renderNoteActions(locked);
        var label=noteState.busy?'저장 중…':noteState.editingId?'수정 저장':'노트 저장';
        text(el('saveCheckupNote'),label);text(el('saveCheckupNoteBottom'),(el('noteDate').value?el('noteDate').value+' · ':'')+label);
        if(noteState.conflict){el('saveCheckupNote').disabled=true;el('saveCheckupNoteBottom').disabled=true;}
        el('retryCheckupNotes').classList.toggle('hidden',!noteState.error||noteState.loaded);
        text(el('noteHistoryCount'),noteState.loaded?'지난 노트 '+noteState.notes.length+'개':'지난 노트');
        el('noteScheduleSave').disabled=!!(state.checkupBusy||noteState.busy||noteState.loading);
        el('noteScheduleDate').disabled=!!(state.checkupBusy||noteState.busy||noteState.loading);
        Array.prototype.forEach.call(el('noteList').querySelectorAll('button'),function(button){button.disabled=locked;});
      }
      function changeNoteDate(){
        if(noteState.busy||noteState.loading||!noteState.loaded||state.checkupBusy) return;
        var date=el('noteDate').value, previous=noteState.date;
        el('noteDate').value=previous;
        if(noteFormDirty()&&!confirm('작성 중인 노트를 저장하지 않고 다른 날짜를 볼까?')) return;
        fillNoteForm(noteForDate(date),date); noteState.error=''; restoreNoteDraft(date); renderNoteFormState();
      }
      function newCheckupNote(){
        if(noteState.busy||noteState.loading||!noteState.loaded||state.checkupBusy) return;
        if(noteFormDirty()&&!confirm('작성 중인 노트를 저장하지 않고 새 날짜를 고를까?')) return;
        fillNoteForm(null,'');noteState.error='';renderNoteFormState();el('noteDate').focus();
      }
      function loadCheckupNotes(){
        if(!state.session||noteState.busy||state.checkupBusy) return Promise.resolve(false);
        var token=state.session.token,seq=++noteState.seq,hadLoaded=noteState.loaded,scheduleInput=el('noteScheduleDate').value;
        noteState.loading=true;noteState.error='';renderNoteFormState();
        return callApi('apiGetCheckupNotesV310',[token],20000).then(unwrap).then(function(data){
          if(!state.session||state.session.token!==token||noteState.owner!==token||seq!==noteState.seq) return false;
          noteState.notes=data&&data.notes||[];noteState.loaded=true;noteState.loading=false;
          var date=el('noteDate').value;
          if(!noteFormDirty()){
            if(noteState.requestedDate){date=noteState.requestedDate;noteState.requestedDate='';}
            else if(!hadLoaded&&!noteState.editingId&&data&&data.nextCheckupDate&&data.nextCheckupDate>=today()) date=data.nextCheckupDate;
            var current=noteState.editingId?noteState.notes.filter(function(note){return note.id===noteState.editingId;})[0]:noteForDate(date);
            fillNoteForm(current,date);
            if(typeof storageGet==='function') restoreNoteDraft(date);
          }
          if(!state.checkupBusy&&el('noteScheduleDate').value===scheduleInput){
            var next=data&&data.nextCheckupDate>=today()?data.nextCheckupDate:'';
            noteState.scheduleBase=next;el('noteScheduleDate').value=next;
            text(el('noteScheduleStatus'),next?'다음 검진 · '+formatKoreanDate(next):'예정된 검진이 없어. 날짜를 정해두면 홈에서도 볼 수 있어.');
          }
          renderNoteList(noteState.notes);renderWeightChart(noteState.notes);renderNoteFormState();return true;
        }).catch(function(error){
          if(!state.session||state.session.token!==token||noteState.owner!==token||seq!==noteState.seq) return false;
          noteState.loading=false;noteState.error='노트를 불러오지 못했어: '+errorMessage(error);renderNoteFormState();return false;
        });
      }
      function saveNoteSchedule(){
        if(state.checkupBusy||noteState.busy||noteState.loading||!state.session) return;
        var date=el('noteScheduleDate').value;
        if(!date||date<today()){toast('오늘 이후의 검진 날짜를 골라 줘.');return;}
        var token=state.session.token;
        var pending=setCheckupAction(date);renderNoteFormState();
        return pending.then(function(saved){
          if(!state.session||state.session.token!==token) return;
          noteState.scheduleFailed=!saved;if(saved)noteState.scheduleBase=date;
          text(el('noteScheduleStatus'),saved?'다음 검진 · '+formatKoreanDate(date):'일정을 저장하지 못했어. 다시 시도해 줘.');
          if(saved&&!noteState.busy&&!noteState.loading&&!noteFormDirty()){
            fillNoteForm(noteForDate(date),date);
            if(typeof storageGet==='function')restoreNoteDraft(date);
          }
          renderNoteFormState();
        });
      }
      function renderNoteList(notes){
        var list=el('noteList');list.innerHTML='';
        if(notes===null){list.innerHTML='<div class="comment-empty">지난 검진노트를 불러오는 중…</div>';return;}
        if(!notes.length){list.innerHTML='<div class="comment-empty">저장한 노트가 여기에 모여. 질문만 먼저 남겨도 좋아 🏥</div>';return;}
        notes.forEach(function(note){
          var item=document.createElement('div');item.className='note-item';
          var parts=[];
          if(note.weight)parts.push('⚖️ '+note.weight);if(note.bloodPressure)parts.push('🩺 '+note.bloodPressure);if(note.babySize)parts.push('👶 '+note.babySize);
          var html='<h4>🏥 '+escapeHtml(note.checkupDate)+'</h4>';
          if(parts.length)html+='<div>'+escapeHtml(parts.join(' · '))+'</div>';
          if(note.questions)html+='<div style="margin-top:5px"><strong>물어볼 것</strong><div class="comment-text">'+escapeHtml(note.questions)+'</div></div>';
          if(note.result)html+='<div style="margin-top:5px"><strong>결과 메모</strong><div class="comment-text">'+escapeHtml(note.result)+'</div></div>';
          item.innerHTML=html;
          var actions=document.createElement('div');actions.className='note-actions';
          var edit=document.createElement('button');edit.type='button';edit.textContent='이어서 쓰기';
          edit.addEventListener('click',function(){
            if(noteState.busy||noteState.loading) return;
            if(noteFormDirty()&&!confirm('작성 중인 노트를 저장하지 않고 이 노트를 열까?'))return;
            fillNoteForm(note);noteState.error='';restoreNoteDraft(note.checkupDate);renderNoteFormState();
            var sheet=el('checkupNotes').querySelector('.sheet');if(sheet)sheet.scrollTop=0;el('noteQuestions').focus();
          });
          var del=document.createElement('button');del.type='button';del.textContent='삭제';
          del.addEventListener('click',function(){ deleteCheckupNote(note); });
          actions.appendChild(edit);actions.appendChild(del);item.appendChild(actions);list.appendChild(item);
        });
      }
      function deleteCheckupNote(note){
        if(!state.session||noteState.busy||noteState.loading||state.checkupBusy) return;
        if(!confirm(note.checkupDate+' 검진노트를 지울까?'))return;
        var token=state.session.token;noteState.busy=true;noteState.error='';renderNoteFormState('지우는 중…');
        return callApi('apiDeleteCheckupNoteV310',[token,note.id,note.version,uuid()],16000).then(unwrap).then(function(){
          if(!state.session||state.session.token!==token||noteState.owner!==token)return;
          noteState.notes=noteState.notes.filter(function(item){return item.id!==note.id;});
          if(noteState.editingId===note.id)fillNoteForm(null,note.checkupDate);
          noteState.busy=false;renderNoteList(noteState.notes);renderWeightChart(noteState.notes);renderNoteFormState('노트를 지웠어.');
        }).catch(function(error){
          if(!state.session||state.session.token!==token||noteState.owner!==token)return;
          noteState.busy=false;noteState.error='지우지 못했어: '+errorMessage(error);renderNoteFormState();
          if(error&&error.code==='CONFLICT')return loadCheckupNotes();
        });
      }
      function saveCheckupNoteAction(){
        if(noteState.busy||noteState.loading||!noteState.loaded||state.checkupBusy||!state.session||noteState.conflict) return Promise.resolve(false);
        var payload=noteFormData();Object.keys(payload).forEach(function(key){payload[key]=String(payload[key]||'').trim();});
        payload.noteId=noteState.editingId;
        if(payload.noteId) payload.version=noteState.version;
        if(!payload.checkupDate){toast('검진 날짜를 먼저 골라 줘.');return Promise.resolve(false);}
        var signature=JSON.stringify(payload);
        if(!noteState.attempt||noteState.attempt.signature!==signature)noteState.attempt={signature:signature,id:uuid()};
        if(typeof storageSet==='function') storeNoteDraft();
        var token=state.session.token;noteState.busy=true;noteState.error='';renderNoteFormState();
        return callApi('apiSaveCheckupNoteV310',[token,payload,noteState.attempt.id],20000).then(unwrap).then(function(data){
          if(!state.session||state.session.token!==token||noteState.owner!==token)return false;
          var note=Object.assign({},payload,{id:data&&data.noteId||payload.noteId,version:data&&data.version,updatedAt:data&&data.version||new Date().toISOString()});
          if(!note.id)throw new Error('저장 결과를 확인하지 못했어. 다시 저장해 줘.');
          noteState.notes=noteState.notes.filter(function(item){return item.id!==note.id;});noteState.notes.push(note);
          noteState.notes.sort(function(a,b){return b.checkupDate.localeCompare(a.checkupDate);});
          if(typeof storageRemove==='function') storageRemove(noteDraftKey(note.checkupDate));
          fillNoteForm(note);noteState.busy=false;renderNoteList(noteState.notes);renderWeightChart(noteState.notes);renderNoteFormState('저장됨 ✓ · 검진 후 결과도 이 노트에 이어서 적어봐.');
          toast('검진노트를 저장했어 🏥');return true;
        }).catch(function(error){
          if(!state.session||state.session.token!==token||noteState.owner!==token)return false;
          noteState.busy=false;noteState.conflict=!!(error&&error.code==='CONFLICT');noteState.error='저장하지 못했어. 입력은 그대로 있어: '+errorMessage(error);renderNoteFormState();return false;
        });
      }
