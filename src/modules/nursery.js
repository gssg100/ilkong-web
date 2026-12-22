      // Shared care entries are ordinary family posts. Keep the readable title stable for search.
      function nurseryKey(){return 'ilkong_nursery_v600_'+currentUserId();}
      function readNursery(){
        try{return JSON.parse(storageGet(nurseryKey())||'null');}catch(e){return null;}
      }
      function careCurrent(c){return !!(state.session&&state.session.token===c.owner&&state.nursery===c);}
      function careNow(){return toKst(new Date()).toISOString().slice(11,16);}
      function renderFamilyActions(p){
        var born=!!(p&&p.phase==='BORN');
        el('pregActions').classList.toggle('hidden',!p||born);
        updateCareHome(born,false);
        var button=el('openNursery');
        button.classList.toggle('hidden',!born&&!readNursery());
        text(button,readNursery()?'육아 초안 이어 쓰기　›':'수유 · 기저귀 · 수면 · 인수인계　›');
        var retry=el('retryItems');
        retry.classList.toggle('hidden',!state.homeSummaryChecklistError||shortcutPreferences().home!=='checklist');
        if(state.homeSummaryChecklistError){
          text(retry,(state.homeSummaryChecklistAt?'마지막 확인 '+formatClock(state.homeSummaryChecklistAt)+' · ':'')+'준비물 다시 확인');
        }
        renderLaborResume();
      }
      function resetNursery(){
        state.nursery=null;hide(el('nursery'));hide(el('resumeLabor'));hide(el('openNursery'));
        ['careValue','careLength','careMemo','careTime','careDate'].forEach(function(id){el(id).value='';});
        ['careList','careSummary','careStatus','careChoice','carePreview'].forEach(function(id){el(id).replaceChildren();});
        el('careFilter').selectedIndex=0;
        document.querySelectorAll('[data-care]').forEach(function(b){b.setAttribute('aria-pressed','false');delete b.dataset.draft;b.removeAttribute('aria-label');});
      }
      function showCareFields(type){
        var c=state.nursery;c.type=type;
        document.querySelectorAll('[data-care]').forEach(function(b){b.setAttribute('aria-pressed',String(b.dataset.care===type));});
        var opts=type==='수유'?['분유','모유','혼합','이유식']:type==='기저귀'?['소변','대변','둘 다','교체']:[];
        var select=el('careChoice');select.replaceChildren();
        opts.forEach(function(v){select.add(new Option(v,v));});
        el('careChoiceBox').classList.toggle('hidden',!opts.length);
        var label={'수유':'양 (mL, 선택)','수면':'잠잔 시간 (분)','성장':'몸무게 (kg)'}[type];
        text(el('careValueLabel'),label||'값');
        el('careValueBox').classList.toggle('hidden',!label);
        el('careLengthBox').classList.toggle('hidden',type!=='성장');
        el('careValue').value='';el('careLength').value='';
      }
      function careSnapshot(){
        var c=state.nursery;
        return {type:c.type,date:el('careDate').value,time:el('careTime').value,choice:el('careChoice').value,
          amount:el('careValue').value,length:el('careLength').value,memo:el('careMemo').value,pending:c.pending};
      }
      function rememberCare(){
        var c=state.nursery;
        if(!c||!careCurrent(c))return false;
        c.dirty=true;c.drafts[c.type]=careSnapshot();syncCareControls(c);
        var ok=storeCareSet(c);
        text(el('careStatus'),ok?'이 기기에만 보관 중 · 공유하려면 기록 공유를 눌러 줘.':'기기에 저장할 수 없어. 저장 공간을 확인해 줘.');
        renderFamilyActions(state.home&&state.home.app.pregnancy);
        return ok;
      }
      function syncCareControls(c){
        el('careFields').disabled=!!(c.busy||c.pending);
        el('careClear').disabled=el('careSave').disabled=!!c.busy;
        document.querySelectorAll('[data-care]').forEach(function(b){
          var has=!!c.drafts[b.dataset.care];
          b.dataset.draft=has?'yes':'no';
          b.setAttribute('aria-label',b.dataset.care+(has?' · 작성 중':''));
        });
        text(el('carePreview'),c.type+' · '+el('careDate').value+' '+el('careTime').value);
        text(el('careSave'),c.busy?'공유 중…':c.pending?'다시 공유':c.type+' 공유');
      }
      function fillCare(c,d){
        d=d||{};
        c.pending=d.pending||null;c.dirty=!!d.type;
        showCareFields(d.type||'수유');
        el('careDate').max=today();el('careDate').value=d.date||today();el('careTime').value=d.time||careNow();
        if(d.choice)el('careChoice').value=d.choice;
        if(c.type==='수유'&&d.choice==='이유식')text(el('careValueLabel'),'양 (g, 선택)');
        el('careValue').value=d.amount||'';el('careLength').value=d.length||'';el('careMemo').value=d.memo||'';
        text(el('careStatus'),c.pending?'이전 저장 결과를 확인하지 못했어. 같은 요청으로 다시 공유할 수 있어.':c.dirty?'이 기기에 있는 초안을 열었어.':'공유하면 두 사람의 기록에 글로 남아.');
        syncCareControls(c);
      }
      function openNursery(filter){
        if(!state.session||state.logoutBusy)return;
        var c=state.nursery;
        if(!c||!careCurrent(c)){
          c=state.nursery={owner:state.session.token,seq:0,posts:[],busy:false};
          var saved=readNursery();
          c.drafts=saved&&saved.drafts||{};
          if(saved&&saved.type&&!c.drafts[saved.type])c.drafts[saved.type]=saved;
          fillCare(c,saved);
        }else if(!c.dirty&&!c.busy)fillCare(c,readNursery());
        var more=!el('moreSheet').classList.contains('hidden');
        if(more)hide(el('moreSheet'));
        openOverlaySheet('nursery',more?'moreSheet':'');
        el('nursery').querySelector('.sheet').scrollTop=0;
        el('careFilter').selectedIndex=0;
        if(typeof filter==='string'&&filter){
          el('careFilter').value=filter;
          if(el('careFilter').value===filter&&!c.busy){
            if(!c.pending&&c.type!==filter){switchCare(c,filter);}
            else if(c.type!==filter)text(el('careStatus'),filter+' 목록을 열었어. 이전 '+c.type+' 전송 결과를 먼저 확인해 줘.');
          }
        }
        loadCare(c,false);
      }
      function closeNursery(){
        var c=state.nursery;
        if(c&&c.dirty&&!c.busy&&!rememberCare()&&!confirm('기기에 보관할 수 없어. 화면을 닫을까? 앱을 종료하면 사라져.'))return false;
        closeOverlaySheet('nursery');return true;
      }
      function carePayload(d){
        var amount=d.amount.trim(),length=d.length.trim(),memo=d.memo.trim();
        if(!isFinite(calendarDay(d.date))||d.date<'2000-01-01'||!d.time||d.date+'T'+d.time>today()+'T'+careNow())throw new Error('기록 날짜와 시각을 현재까지로 선택해 줘.');
        if([amount,length].some(function(v){return v&&(!/^\d+(?:\.\d+)?$/.test(v)||Number(v)<=0);}))throw new Error('측정값은 0보다 큰 숫자로 입력해 줘.');
        if(d.type==='인수인계'&&!memo)throw new Error('전달할 내용을 메모에 적어 줘.');
        if(d.type==='성장'&&!amount&&!length)throw new Error('키나 몸무게 중 하나를 입력해 줘.');
        if(d.type==='수면'&&(!amount||!Number.isInteger(Number(amount))))throw new Error('잠잔 시간을 분 단위 정수로 입력해 줘.');
        var units={'성장':'kg','수유':d.choice==='이유식'?'g':'mL','수면':'분'};
        var info=[d.choice,amount?amount+units[d.type]:'',length?length+'cm':''].filter(Boolean).join(' · ');
        return {recordDate:d.date,title:'[육아] '+d.type,body:d.time+(info?' · '+info:'')+(memo?'\n'+memo:''),category:'일상',imageCount:0,mood:'',requestId:uuid()};
      }
      function saveCare(){
        var c=state.nursery;if(!c||!careCurrent(c)||c.busy)return;
        if(!c.dirty){el('careTime').value=careNow();el('careDate').value=today();syncCareControls(c);}
        try{c.pending=c.pending||carePayload(careSnapshot());}catch(error){text(el('careStatus'),error.message);return;}
        if(!rememberCare()){c.pending=null;c.drafts[c.type]=careSnapshot();syncCareControls(c);return;}
        c.busy=true;syncCareControls(c);text(el('careStatus'),'두 사람의 기록에 공유 중…');
        return callApi('apiStartPostV221',[c.owner,c.pending],22000).then(unwrap).then(function(result){
          if(!careCurrent(c)||!result||!result.postId)throw new Error('기록 번호를 확인하지 못했어.');
          return callApi('apiFinishPostV221',[c.owner,result.postId],22000);
        }).then(unwrap).then(function(){
          if(!careCurrent(c))return;
          c.busy=false;clearCareType(c);state.careHome=null;
          text(el('careStatus'),c.pending?'공유했지만 기기 초안을 지우지 못했어. 입력 지우기를 눌러 줘.':c.dirty?'공유 완료 · 남아 있는 '+c.type+' 초안을 열었어.':'공유 완료 · 기록 탭에서도 볼 수 있어.');toast('육아 기록을 공유했어.');
          el('careFilter').selectedIndex=0;loadCare(c,false);
          renderFamilyActions(state.home&&state.home.app.pregnancy);
          loadHome({source:'care',force:true}).catch(function(){toast('공유는 완료됐어. 홈을 다시 불러와 줘.');});
        }).catch(function(error){
          if(!careCurrent(c))return;
          c.busy=false;syncCareControls(c);
          text(el('careStatus'),'저장 결과를 확인하지 못했어. 다시 공유를 눌러 줘. '+errorMessage(error));
        });
      }
      function loadCare(c,more){
        if(!c||!careCurrent(c))return;
        var seq=++c.seq, filter=el('careFilter').value;
        if(!more){c.posts=[];c.offset=0;el('careList').replaceChildren();hide(el('careMore'));}
        text(el('careSummary'),'공유 기록 확인 중…');el('careMore').disabled=true;
        return pagedRequest('search_posts',{filters:{query:'[육아]'+(filter==='전체'?'':' '+filter)},offset:c.offset,limit:40}).then(function(page){
          if(!careCurrent(c)||seq!==c.seq)return;
          if(!page||!Array.isArray(page.posts))throw new Error('목록을 확인할 수 없어.');
          page.posts.forEach(function(p){
            if(!/^\[육아\] (수유|기저귀|수면|성장|인수인계)$/.test(p.title)||!p.body||c.posts.some(function(row){return row.id===p.id;}))return;
            if(filter==='전체'||p.title==='[육아] '+filter)c.posts.push(p);
          });
          function stamp(p){return p.recordDate+' '+p.body.slice(0,5);}
          c.posts.sort(function(a,b){return stamp(b).localeCompare(stamp(a));});
          c.offset=page.nextOffset;
          el('careMore').classList.toggle('hidden',!page.hasMore);
          el('careMore').disabled=false;
          var summary=[],seen=new Set(),list=el('careList');list.replaceChildren();
          c.posts.forEach(function(p){
            var type=p.title.slice(5),who=p.authorId===currentUserId()?'나':p.authorName||'가족';
            if(!seen.has(type)){
              seen.add(type);
              summary.push(type+' · '+who+'　'+(p.recordDate===today()?'오늘':p.recordDate.slice(5))+' '+p.body.split('\n')[0]+(type==='인수인계'?' · '+p.body.slice(6,66):''));
            }
            var entry=document.createElement('article'),head=document.createElement('b'),body=document.createElement('p');
            text(head,p.recordDate+' · '+type+' · '+who);text(body,p.body);entry.append(head,body);
            var unread=(state.news||[]).some(function(n){return n.postId===p.id&&n.unread;});
            entry.dataset.carePost=p.id;entry.appendChild(reactionButton('home-text-button care-talk',unread?'새 댓글 · 대화 보기 ›':'대화 보기 ›',function(){
              openDiscussion(p.id,'',{back:'nursery',write:true});
            }));
            if(type==='성장'){
              var photos=document.createElement('button');photos.type='button';photos.className='home-text-button';
              text(photos,'이날 사진 보기 ›');
              photos.onclick=function(){
                if(!closeNursery())return;
                openMemories();resetLibraryFilters();
                el('rangeFrom').value=el('rangeTo').value=state.rangeFrom=state.rangeTo=p.recordDate;
                setLibraryPeriod('range');
              };
              entry.appendChild(photos);
            }
            list.appendChild(entry);
          });
          text(el('careSummary'),(summary.join('\n')||'표시할 공유 기록이 없어.')+(page.hasMore?'\n불러온 기록 기준 · 아래에서 더 보기':''));
        }).catch(function(){
          if(!careCurrent(c)||seq!==c.seq)return;
          el('careMore').disabled=false;text(el('careSummary'),'목록 확인 실패 · 새로고침을 눌러 줘.');
        });
      }
      function careAppointment(title){
        if(!closeNursery())return;
        hide(el('moreSheet'));
        var token=state.session.token;
        openChecklist('tasks').then(function(){
          if(!state.session||state.session.token!==token||el('checklist').classList.contains('hidden')||preparationState.tab!=='tasks'||!title)return;
          if(!preparationState.plan||preparationState.planError){toast('일정을 불러온 뒤 다시 눌러 줘.');return;}
          if(preparationState.taskDraft){toast('작성 중인 할 일을 먼저 마쳐 줘.');return;}
          editPreparationTask({title:title,certainty:'confirmed'});
          el('prepTaskEditor').scrollIntoView({block:'nearest'});
          var date=el('prepTaskEditor').querySelector('input[type=date]');if(date)date.focus();
        });
      }
      function bindNursery(){
        el('homeLabor').onclick=el('resumeLabor').onclick=openLaborTimer;
        el('homeHealth').onclick=openHealthSheet;el('homeNotes').onclick=function(){openCheckupNotes();};
        el('retryItems').onclick=function(){refreshHomeSummaryChecklist(true);};
        el('openNursery').onclick=el('nurseryMore').onclick=openNursery;
        el('careClose').onclick=function(){closeFamilyEditor('nursery');};el('careSave').onclick=saveCare;
        el('careRefresh').onclick=el('careFilter').onchange=function(){loadCare(state.nursery,false);};
        el('careMore').onclick=function(){loadCare(state.nursery,true);};
        el('careSchedule').onclick=function(){careAppointment('');};
        el('careVaccine').onclick=function(){careAppointment('예방접종');};
        el('careExam').onclick=function(){careAppointment('영유아 검진');};
        el('carePhotos').onclick=function(){if(closeNursery()){openMemories();resetLibraryFilters();}};
        el('careClear').onclick=function(){
          var c=state.nursery;
          if(c.busy||!confirm(c.type+' 입력만 지울까? 이미 공유된 글은 기록 탭에 남아.'))return;
          clearCareType(c);renderFamilyActions(state.home&&state.home.app.pregnancy);
        };
        el('careFields').oninput=function(){
          if(state.nursery.type==='수유')text(el('careValueLabel'),el('careChoice').value==='이유식'?'양 (g, 선택)':'양 (mL, 선택)');
          rememberCare();
        };
        document.querySelectorAll('[data-care]').forEach(function(b){
          b.onclick=function(){
            if(b.dataset.care===state.nursery.type)return;
            switchCare(state.nursery,b.dataset.care);
          };
        });
      }

      function storeCareSet(c){
        var first=c.drafts[c.type]||Object.values(c.drafts)[0];
        return first?storageSet(nurseryKey(),JSON.stringify(Object.assign({},first,{drafts:c.drafts}))):removeDeviceDraft(nurseryKey());
      }
      function clearCareType(c){
        var old=c.drafts[c.type];
        delete c.drafts[c.type];
        if(!storeCareSet(c)){if(old)c.drafts[c.type]=old;toast('이 기기의 초안을 정리하지 못했어.');return false;}
        var next=Object.values(c.drafts)[0];
        fillCare(c,next||null);
        if(next)text(el('careStatus'),next.type+' 초안을 이어서 쓸 수 있어.');
        return true;
      }
      function switchCare(c,type){
        if(c.busy||c.pending||c.dirty&&!rememberCare())return;
        var draft=c.drafts[type];
        fillCare(c,draft||null);
        if(!draft){showCareFields(type);syncCareControls(c);}
        if(Object.keys(c.drafts).length&&!c.pending)text(el('careStatus'),(draft?'초안을 열었어. ':'')+'보관 중 · '+Object.keys(c.drafts).join(' · '));
      }
