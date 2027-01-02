      // Shared care entries are ordinary family posts. Keep the readable title stable for search.
      function nurseryKey(){return 'ilkong_nursery_v600_'+currentUserId();}
      function readNursery(){
        try{return JSON.parse(storageGet(nurseryKey())||'null');}catch(e){return null;}
      }
      function careCurrent(c){return !!(state.session&&state.session.token===c.owner&&state.nursery===c);}
      function careNow(){return toKst(new Date()).toISOString().slice(11,16);}
      function refreshCareClock(field){
        var c=state.nursery;
        if(!c||!careCurrent(c)||state.logoutBusy||document.hidden||el('nursery').classList.contains('hidden'))return;
        var date=el('careDate'),time=el('careTime'),now=today(),limit=el('careSummaryDay').max;
        date.max=now;
        // 자동 입력 상태일 때만 현재 시각을 따른다. 날짜와 시각을 직접 고르는 중이면 그 값을 유지한다.
        if(!c.dirty&&(field||document.activeElement!==date&&document.activeElement!==time)){
          var clock=careNow();
          if(field!==date&&(date.value!==now||time.value!==clock)){
            date.value=now;
            if(field!==time)time.value=clock;
            if(!field)syncCareControls(c);
          }
        }
        if(c.day&&limit&&limit!==now){
          if(c.dayJob&&c.dayJob.defer)loadCareDay(c,now,true);
          else reloadCareDay(c);
        }
        if(c.comparison&&c.comparison.end!==now&&typeof careSync623==='function')careSync623(true);
      }
      function reloadCareDay(c){
        if(!c||!c.day)return;
        return loadCareDay(c,c.day===el('careSummaryDay').max?today():c.day);
      }
      function renderFamilyActions(p){
        var born=!!(p&&p.phase==='BORN');
        el('pregActions').classList.toggle('hidden',!p||born);
        updateCareHome(born,false);
        if(typeof careSync623==='function'&&state.nursery)careSync623(false);
        el('homeShift').classList.toggle('hidden',!born);
        var button=el('openNursery');
        var queued=state.session?readCareQueue().filter(function(row){return !careHeld652(row);}):[];
        button.classList.toggle('hidden',!born&&!readNursery()&&!queued.length);
        text(button,queued.length?'돌봄 · '+queueDisplay(queued,state.careFlush).label+'　›':readNursery()?'육아 초안 이어 쓰기 ›':'육아 기록 ›');
        var retry=el('retryItems');
        retry.classList.toggle('hidden',!state.homeSummaryChecklistError||shortcutPreferences().home!=='checklist');
        if(state.homeSummaryChecklistError){
          text(retry,(state.homeSummaryChecklistAt?'마지막 확인 '+formatClock(state.homeSummaryChecklistAt)+' · ':'')+'준비물 다시 확인');
        }
        renderLaborResume();
        if(typeof syncEmptyCare==='function')syncEmptyCare(born&&el('homeCareLast').dataset.empty==='yes');
      }
      // 아기가 태어나면 임신 때만 쓰는 메뉴를 한곳에 모은다. 출생일을 취소하면 원래 자리로 돌아간다.
      var MORE_LAYOUT={
        pregnancy:{moreCareGrid:['openCheckupNotes','openChecklist','openLaborMore','openBirthPlanMore','openHealthMore'],
          moreMemoryGrid:['openTimelapse'],rareGrid:['nurseryMore','shiftMore','reportMore652'],pregArchiveGrid:[]},
        born:{moreCareGrid:['nurseryMore','shiftMore','reportMore652','openHealthMore','openCheckupNotes','openChecklist'],
          moreMemoryGrid:[],rareGrid:[],pregArchiveGrid:['openLaborMore','openBirthPlanMore','openTimelapse']}
      };
      function renderPhaseMenus(p){
        if(!p||p.valid===false)return;
        var born=p.phase==='BORN',archive=el('pregArchive');
        if(archive.dataset.phase===(born?'born':'pregnancy'))return;
        archive.dataset.phase=born?'born':'pregnancy';
        var layout=MORE_LAYOUT[archive.dataset.phase];
        Object.keys(layout).forEach(function(grid){layout[grid].forEach(function(id){el(grid).appendChild(el(id));});});
        el('reportMore652').classList.toggle('hidden',!born);
        archive.classList.toggle('hidden',!born);
        el('rareSection').classList.toggle('hidden',born);
        text(el('openChecklist'),born?'산후 준비':'출산 준비');
        text(el('moreGroup0'),born?'아기와 엄마':'검진과 출산 준비');
      }
      function resetNursery(){
        if(typeof resetReport628==='function')resetReport628();
        if(typeof careHide623==='function')careHide623();
        el('moreSheet').querySelectorAll('details[open]').forEach(function(panel){panel.open=false;});
        hide(el('careQuick'));state.careQuick=null;
        renderPhaseMenus({phase:'PREGNANCY'});
        clearTimeout(state.careFlushTimer);state.careFlush=null;state.careFlushFailures=0;el('careQueue').replaceChildren();hide(el('careQueue'));
        state.nursery=null;hide(el('nursery'));hide(el('resumeLabor'));hide(el('openNursery'));
        ['careValue','careLength','careHead','carePlace','carePose','careMemo','careTime','careDate','careSummaryDay'].forEach(function(id){el(id).value='';});
        el('careMemoDetails629').open=false;text(el('careMemoTitle629'),'메모 · 선택');
        hide(el('careGrowthFields'));
        ['careList','careSummary','careStatus','careChoice','carePreview','careDailyBody','careDailyNote'].forEach(function(id){el(id).replaceChildren();});
        hide(el('careDayRetry'));
        el('careFilter').selectedIndex=0;
        document.querySelectorAll('[data-care]').forEach(function(b){b.setAttribute('aria-pressed','false');delete b.dataset.draft;b.removeAttribute('aria-label');});
      }
      function showCareFields(type){
        var c=state.nursery;c.type=type;
        c.feedUnit='';
        document.querySelectorAll('[data-care]').forEach(function(b){b.setAttribute('aria-pressed',String(b.dataset.care===type));});
        var opts=type==='수유'?['분유','모유','혼합','이유식']:type==='기저귀'?['소변','대변','둘 다','교체']:[];
        var select=el('careChoice');select.replaceChildren();
        opts.forEach(function(v){select.add(new Option(v,v));});
        el('careChoiceBox').classList.toggle('hidden',!opts.length);
        var label={'수유':'양 (mL, 선택)','수면':'잠잔 시간 (분)','성장':'몸무게 (kg)'}[type];
        text(el('careDateLabel'),type==='수면'?'깬 날짜 (한국)':'날짜 (한국)');
        text(el('careTimeLabel'),type==='수면'?'깬 시각':'시각');
        text(el('careValueLabel'),label||'값');
        el('careValueBox').classList.toggle('hidden',!label);
        el('careLengthBox').classList.toggle('hidden',type!=='성장');
        el('careGrowthFields').classList.toggle('hidden',type!=='성장');
        el('careValue').value='';el('careLength').value='';
      }
      function careUnit(type,choice){
        return type==='수유'?(choice==='이유식'?'g':'mL'):type==='수면'?'분':type==='성장'?'kg':'';
      }
      function careSlot643(type,choice){
        return type==='수유'&&choice==='이유식'?'이유식':type;
      }
      function slot643(c){
        return careSlot643(c.type,c.feedUnit==='g'?'이유식':'');
      }
      function drafts643(saved){
        var drafts=Object.assign({},saved&&saved.drafts);
        var milk=drafts['수유'];
        if(milk&&milk.choice==='이유식'&&!drafts['이유식']){drafts['이유식']=milk;delete drafts['수유'];}
        if(saved&&saved.type&&!drafts[careSlot643(saved.type,saved.choice)]){
          var old=Object.assign({},saved);delete old.drafts;drafts[careSlot643(saved.type,saved.choice)]=old;
        }
        var food=drafts['이유식'],oldFeed=drafts['수유']||food;
        if(oldFeed&&oldFeed.otherFeed){
          var key=oldFeed.choice==='이유식'?'수유':'이유식';
          if(!drafts[key])drafts[key]={type:'수유',choice:key==='수유'?'분유':'이유식',date:oldFeed.date,time:oldFeed.time,amount:oldFeed.otherFeed,memo:'',length:''};
        }
        // 분리 후 구버전의 복사본을 남기면 공유하거나 지운 양이 다시 나타난다.
        ['수유','이유식'].forEach(function(k){
          if(drafts[k]&&drafts[k].otherFeed!=null){drafts[k]=Object.assign({},drafts[k]);delete drafts[k].otherFeed;}
        });
        return drafts;
      }
      // 분유와 이유식은 단위뿐 아니라 날짜, 시각, 메모도 분리한다.
      function syncFeedUnit(c){
        if(c.type!=='수유')return;
        var unit=careUnit(c.type,el('careChoice').value),field=el('careValue');
        if(unit===c.feedUnit)return;
        if(c.feedUnit){
          var d=c.drafts[unit==='g'?'이유식':'수유'];
          field.value=d&&d.amount||'';
          el('careMemo').value=d&&d.memo||'';
          el('careMemoDetails629').open=!!el('careMemo').value;
          if(d){el('careDate').value=d.date;el('careTime').value=d.time;}
        }
        c.feedUnit=unit;text(el('careValueLabel'),'양 ('+unit+', 선택)');
      }
      function careSnapshot(){
        var c=state.nursery;
        syncFeedUnit(c);
        var data={type:c.type,date:el('careDate').value,time:el('careTime').value,choice:el('careChoice').value,
          amount:el('careValue').value,length:el('careLength').value,memo:el('careMemo').value,pending:null};
        if(c.type==='성장'){
          data.head=el('careHead').value;data.place=el('carePlace').value;
          data.pose=data.length.trim()?el('carePose').value:'';
        }
        return data;
      }
      function rememberCare(){
        var c=state.nursery;
        if(!c||!careCurrent(c))return false;
        var d=careSnapshot();c.dirty=true;c.drafts[slot643(c)]=d;syncCareControls(c);
        var ok=storeCareSet(c);
        text(el('careStatus'),ok?'기기에 보관됨 · 아직 공유 전이야.':'기기에 저장할 수 없어. 저장 공간을 확인해 줘.');
        renderFamilyActions(state.home&&state.home.app.pregnancy);
        return ok;
      }
      function syncCareControls(c){
        document.querySelectorAll('[data-care]').forEach(function(b){
          var has=!!(c.drafts[b.dataset.care]||b.dataset.care==='수유'&&c.drafts['이유식']);
          b.dataset.draft=has?'yes':'no';
          b.setAttribute('aria-label',b.dataset.care+(has?' · 작성 중':''));
        });
        var d=careSnapshot(),amount=d.amount.trim(),length=d.length.trim();
        var summary=[d.date+' '+d.time+(d.type==='수면'?' 기상':''),d.type,d.choice,amount?amount+' '+careUnit(d.type,d.choice):d.type==='수유'?'양 미입력':'',length?length+' cm':''];
        if(d.type==='성장'){
          el('carePoseBox').classList.toggle('hidden',!length);
          if(!length)el('carePose').value='';
          summary.push(d.pose,d.head.trim()?'머리둘레 '+d.head.trim()+' cm':'',d.place);
        }
        var memo=!!d.memo.trim();
        text(el('careMemoTitle629'),d.type==='인수인계'?'전달 메모 · 필수':'메모 · 선택');
        if(memo)summary.push('메모 포함');
        text(el('carePreview'),summary.filter(Boolean).join(' · '));
        text(el('careSave'),slot643(c)+' 공유');
      }
      function fillCare(c,d,emptyType){
        d=d||{};
        c.dirty=!!d.type;
        showCareFields(d.type||emptyType||'수유');
        el('careDate').max=today();el('careDate').value=d.date||today();el('careTime').value=d.time||careNow();
        if(d.choice)el('careChoice').value=d.choice;
        el('careValue').value=d.amount||'';el('careLength').value=d.length||'';el('careMemo').value=d.memo||'';
        el('careMemoDetails629').open=c.type==='인수인계'||!!d.memo;
        el('careHead').value=c.type==='성장'&&d.head||'';
        el('carePlace').value=c.type==='성장'&&d.place||'';
        el('carePose').value=c.type==='성장'&&d.pose||'';
        text(el('careStatus'),c.dirty?'이 기기에 있는 초안을 열었어.':'공유하면 두 사람의 기록에 글로 남아.');
        syncCareControls(c);
      }
      function openNursery(filter,preview,metric){
        if(!state.session||state.logoutBusy)return;
        moveOldCare();
        var c=state.nursery;
        if(!c||!careCurrent(c)){
          c=state.nursery={owner:state.session.token,seq:0,posts:[]};
          var saved=readNursery();
          c.drafts=drafts643(saved);
          fillCare(c,saved);
        }else if(!c.dirty)fillCare(c,readNursery());
        var more=!el('moreSheet').classList.contains('hidden');
        if(more)hide(el('moreSheet'));
        openOverlaySheet('nursery',more?'moreSheet':'');
        el('nursery').querySelector('.sheet').scrollTop=0;
        el('careFilter').selectedIndex=0;
        if(typeof filter==='string'&&filter){
          var food=filter==='이유식';
          if(food)filter='수유';
          el('careFilter').value=filter;
          if(metric)record638(metric);
          else{
            if(el('careFilter').value===filter&&c.type!==filter)switchCare(c,filter);
            var wanted=food?'이유식':'수유';
            if(filter==='수유'&&c.type==='수유'&&c.drafts[wanted]&&slot643(c)!==wanted&&(!c.dirty||rememberCare()))fillCare(c,c.drafts[wanted]);
          }
        }
        if(typeof careSync623==='function')careSync623(true);
        // A comparison has its own compact source. Leave the separate history
        // and daily total ready to open without loading either in the background.
        var compare=preview&&!filter;
        loadCare(c,false,compare);
        loadCareDay(c,today(),compare);
        renderCareQueue();if(!preview)flushCareQueue();
      }
      function closeNursery(){
        var c=state.nursery;
        if(c&&c.dirty&&!rememberCare()&&!confirm('기기에 보관할 수 없어. 화면을 닫을까? 앱을 종료하면 사라져.'))return false;
        closeOverlaySheet('nursery');return true;
      }
      function carePayload(d){
        var amount=d.amount.trim(),length=d.length.trim(),memo=d.memo.trim();
        var growth=d.type==='성장',head=growth&&d.head?d.head.trim():'',onlyHead=growth&&!length&&!amount;
        if(!isFinite(calendarDay(d.date))||d.date<'2000-01-01'||!/^([01]\d|2[0-3]):[0-5]\d$/.test(d.time)||d.date+'T'+d.time>today()+'T'+careNow())throw new Error('기록 날짜와 시각을 현재까지로 선택해 줘.');
        if([amount,length,head].some(function(v){return v&&(v.length>8||!/^\d+(?:\.\d{1,3})?$/.test(v));}))throw new Error('숫자와 소수점만 8자 이내로 입력해 줘. 소수는 셋째 자리까지 가능해.');
        if((amount&&Number(amount)===0&&d.type!=='수유')||(length&&Number(length)===0)||(head&&Number(head)===0))throw new Error('시간·몸무게·키·머리둘레는 0보다 큰 숫자로 입력해 줘.');
        if(d.type==='인수인계'&&!memo)throw new Error('전달할 내용을 메모에 적어 줘.');
        if(onlyHead&&!head)throw new Error('몸무게·키·머리둘레 중 하나를 입력해 줘.');
        if(d.type==='수면'&&(!amount||!Number.isInteger(Number(amount))||Number(amount)>1440))throw new Error('잠잔 시간을 1~1440분 사이의 정수로 입력해 줘.');
        var unit=careUnit(d.type,d.choice);
        var info=[d.choice,amount?String(Number(amount))+unit:'',length?String(Number(length))+'cm':''].filter(Boolean).join(' · ');
        if(growth){
          var p=state.home&&state.home.app&&state.home.app.pregnancy;
          if(p&&p.phase==='BORN'&&isFinite(calendarDay(p.birthDate))&&d.date<p.birthDate)throw new Error('출생일 이후의 측정일을 골라 줘. 태아 수치는 검진노트에 적을 수 있어.');
          var place=d.place||'장소 미상',pose=length&&d.pose||'방식 미상';
          if(!['장소 미상','병원','집'].includes(place)||!['방식 미상','누운 키','선 키'].includes(pose))throw new Error('측정 장소와 키를 잰 방식을 확인해 줘.');
          var size='머리둘레 '+Number(head)+'cm';
          // 머리둘레만 있을 때는 키나 몸무게를 채워 넣지 않고 기존 가족 글로 공유한다.
          if(onlyHead)info=size;
          if(head||d.place||length&&d.pose||memo.startsWith('[측정]')){
            info+='\n[측정] '+place+' · '+pose+(head&&!onlyHead?' · '+size:'');
          }
        }
        var payload={recordDate:d.date,title:'[육아] '+d.type,body:d.time+(info?' · '+info:'')+(memo?'\n'+memo:''),category:'일상',imageCount:0,mood:'',requestId:uuid()};
        if(d.type!=='인수인계'&&!onlyHead)payload.care={type:d.type,time:d.time,choice:d.choice||'',amount:amount?Number(amount):null,unit:unit,length:length?Number(length):null};
        return payload;
      }
      // 전송 대기열. 계정마다 따로 두고, 요청 번호와 받은 글 번호를 남겨 어느 단계에서 끊겨도 같은 기록으로 이어 보낸다.
      function careQueueKey(){return 'ilkong_care_queue_v672_'+currentUserId();}
      var HOLD652=6000;
      // 되돌릴 수 있는 동안만 전송을 미룬다. 기기 시계가 바뀌어도 오래 묶어 두지 않는다.
      function careHeld652(row){
        var left=row&&row.hold?row.hold-Date.now():0;
        return left>0&&left<=HOLD652;
      }
      function readCareQueue(key,strict){
        try{
          var raw=storageGet(key||careQueueKey(),true),rows=raw==null?[]:JSON.parse(raw);
          if(!Array.isArray(rows)||rows.some(function(row){return !row||!row.id||!row.payload||!row.payload.title||row.payload.requestId!==row.id;}))throw new Error('돌봄 대기 목록 확인 필요');
          return rows;
        }catch(error){if(strict)throw error;return [];}
      }
      function careQueueDamaged(){
        try{readCareQueue(null,true);return false;}catch(error){return true;}
      }
      function writeCareQueue(key,rows){
        try{readCareQueue(key,true);}catch(error){return false;}
        return rows.length?storageSet(key,JSON.stringify(rows)):removeDeviceDraft(key);
      }
      function patchCareRow(key,id,change){
        // 다른 탭이 줄을 더했을 수 있으니 쓸 때마다 다시 읽는다.
        var rows;
        try{rows=readCareQueue(key,true);}catch(error){return false;}
        if(!rows.some(function(row){return row.id===id;}))return false;
        return writeCareQueue(key,rows.map(function(row){return row.id===id?Object.assign({},row,change):row;}).filter(function(row){return row.id!==id||change!==null;}));
      }
      function queueCare(payload,draft,hold){
        var key=careQueueKey(),rows;
        try{rows=readCareQueue(key,true);}catch(error){return false;}
        if(rows.some(function(row){return row.id===payload.requestId;}))return true;
        rows.push({id:payload.requestId,type:payload.title.slice(5),payload:payload,draft:Object.assign({},draft,{pending:null}),at:new Date().toISOString(),postId:'',error:'',hold:hold||0});
        return writeCareQueue(key,rows);
      }
      // v6.7.1까지는 실패한 기록이 입력칸을 잠근 채 초안에 남았다. 같은 요청 번호로 한 번만 옮긴다.
      function moveOldCare(){
        if(!state.session)return;
        var saved=readNursery();if(!saved)return;
        var drafts=drafts643(saved);
        var moved=false;
        Object.keys(drafts).forEach(function(type){
          var draft=drafts[type];
          if(draft&&draft.pending&&draft.pending.requestId&&queueCare(draft.pending,draft)){delete drafts[type];moved=true;}
        });
        if(moved)storeCareSet({type:saved.type,drafts:drafts});
      }
      function careWaiting(){return readCareQueue().filter(function(row){return !row.error;}).length;}
      function scheduleCareFlush(delay){
        clearTimeout(state.careFlushTimer);
        state.careFlushTimer=setTimeout(flushCareQueue,delay);
      }
      function flushCareQueue(){
        if(!state.session||state.logoutBusy)return Promise.resolve('idle');
        if(state.offlineFlushBusy||state.editQueueTime){scheduleCareFlush(2000);return Promise.resolve('waiting');}
        var owner=state.session.token,job=state.careFlush;
        if(job&&job.owner===owner)return job.promise;
        moveOldCare();
        var key=careQueueKey(),sent=0,quick=0,shared=typeof sharedWaiting==='function';
        function pending(){
          return (shared?sharedWaiting():readCareQueue(key)).find(function(item){return !item.error&&!careHeld652(item);});
        }
        function later(){
          var held=readCareQueue(key).filter(careHeld652);
          if(held.length)scheduleCareFlush(Math.max(200,Math.min.apply(null,held.map(function(row){return row.hold;}))-Date.now()+100));
        }
        clearTimeout(state.careFlushTimer);
        try{if(!pending()){later();renderCareQueue();return Promise.resolve('idle');}}
        catch(error){renderCareQueue();return Promise.resolve('waiting');}
        if(navigator.onLine===false){renderCareQueue();return Promise.resolve('offline');}
        job=state.careFlush={owner:owner};
        function current(){return !!(state.session&&state.session.token===owner&&!state.logoutBusy);}
        function next(){
          if(!current())return 'stopped';
          var row=pending();
          if(!row)return 'done';
          if(row.kind){
            if(row.kind==='comment'&&state.engagementBusy[row.postId])return 'waiting';
            return sendWaiting(row,owner).then(function(){
              if(!current())return 'stopped';
              sent++;state.careFlushFailures=0;
              return next();
            },function(error){
              if(!current())return 'stopped';
              if(error&&error.code==='AUTH')return 'auth';
              if(error&&['VALIDATION','CONFLICT','FORBIDDEN','NOT_FOUND','INCOMPLETE'].indexOf(error.code)>=0){
                if(patchOutbox(outboxKey(),row,{error:error.code}))return next();
              }
              return 'waiting';
            });
          }
          var start=row.postId?Promise.resolve({postId:row.postId}):callApi('apiStartPostV221',[owner,row.payload],22000).then(unwrap);
          return start.then(function(result){
            if(!result||!result.postId)throw new Error('기록 번호를 확인하지 못했어.');
            if(!row.postId&&!patchCareRow(key,row.id,{postId:String(result.postId)}))throw new Error('기록 번호를 보관하지 못했어.');
            if(!current())return null;
            return callApi('apiFinishPostV221',[owner,String(result.postId)],22000);
          }).then(function(response){
            if(response===null||!current())return 'stopped';
            unwrap(response);
            if(!patchCareRow(key,row.id,null))return 'waiting';
            sent++;if(row.hold)quick++;state.careFlushFailures=0;
            return next();
          },function(error){
            var code=error&&error.code||'';
            if(code==='AUTH')return 'auth';
            if(!current())return 'stopped';
            if(['VALIDATION','CONFLICT','FORBIDDEN','NOT_FOUND','INCOMPLETE'].indexOf(code)>=0&&patchCareRow(key,row.id,{error:errorMessage(error)}))return next();
            return 'waiting';
          });
        }
        job.promise=Promise.resolve().then(next).catch(function(){return 'waiting';}).then(function(result){
          if(state.careFlush===job)state.careFlush=null;
          if(!current())return result;
          if(result==='waiting'){
            state.careFlushFailures=(state.careFlushFailures||0)+1;
            scheduleCareFlush(Math.min(120000,15000*Math.pow(2,state.careFlushFailures-1)));
          }
          if(sent){
            state.careHome=null;state.recordsStale=true;
            if(sent>quick)toast('대기 중이던 '+(sent-quick)+'건을 공유했어.');
            if(state.nursery&&careCurrent(state.nursery)&&!el('nursery').classList.contains('hidden')){
              reloadCareDay(state.nursery);
              loadCare(state.nursery,false);
              if(typeof careRefresh623==='function')careRefresh623(state.nursery);
            }
            loadHome({source:'care',force:true}).catch(function(){toast('공유는 완료됐어. 홈을 다시 불러와 줘.');});
          }
          if(result==='done')later();
          renderCareQueue();
          return result;
        });
        renderCareQueue();
        return job.promise;
      }
      // Group only for display. Retain the order used for sending and for duplicate time labels.
      function queueDisplay(rows,busy){
        var failed=[],waiting=[],labels=[];
        rows.forEach(function(row){(row.error?failed:waiting).push(row);});
        if(failed.length)labels.push('확인 필요 '+failed.length+'건');
        if(waiting.length)labels.push((busy?'전송 중 · 남은 ':'자동 전송 대기 ')+waiting.length+'건');
        return {rows:failed.concat(waiting),waiting:waiting.length,label:labels.join(' · ')};
      }
      function careQueueLabels(rows){
        var labels=new Map(),counts=new Map();
        rows.forEach(function(row){
          if(row.kind)return;
          var payload=row.payload,head=String(payload.body||'').split('\n')[0];
          var clock=/^\d\d:\d\d/.test(head)?head.slice(0,5):'',key=payload.recordDate+' '+clock;
          var label=[key,row.type,clock?head.slice(5).replace(/^\s*·\s*/,''):''].filter(Boolean).join(' · ');
          if(!counts.has(key))counts.set(key,[]);
          counts.get(key).push(row.id);labels.set(row.id,label);
        });
        counts.forEach(function(ids){
          if(ids.length>1)ids.forEach(function(id,i){labels.set(id,labels.get(id)+' · '+(i+1)+'번째');});
        });
        return labels;
      }
      function confirmCareCancel(label){
        return confirm(label+'\n이 기기에서 전송 대기를 취소할까? 이미 공유된 기록은 남아 있어.');
      }
      function renderCareQueue(){
        if(typeof renderOutbox==='function')renderOutbox();
        var root=el('careQueue'),rows=state.session?readCareQueue():[],busy=!!state.careFlush;
        var damaged=!!state.session&&careQueueDamaged();
        root.replaceChildren();root.classList.toggle('hidden',!rows.length&&!damaged);
        if(damaged)text(root,'돌봄 대기 목록을 읽지 못해 전송을 멈췄어. 기존 내용은 그대로 있어.');
        if(rows.length){
          var labels=careQueueLabels(rows),owner=currentUserId(),view=queueDisplay(rows,busy);
          var title=document.createElement('strong');text(title,view.label);root.appendChild(title);
          view.rows.forEach(function(row){
            var line=document.createElement('div'),label=document.createElement('span');line.className='duo-tools';
            text(label,labels.get(row.id)+(row.error?'\n확인 필요 · '+row.error:''));line.appendChild(label);
            if(row.error){
              var fix=reactionButton('secondary','고쳐 쓰기',function(){
                var c=state.nursery;
                if(!c||!careCurrent(c)||owner!==currentUserId()||state.careFlush)return;
                var key=careSlot643(row.type,row.draft&&row.draft.choice);
              if(c.dirty&&!rememberCare()||c.drafts[key]){toast('쓰던 '+row.type+' 입력을 먼저 정리해 줘.');return;}
                c.drafts[key]=Object.assign({type:row.type},row.draft);
                if(!storeCareSet(c)){delete c.drafts[key];toast('기기에 보관하지 못했어.');return;}
                patchCareRow(careQueueKey(),row.id,null);fillCare(c,c.drafts[key]);renderCareQueue();
              });
              fix.disabled=busy;line.appendChild(fix);
            }
            var drop=reactionButton('home-text-button','지우기',function(){
              if(owner!==currentUserId()||state.careFlush||!confirmCareCancel(labels.get(row.id)))return;
              patchCareRow(careQueueKey(),row.id,null);renderCareQueue();
            });
            drop.disabled=busy;line.appendChild(drop);root.appendChild(line);
          });
          if(view.waiting){var retry=reactionButton('secondary','지금 보내기',function(){flushCareQueue();});retry.disabled=busy||navigator.onLine===false;root.appendChild(retry);}
        }
        renderFamilyActions(state.home&&state.home.app&&state.home.app.pregnancy);
        if(typeof renderCareHome652==='function')renderCareHome652();
      }
      function saveCare(){
        var c=state.nursery;if(!c||!careCurrent(c)||Date.now()-(c.savedAt||0)<900)return;
        if(!c.dirty){el('careTime').value=careNow();el('careDate').value=today();syncCareControls(c);}
        var payload,draft=careSnapshot();
        try{payload=carePayload(draft);}catch(error){
          if(c.type==='인수인계'&&!draft.memo.trim())el('careMemoDetails629').open=true;
          text(el('careStatus'),error.message);return;
        }
        if(!queueCare(payload,draft)){
          text(el('careStatus'),careQueueDamaged()?'돌봄 대기 목록을 읽지 못해 보내지 않았어. 입력은 그대로 있어.':'이 기기에 보관할 수 없어서 보내지 않았어. 입력은 그대로 있어. 저장 공간을 확인해 줘.');return;
        }
        c.savedAt=Date.now();
        // 보낼 기록은 대기열에 있으니 바로 다음 기록을 쓸 수 있게 입력칸을 연다.
        if(!c.drafts[slot643(c)])c.drafts[slot643(c)]=draft;
        clearCareType(c,true);
        text(el('careStatus'),'두 사람의 기록에 공유 중…');
        return flushCareQueue().then(function(result){
          if(!careCurrent(c))return;
          var left=careWaiting();
          text(el('careStatus'),result==='auth'?'로그인이 만료됐어. 이 기기에 보관했으니 다시 로그인하면 보낼게.'
            :left?'이 기기에 보관했어 · 연결되면 자동으로 보낼게. 이어서 다른 기록을 남겨도 돼.'
            :readCareQueue().length?'보내지 못한 기록이 있어. 전송 대기를 확인해 줘.'
            :c.dirty?'공유 완료 · 지금 입력 중인 내용은 아직 공유 전이야.':'공유 완료 · 기록 탭에서도 볼 수 있어.');
        });
      }
      // 한날의 공유 합계는 목록 페이지, 보기 필터, 아직 전송하지 않은 입력과 분리한다.
      function validCareDay(data,day){
        return !!data&&data.day===day&&validCareTotals(data,1);
      }
      function validCareTotals(data,days){
        var n=data.sleeps,t=data.sleepMinutes,extra=data.sleepOverlapMinutes;
        if(extra!==undefined&&(!Number.isSafeInteger(extra)||extra<0||t>(days||1)*1440||
          !Number.isSafeInteger(t+extra)||t+extra>n*1440||extra>t*(n-1)))return false;
        var counts=['feeds','milkMissing','meals','foodMissing','diapers','wet','dirty','sleeps','sleepMinutes','legacy'];
        return counts.every(function(k){return Number.isSafeInteger(data[k])&&data[k]>=0;})&&
          [data.milkMl,data.foodGrams].every(function(n){return Number.isFinite(n)&&n>=0;})&&
          data.milkMissing<=data.feeds&&data.foodMissing<=data.meals&&data.wet<=data.diapers&&data.dirty<=data.diapers&&
          (data.feeds>data.milkMissing||!data.milkMl)&&(data.meals>data.foodMissing||!data.foodGrams)&&
          (n?t>0&&t+(extra||0)>=n:!t);
      }
      function renderCareDay(data){
        text(el('careDailyNote'),renderCareTotals(data,el('careDailyBody'),false));
      }
      function sleepDuration644(n){
        return [n>=60?Math.floor(n/60)+'시간':'',n%60?n%60+'분':''].filter(Boolean).join(' ');
      }
      function renderCareTotals(data,body,monthly){
        var notes=[];
        body.replaceChildren();
        function row(name,total,detail){
          var line=document.createElement('div'),label=document.createElement('span'),value=document.createElement('strong');
          line.className='care-daily-row';text(label,name);text(value,total);line.append(label,value);
          if(detail){
            var sub=document.createElement('small');text(sub,detail);line.appendChild(sub);
          }
          body.appendChild(line);
        }
        function feed(name,count,sum,unit,missing){
          var total=count+'회'+(count>missing?' · '+sum+' '+unit:'');
          row(name,total,missing?'양 미입력 '+missing+'회':'');
        }
        if(data.feeds||data.meals||data.diapers||data.sleeps){
          feed('수유',data.feeds,data.milkMl,'mL',data.milkMissing);
          feed('이유식',data.meals,data.foodGrams,'g',data.foodMissing);
          row('기저귀',data.diapers+'회',data.diapers?'소변 '+data.wet+'회 · 대변 '+data.dirty+'회':'');
          var minutes=data.sleepMinutes,extra=data.sleepOverlapMinutes;
          row('수면',data.sleeps+(extra?'건':'회')+(minutes?' · '+sleepDuration644(minutes):''),
            extra?'중복 '+sleepDuration644(extra)+' 제외':'');
          if(data.milkMissing||data.foodMissing)notes.push('양은 입력한 기록만 더했어.');
          if(data.sleeps)notes.push(monthly?'수면은 이달에 걸친 시간만 더했어.':'수면은 이날에 걸친 시간만 더했어.');
        }else notes.push(monthly?'이달은 합산할 공유 기록이 없어.':'이날은 합산할 공유 기록이 없어.');
        if(data.legacy)notes.push('이전 방식으로 쓴 글 '+data.legacy+'건은 합계에서 뺐어.');
        return notes.join(' ');
      }
      function loadCareDay(c,day,defer){
        if(!c||!careCurrent(c)||state.logoutBusy||el('nursery').classList.contains('hidden'))return;
        var field=el('careSummaryDay'),now=today(),body=el('careDailyBody'),note=el('careDailyNote'),retry=el('careDayRetry');
        if(!isFinite(calendarDay(day))||day<'2000-01-01'||day>now){
          field.value=c.day||now;
          toast('2000년부터 오늘까지의 날짜를 골라 줘.');return;
        }
        var job=c.dayJob={defer:!!defer};
        function active(){return careCurrent(c)&&!state.logoutBusy&&c.dayJob===job&&!el('nursery').classList.contains('hidden');}
        function paint(change){
          var restore=careListAnchor();
          change();restore();
        }
        function failed(){
          if(!active())return;
          paint(function(){
            var message=navigator.onLine===false?'연결되면 다시 확인할게.':'하루 요약을 불러오지 못했어.';
            text(note,message+(c.hasDay?' 마지막으로 확인한 합계야.':''));
            show(retry);
          });
        }
        paint(function(){
          if(defer||c.day!==day){c.hasDay=false;body.replaceChildren();}
          c.day=day;field.min='2000-01-01';field.max=now;field.value=day;
          el('carePrevDay').disabled=day===field.min;
          el('careNextDay').disabled=day===now;
          el('careToday').disabled=day===now;
          text(retry,defer?'하루 요약 보기':'하루 요약 다시 불러오기');
          if(defer){text(note,'');show(retry);return;}
          hide(retry);
          text(note,c.hasDay?'지난 합계 · 새로 확인 중…':'하루 요약 확인 중…');
        });
        if(defer)return;
        if(navigator.onLine===false){failed();return;}
        return pagedRequest('care_day',{day:day}).then(function(data){
          if(!active())return;
          if(!validCareDay(data,day))return failed();
          paint(function(){renderCareDay(data);c.hasDay=true;});
        }).catch(failed);
      }
      function stepCareDay(by){
        var c=state.nursery;
        if(!c||!c.day)return;
        var day=new Date(c.day+'T00:00:00Z');
        day.setUTCDate(day.getUTCDate()+by);
        return loadCareDay(c,day.toISOString().slice(0,10));
      }
      function careListAnchor(){
        var sheet=el('nursery').querySelector('.sheet'),list=el('careList');
        var top=sheet.querySelector('.sheet-head').getBoundingClientRect().bottom;
        var bottom=sheet.getBoundingClientRect().bottom,anchors=[];
        if(list.getBoundingClientRect().top>top)return function(){};
        Array.from(list.children).some(function(row){
          var rect=row.getBoundingClientRect();
          if(rect.top>=bottom)return true;
          if(rect.bottom>top)anchors.push({id:row.dataset.carePost,y:rect.top});
        });
        return function(){
          var rows=Array.from(list.children);
          anchors.some(function(anchor){
            var row=rows.find(function(n){return n.dataset.carePost===anchor.id;});
            if(!row)return false;
            sheet.scrollTop+=row.getBoundingClientRect().top-anchor.y;return true;
          });
        };
      }
      function loadCare(c,more,defer){
        if(!c||!careCurrent(c))return;
        var seq=++c.seq,filter=el('careFilter').value,button=el('careMore');
        if(defer||c.filter!==filter){
          c.filter=filter;c.posts=[];c.offset=0;c.revision='';c.retryCount=0;
          el('careList').replaceChildren();hide(button);
        }
        if(defer){
          c.total=0;
          el('careSummary').replaceChildren(reactionButton('home-text-button','최근 돌봄과 기록 보기 ›',function(){
            if(current())loadCare(c,false);
          }));
          text(button,'육아 기록 보기');button.disabled=false;show(button);return;
        }
        var target=c.retryCount||(more?c.offset+40:Math.max(40,Math.ceil(c.offset/40)*40)),tries=0,changed=false;
        function current(){return careCurrent(c)&&seq===c.seq&&filter===el('careFilter').value;}
        function restart(){
          if(tries>=3){changed=true;throw new Error('changed');}
          return read(false);
        }
        function read(append){
          tries++;
          var rows=append?c.posts.slice():[],ids=new Set(rows.map(function(p){return p.id;}));
          var revision=append?c.revision:'',total=append?c.total:undefined;
          function part(offset){
            var args={filters:{query:'[육아]'+(filter==='전체'?'':' '+filter)},offset:offset,limit:Math.min(40,target-offset)};
            return pagedRequest('search_posts',args).then(function(page){
              if(!current())return null;
              if(!page||!Array.isArray(page.posts))throw new Error('missing');
              if(offset&&(!revision||revision!==page.revision||total!==page.total))return restart();
              revision=page.revision;total=page.total;
              for(var i=0;i<page.posts.length;i++){
                var p=page.posts[i];
                if(!/^\[육아\] (수유|기저귀|수면|성장|인수인계)$/.test(p.title)||!p.body)continue;
                if(filter!=='전체'&&p.title!=='[육아] '+filter)continue;
                if(ids.has(p.id))return restart();
                rows.push(p);ids.add(p.id);
              }
              // 원본 검색은 메모의 일치 항목도 포함하므로 화면 건수가 아닌 서버 기준으로 이동한다.
              var next=offset+page.posts.length;
              if(page.hasMore){
                if(!page.posts.length||Number(page.nextOffset)!==next||!revision)return restart();
                if(next<target)return part(next);
              }
              return {rows:rows,offset:next,revision:revision,total:total,more:page.hasMore,last:page.posts[page.posts.length-1]};
            });
          }
          return part(append?c.offset:0);
        }
        if(!c.posts.length)text(el('careSummary'),'공유 기록 확인 중…');
        button.disabled=true;
        return read(!!(more&&!c.retryCount&&c.offset&&c.revision)).then(function(result){
          if(!current()||!result)return false;
          var restore=careListAnchor();
          function stamp(p){return p.recordDate+' '+p.body.slice(0,5);}
          c.posts=result.rows.sort(function(a,b){return stamp(b).localeCompare(stamp(a));});
          c.offset=result.offset;c.revision=result.revision;c.total=result.total;c.retryCount=0;
          button.disabled=false;text(button,'이전 기록 더 보기');
          button.classList.toggle('hidden',!result.more);
          renderCareList(c.posts);
          renderCareSummary(result,filter,current);
          restore();return true;
        }).catch(function(){
          if(!current())return false;
          var restore=careListAnchor();
          c.retryCount=target;
          text(el('careSummary'),(changed?'목록이 바뀌었어.':'새 기록을 확인하지 못했어.')+(c.posts.length?' 마지막으로 확인한 목록이야.':'')+' 다시 불러와 줘.');
          button.disabled=false;text(button,'다시 불러오기');show(button);
          restore();return false;
        });
      }
      function renderCareList(posts){
        var list=el('careList');list.replaceChildren();
        posts.forEach(function(p){
            var type=p.title.slice(5),who=p.authorId===currentUserId()?'나':p.authorName||'가족';
            var entry=document.createElement('article'),head=document.createElement('b'),body=document.createElement('p');
            text(head,p.recordDate+' · '+type+' · '+who);text(body,p.body);entry.append(head,body);
            entry.dataset.carePost=p.id;entry.appendChild(reactionButton('home-text-button care-talk','대화 보기 ›',function(){
              openDiscussion(p.id,'',{back:'nursery',write:true});
            }));
            if(type==='성장'){
              var photos=document.createElement('button');photos.type='button';photos.className='home-text-button';
              text(photos,'이날 사진 보기 ›');
              photos.onclick=function(){
                if(!closeNursery())return;
                openMemories(p.recordDate);
              };
              entry.appendChild(photos);
            }
            list.appendChild(entry);
        });
      }
      function renderCareSummary(result,filter,current){
        var latest=new Map(),pending=[];
        var types=filter==='전체'?['수유','기저귀','수면','성장','인수인계']:[filter];
        types.forEach(function(type){
          var match=latestCareEntry(result.rows,type);
          if(match)latest.set(type,match);
          // 홈에서 같은 시점의 마지막 기록을 이미 확인했으면 다시 검색하지 않는다.
          var home=state.careHome,known=home&&home.token===state.session.token&&home.checked&&home.checked[type];
          if(known&&known.revision===result.revision&&known.id===(match?match.id:null))return;
          // 더 늦은 시각의 기록이 남은 페이지에 있을 수 있다.
          if(result.more&&['수유','기저귀','수면'].includes(type)&&(!match||result.last.recordDate>=match.recordDate)){
            var offset=filter==='전체'?0:result.offset;
            pending.push(fetchCareType(type,current,offset,match,result.revision).then(function(p){
              if(p)latest.set(type,p);
              return true;
            }).catch(function(){return false;}));
          }
        });
        function paint(note){
          var summary=[];
          latest.forEach(function(p,type){
            var who=p.authorId===currentUserId()?'나':p.authorName||'가족';
            summary.push(type+' · '+who+'　'+(p.recordDate===today()?'오늘':p.recordDate.slice(5))+' '+p.body.split('\n')[0]+(type==='인수인계'?' · '+p.body.slice(6,66):''));
          });
          var message=summary.join('\n')||(result.more?'아직 조건에 맞는 공유 기록이 없어.':'표시할 공유 기록이 없어.');
          text(el('careSummary'),message+(note?'\n'+note:''));
        }
        paint(pending.length?'최신 시각 확인 중…':result.more?'목록 아래에서 더 보기':'');
        if(pending.length)Promise.all(pending).then(function(done){
          if(!current())return;
          var restore=careListAnchor();
          paint(done.includes(false)?'일부 최신 시각은 확인하지 못했어. 불러온 기록 기준이야.':'목록 아래에서 더 보기');
          restore();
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
        if(typeof bindCarePanel623==='function')bindCarePanel623();
        el('homeLabor').onclick=el('resumeLabor').onclick=openLaborTimer;
        el('homeNotes').onclick=function(){openCheckupNotes();};
        el('retryItems').onclick=function(){refreshHomeSummaryChecklist(true);};
        el('openNursery').onclick=el('nurseryMore').onclick=openNursery;
        el('reportMore652').onclick=function(){openNursery('',true);careOpen623('growth');};
        el('careClose').onclick=function(){closeFamilyEditor('nursery');};el('careSave').onclick=saveCare;
        el('careFilter').onchange=function(){loadCare(state.nursery,false);};
        el('careRefresh').onclick=function(){
          var c=state.nursery;
          if(!c||!careCurrent(c))return;
          reloadCareDay(c);loadCare(c,false);
          if(typeof careRefresh623==='function')careRefresh623(c);
        };
        el('careShowDay').onclick=function(){
          var c=state.nursery;
          if(c&&c.dayJob&&c.dayJob.defer)reloadCareDay(c);
          el('careDailyTitle').focus({preventScroll:true});
          el('careDaily').scrollIntoView({block:'start'});
        };
        el('careReturn629').onclick=function(){
          el('careTypes').querySelector('[aria-pressed=true]').focus({preventScroll:true});
          el('careFields').scrollIntoView({block:'start'});
        };
        el('careFields').onkeydown=function(e){
          if(e.key!=='Enter'||e.isComposing||e.keyCode===229||e.target.inputMode!=='decimal')return;
          e.preventDefault();
          el('carePreview').focus({preventScroll:true});
          el('carePreview').scrollIntoView({block:'center'});
        };
        el('carePrevDay').onclick=function(){stepCareDay(-1);};
        el('careNextDay').onclick=function(){stepCareDay(1);};
        el('careSummaryDay').onchange=function(){loadCareDay(state.nursery,this.value);};
        el('careToday').onclick=function(){loadCareDay(state.nursery,today());};
        function reloadDay(){
          reloadCareDay(state.nursery);
        }
        el('careDayRetry').onclick=reloadDay;
        window.addEventListener('online',function(){
          var c=state.nursery;
          if(c&&!(c.dayJob&&c.dayJob.defer))reloadDay();
        });
        document.addEventListener('visibilitychange',function(){refreshCareClock();});
        el('careMore').onclick=function(){loadCare(state.nursery,true);};
        el('careSchedule').onclick=function(){careAppointment('');};
        el('careVaccine').onclick=function(){careAppointment('예방접종');};
        el('careExam').onclick=function(){careAppointment('영유아 검진');};
        el('carePhotos').onclick=function(){if(closeNursery())openMemories();};
        el('careClear').onclick=function(){
          var c=state.nursery;
          if(!confirm(slot643(c)+' 입력만 지울까? 이미 공유된 글은 기록 탭에 남아.'))return;
          clearCareType(c);renderFamilyActions(state.home&&state.home.app.pregnancy);
        };
        el('careFields').oninput=function(event){
          refreshCareClock(event.target);
          return rememberCare();
        };
        el('careChoice').onchange=function(){
          var c=state.nursery,d=c&&c.drafts[slot643(c)];
          if(c&&(!d||d.choice!==el('careChoice').value)){
            refreshCareClock(el('careChoice'));rememberCare();
          }
        };
        document.querySelectorAll('[data-care]').forEach(function(b){
          b.onclick=function(){
            if(b.dataset.care===state.nursery.type)return;
            switchCare(state.nursery,b.dataset.care);
          };
        });
      }

      function storeCareSet(c){
        var first=c.drafts[slot643(c)]||Object.values(c.drafts)[0];
        return first?storageSet(nurseryKey(),JSON.stringify(Object.assign({},first,{drafts:c.drafts}))):removeDeviceDraft(nurseryKey());
      }
      function clearCareType(c,shared){
        var key=slot643(c),old=c.drafts[key];
        delete c.drafts[key];
        if(!storeCareSet(c)){if(old)c.drafts[key]=old;toast('이 기기의 초안을 정리하지 못했어.');return false;}
        // 공유 후에는 이전 종류만 유지한다. 다른 종류의 미전송 메모를 다음 공유에 섞지 않는다.
        fillCare(c,shared||key==='이유식'?{choice:old&&old.choice}:null,c.type);
        var drafts=Object.keys(c.drafts);
        if(drafts.length)text(el('careStatus'),drafts.join(' · ')+' 초안은 해당 종류를 누르면 열려.');
        return true;
      }
      function switchCare(c,type){
        if(c.dirty&&!rememberCare())return;
        var draft=c.drafts[type]||(type==='수유'&&c.drafts['이유식']);
        fillCare(c,draft||null,type);
        if(Object.keys(c.drafts).length)text(el('careStatus'),(draft?'초안을 열었어. ':'')+'보관 중 · '+Object.keys(c.drafts).join(' · '));
      }
