      // 검진 일정과 질문·결과를 한 화면에서 이어 쓴다.
      var noteState={owner:'',busy:false,loading:false,loaded:false,seq:0,editingId:'',attempt:null,notes:[],baseline:'',date:'',error:'',version:undefined,conflict:false};
      function noteFormData(){
        var data={checkupDate:el('noteDate').value,questions:el('noteQuestions').value,result:el('noteResult').value,weight:el('noteWeight').value,bloodPressure:el('noteBp').value,babySize:el('noteBabySize').value};
        if(typeof readFetalForm==='function'&&el('fetalFields')){
          var raw=readFetalForm();if(raw)data.fetal=raw;
        }
        return data;
      }
      function noteDraftKey(date){
        return 'ilkong_checkup_draft_'+currentUserId()+'_'+date;
      }
      function storeNoteDraft(){
        var data=noteFormData();
        if(!state.session||noteState.owner!==state.session.token||!isFinite(calendarDay(data.checkupDate))) return;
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
        if(typeof fillFetalForm==='function')fillFetalForm(draft.data.fetal,!!latest&&latest.fetal===draft.data.fetal);
        noteState.attempt=draft.attempt||null;
        noteState.conflict=(latest&&latest.id||'')!==noteState.editingId||!!(latest&&latest.version!==noteState.version);
        renderNoteFormState('이 기기에 보관한 미저장 노트를 불러왔어.');
      }
      var NOTE_FIELDS={questions:'물어볼 것',result:'검진 결과',weight:'산모 몸무게',bloodPressure:'혈압',babySize:'아기 메모',fetal:'일콩이 측정값'};
      function noteFieldLabel(k,v){
        return k==='fetal'&&v&&typeof fetalFormText==='function'?fetalFormText(v):v;
      }
      // 기준(편집 시작)·최신(서버)·내 입력을 합친다. choices가 비어 있으면 그대로 저장해도 된다.
      function mergeNoteFields(base,latest,mine){
        var result={values:{},lines:{},choices:[]};
        Object.keys(NOTE_FIELDS).forEach(function(key){
          var was=String(base[key]||'').trim(),now=String(latest[key]||'').trim(),my=String(mine[key]||'').trim();
          if(key==='fetal'&&!was&&!now&&!my)return;
          if(key==='questions'||key==='result'){
            var parts=now===my||my===was?[now]:now===was?[my]:mergeLines(was,now,my);
            result.lines[key]=parts;
            parts.forEach(function(part,index){if(typeof part!=='string')result.choices.push({key:key,index:index,latest:part.latest,mine:part.mine,pick:'both'});});
          }else{
            result.values[key]=now===my||my===was?now:my;
            if(now!==my&&my!==was&&now!==was)result.choices.push({key:key,latest:now,mine:my,pick:key==='fetal'?'':'mine'});
          }
        });
        return result;
      }
      function mergedNoteValues(merged){
        var values=Object.assign({},merged.values),picks={questions:{},result:{}};
        merged.choices.forEach(function(choice){
          if(picks[choice.key])picks[choice.key][choice.index]=choice.pick;
          else values[choice.key]=choice.pick==='latest'?choice.latest:choice.mine;
        });
        Object.keys(merged.lines).forEach(function(key){values[key]=mergedText(merged.lines[key],picks[key]);});
        return values;
      }
      function noteTooLong(values){
        return ['questions','result'].filter(function(key){return values[key].length>3000;})[0]||'';
      }
      function clearNoteMerge(){noteState.merge=null;el('noteMerge').innerHTML='';hide(el('noteMerge'));}
      // 최신 노트를 기준으로 삼고 합친 내용을 입력칸에 둔다. 저장 전까지 이 기기에도 보관한다.
      function applyMergedNote(latest,values){
        var confirmed=el('fetalConfirmed')&&el('fetalConfirmed').checked&&noteState.date===latest.checkupDate;
        fillNoteForm(latest);
        var baseline=noteState.baseline;
        fillNoteForm(Object.assign({},latest,values));
        if(values.fetal&&values.fetal!==latest.fetal&&el('fetalConfirmed'))el('fetalConfirmed').checked=!!confirmed;
        noteState.baseline=baseline;noteState.error='';
        storeNoteDraft();
      }
      function renderNoteMerge(latest,merged){
        var root=el('noteMerge'),card=document.createElement('div');
        noteState.merge=merged;root.innerHTML='';card.className='duo-card';
        function line(tag,value){var node=document.createElement(tag);text(node,value);card.appendChild(node);return node;}
        line('h3','둘이 같은 곳을 다르게 고쳤어');
        line('p','겹치지 않은 내용은 이미 모두 합쳤어. 아래 '+merged.choices.length+'곳만 골라 줘.');
        merged.choices.forEach(function(choice){
          line('strong',NOTE_FIELDS[choice.key]);
          line('p','저장된 내용 · '+(choice.latest===null?'지움':noteFieldLabel(choice.key,choice.latest)||'비어 있음')+'\n내 입력 · '+(choice.mine===null?'지움':noteFieldLabel(choice.key,choice.mine)||'비어 있음'));
          var row=document.createElement('div'),buttons=[];row.className='duo-tools note-merge-choice';
          var options=[['latest','저장된 내용'],['mine','내 입력']];
          if(typeof choice.index==='number')options.unshift(['both',choice.latest===null||choice.mine===null?'지우지 않기':'둘 다 남기기']);
          options.forEach(function(option){
            var button=document.createElement('button');button.type='button';button.className='secondary';text(button,option[1]);
            button.addEventListener('click',function(){choice.pick=option[0];paint();});
            buttons.push([button,option[0]]);row.appendChild(button);
          });
          function paint(){buttons.forEach(function(pair){pair[0].setAttribute('aria-pressed',String(pair[1]===choice.pick));});}
          paint();card.appendChild(row);
        });
        var save=document.createElement('button');save.type='button';save.className='save';text(save,'고른 대로 합쳐서 저장');
        save.addEventListener('click',function(){
          if(noteState.merge!==merged||noteState.busy||noteState.loading)return;
          if(merged.choices.some(function(c){return !c.pick;})){toast('남길 측정값을 먼저 골라 줘.');return;}
          var values=mergedNoteValues(merged),long=noteTooLong(values);
          if(long){renderNoteFormState(NOTE_FIELDS[long]+'을 합치면 3,000자를 넘어. 한쪽만 고르거나 내 입력을 줄여 줘.');return;}
          clearNoteMerge();applyMergedNote(latest,values);saveCheckupNoteAction();
        });
        card.appendChild(save);root.appendChild(card);show(root);
        renderNoteFormState('내 입력은 '+(storeNoteDraft()?'이 기기에 보관했어. ':'아직 화면에만 있어. ')+'위에서 남길 내용을 골라 줘.');
      }
      function compareCheckupDraft(auto){
        if(!noteState.conflict||noteState.loading||noteState.busy) return Promise.resolve(false);
        var id=noteState.editingId;
        clearNoteMerge();
        return loadCheckupNotes().then(function(ok){
          if(!ok||!noteState.conflict) return false;
          var data=noteFormData(),base=JSON.parse(noteState.baseline);
          var latest=id?noteState.notes.find(function(item){return item.id===id;}):noteForDate(data.checkupDate);
          if(!latest){noteState.orphan=true;renderNoteFormState('다른 기기에서 지운 노트야. '+(storeNoteDraft()?'입력은 이 기기에 보관했어.':'화면을 닫기 전에 내용을 복사해 줘.'));return false;}
          if(latest.checkupDate!==data.checkupDate){renderNoteFormState('검진 날짜가 달라서 합치지 않았어. 원래 날짜를 확인해 줘.');return false;}
          var merged=mergeNoteFields(base,latest,data);
          if(merged.choices.length){renderNoteMerge(latest,merged);return false;}
          var values=mergedNoteValues(merged),long=noteTooLong(values);
          if(long){
            var kept=storeNoteDraft();
            renderNoteFormState(NOTE_FIELDS[long]+'을 합치면 3,000자를 넘어서 멈췄어. 내 입력을 줄이고 다시 비교해 줘. '+(kept?'원문은 이 기기에 보관했어.':'화면을 닫기 전에 원문을 복사해 줘.'));
            return false;
          }
          applyMergedNote(latest,values);
          if(auto===true)return saveCheckupNoteAction(true);
          renderNoteFormState('최신 내용과 합쳤어. 확인하고 저장해 줘.');
          return true;
        });
      }
      // 예전에 같은 날짜로 두 개 저장된 노트. 자동으로 지우지 않고 사용자가 확인한 뒤에만 합친다.
      function duplicateNote(){
        if(!noteState.editingId)return null;
        return noteState.notes.find(function(note){return note.checkupDate===noteState.date&&note.id!==noteState.editingId;})||null;
      }
      function mergeDuplicateNotes(){
        var other=duplicateNote(),token=state.session&&state.session.token;
        if(!other||noteState.busy||noteState.loading||noteState.conflict)return Promise.resolve(false);
        if(noteFormDirty()){toast('쓰던 내용을 먼저 저장해 줘.');return Promise.resolve(false);}
        var mine=noteFormData(),values={},clash=[];
        Object.keys(NOTE_FIELDS).forEach(function(key){
          if(key==='questions'||key==='result')values[key]=mergedText(mergeLines('',mine[key].trim(),String(other[key]||'').trim()));
          else {values[key]=mine[key]||other[key]||'';if(mine[key]&&other[key]&&mine[key]!==other[key])clash.push(NOTE_FIELDS[key]+' '+noteFieldLabel(key,mine[key])+' / '+noteFieldLabel(key,other[key]));}
        });
        if(noteTooLong(values)){renderNoteFormState('두 노트를 합치면 3,000자를 넘어. 한쪽 내용을 먼저 줄여 줘.');return Promise.resolve(false);}
        if(clash.length){renderNoteFormState('측정값이 서로 달라: '+clash.join(', ')+'. 한쪽을 고쳐서 같게 저장한 뒤 합쳐 줘.');return Promise.resolve(false);}
        if(!confirm(other.checkupDate+' 노트 두 개의 질문과 결과를 하나로 합칠까? 합친 내용을 저장한 다음 남은 노트를 지워.'))return Promise.resolve(false);
        var current=noteState.notes.find(function(note){return note.id===noteState.editingId;});
        applyMergedNote(current,values);
        return saveCheckupNoteAction().then(function(saved){
          if(!saved||!state.session||state.session.token!==token)return false;
          return deleteCheckupNote(other,true);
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
        var value=Object.keys(data).map(function(k){return noteFieldLabel(k,data[k]);}).filter(Boolean).join('\n');
        if(navigator.clipboard)navigator.clipboard.writeText(value).then(function(){toast('노트 내용을 복사했어.');}).catch(function(){prompt('내용을 선택해서 복사해 줘.',value);});
        else prompt('내용을 선택해서 복사해 줘.',value);
      }
      function noteFormDirty(){
        return JSON.stringify(noteFormData())!==noteState.baseline;
      }
      function fillNoteForm(note,date){
        note=note||{};
        noteState.editingId=note.id||''; noteState.version=note.version; noteState.conflict=false; noteState.orphan=false; noteState.attempt=null; clearNoteMerge();
        el('noteDate').value=note.checkupDate||date||'';
        el('noteQuestions').value=note.questions||''; el('noteResult').value=note.result||'';
        el('noteWeight').value=note.weight||''; el('noteBp').value=note.bloodPressure||''; el('noteBabySize').value=note.babySize||'';
        if(typeof fillFetalForm==='function')fillFetalForm(note.fetal,!!note.id);
        noteState.date=el('noteDate').value; noteState.baseline=JSON.stringify(noteFormData());
        el('noteResultDetails').open=!!(note.result||note.weight||note.bloodPressure||note.babySize||note.fetal);
      }
      function resetNoteContext(){
        var token=state.session&&state.session.token||'';
        if(noteState.owner===token) return;
        noteState.carryDate=null;noteState.scheduleBase='';noteState.questionsOpen=false;noteState.requestedDate='';noteState.owner=token; noteState.seq++; noteState.notes=[]; noteState.busy=false; noteState.loading=false; noteState.loaded=false; noteState.error='';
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
        hide(el('weightChartBox')); return loadCheckupNotes();
      }
      function renderNoteFormState(message){
        var rescue=el('noteRescue');
        if(rescue)rescue.classList.toggle('hidden',!noteState.orphan);
        if(el('discardNoteDraft'))el('discardNoteDraft').classList.toggle('hidden',!noteFormDirty()&&!noteState.conflict);
        el('compareCheckupNote').classList.toggle('hidden',!noteState.conflict||!!noteState.merge);
        el('mergeDuplicateNote').classList.toggle('hidden',noteState.conflict||!duplicateNote());
        var locked=noteState.busy||noteState.loading||!noteState.loaded||state.checkupBusy;
        if(el('fetalFields'))el('fetalFields').disabled=!!(locked||noteState.unreadableFetal||!noteState.date);
        ['noteDate','noteQuestions','noteResult','noteWeight','noteBp','noteBabySize','newCheckupNote','saveCheckupNote','saveCheckupNoteBottom','mergeDuplicateNote'].forEach(function(id){el(id).disabled=locked;});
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
        if(typeof syncFetalQuestionDate==='function')syncFetalQuestionDate();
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
        if(typeof updateCheckHint626==='function')updateCheckHint626(false);
        var token=state.session.token,seq=++noteState.seq,hadLoaded=noteState.loaded,scheduleInput=el('noteScheduleDate').value;
        noteState.loading=true;noteState.error='';renderNoteFormState();
        if(typeof renderFetalReport==='function')renderFetalReport(null);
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
        if(typeof renderFetalReport==='function')renderFetalReport(notes);
        if(typeof updateCheckHint626==='function')updateCheckHint626(!!notes);
        if(notes===null){list.innerHTML='<div class="comment-empty">지난 검진노트를 불러오는 중…</div>';return;}
        if(!notes.length){list.innerHTML='<div class="comment-empty">저장한 노트가 여기에 모여. 질문만 먼저 남겨도 좋아 🏥</div>';return;}
        notes.forEach(function(note){
          var item=document.createElement('div');item.className='note-item';
          if(item.dataset)item.dataset.noteId=note.id;
          var parts=[];
          if(note.weight)parts.push('⚖️ '+note.weight);if(note.bloodPressure)parts.push('🩺 '+note.bloodPressure);if(note.babySize)parts.push('👶 '+note.babySize);
          if(note.fetal)parts.push(noteFieldLabel('fetal',note.fetal));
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
      function deleteCheckupNote(note,merged){
        if(!state.session||noteState.busy||noteState.loading||state.checkupBusy) return;
        if(!merged&&!confirm(note.checkupDate+' 검진노트를 지울까?'))return;
        var token=state.session.token;noteState.busy=true;noteState.error='';renderNoteFormState('지우는 중…');
        return callApi('apiDeleteCheckupNoteV310',[token,note.id,note.version,uuid()],16000).then(unwrap).then(function(){
          if(!state.session||state.session.token!==token||noteState.owner!==token)return;
          noteState.notes=noteState.notes.filter(function(item){return item.id!==note.id;});
          if(noteState.editingId===note.id)fillNoteForm(null,note.checkupDate);
          noteState.busy=false;renderNoteList(noteState.notes);renderWeightChart(noteState.notes);renderNoteFormState(merged?'두 노트를 하나로 합쳤어.':'노트를 지웠어.');return true;
        }).catch(function(error){
          if(!state.session||state.session.token!==token||noteState.owner!==token)return;
          noteState.busy=false;noteState.error='지우지 못했어: '+errorMessage(error);renderNoteFormState();
          if(error&&error.code==='CONFLICT')return loadCheckupNotes();
        });
      }
      function saveCheckupNoteAction(combined){
        combined=combined===true;
        if(noteState.busy||noteState.loading||!noteState.loaded||state.checkupBusy||!state.session||noteState.owner!==state.session.token||noteState.conflict) return Promise.resolve(false);
        var payload=noteFormData();Object.keys(payload).forEach(function(key){payload[key]=String(payload[key]||'').trim();});
        payload.noteId=noteState.editingId;
        if(payload.noteId) payload.version=noteState.version;
        if(!payload.checkupDate){toast('검진 날짜를 먼저 골라 줘.');return Promise.resolve(false);}
        if(payload.checkupDate!==noteState.date){toast('검진 날짜를 다시 선택해 줘.');return Promise.resolve(false);}
        if(typeof checkFetalForm==='function'&&!checkFetalForm(payload))return Promise.resolve(false);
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
          fillNoteForm(note);noteState.busy=false;renderNoteList(noteState.notes);renderWeightChart(noteState.notes);renderNoteFormState(combined?'저장됨 ✓ · 먼저 저장된 내용과 합쳤어. 둘 다 남아 있어.':'저장됨 ✓ · 검진 후 결과도 이 노트에 이어서 적어봐.');
          toast(combined?'먼저 저장된 내용과 합쳐서 저장했어 🏥':'검진노트를 저장했어 🏥');return true;
        }).catch(function(error){
          if(!state.session||state.session.token!==token||noteState.owner!==token)return false;
          noteState.busy=false;noteState.conflict=!!(error&&error.code==='CONFLICT');noteState.error='저장하지 못했어. 입력은 그대로 있어: '+errorMessage(error);renderNoteFormState();
          // 그 사이 또 바뀌면 자동으로는 한 번만 합치고 사용자에게 맡긴다.
          return noteState.conflict&&!combined?compareCheckupDraft(true):false;
        });
      }
