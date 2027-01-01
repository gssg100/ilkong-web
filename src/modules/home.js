      function homeAgendaEntries(pregnancy,plan,todayKey){
        var now=calendarDay(todayKey), data=plan&&plan.data||{};
        var entries=(data.tasks||[]).filter(function(task){
          return !task.done&&isFinite(calendarDay(task.dueDate));
        }).map(function(task){
          return {kind:'tasks',id:task.id,title:task.title,date:task.dueDate,detail:[task.owner,
            task.certainty==='confirmed'?'':task.certainty==='conditional'?'조건부':'확인 필요'].filter(Boolean).join(' · ')};
        });
        var checkup=pregnancy&&pregnancy.valid!==false&&pregnancy.phase!=='BORN'&&pregnancy.checkupDate;
        if(calendarDay(checkup)>=now) entries.push({kind:'checkup',title:'검진',date:checkup,detail:''});
        if(data.serviceStart&&data.bookingStatus!=='finished'){
          var service=preparationServiceDates(data.serviceStart,data.serviceDays,data.excludedDates).find(function(date){return date>=todayKey;});
          if(service) entries.push({kind:'care',title:'산후도우미',date:service,detail:data.dateCertainty==='confirmed'?'확정 일정':'예상 일정'});
        }
        return entries.sort(function(a,b){ return a.date.localeCompare(b.date); });
      }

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
          remember();hide(card);el('homeAllTasks').focus({preventScroll:true});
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

      function renderHomeAgenda(pregnancy){
        var root=el('homeAgenda'); if(!root) return;
        var context=state.session&&preparationState.owner===state.session.token?preparationState:null;
        var plan=context&&context.plan, error=!!(context&&context.planError), loaded=!!(context&&context.planAt);
        var date=today(), entries=homeAgendaEntries(pregnancy,plan,date);
        renderHomeMonth(date);
        var todayEntries=entries.filter(function(entry){ return entry.date===date; });
        todayEntries.sort(function(a,b){return Number(b.kind==='checkup')-Number(a.kind==='checkup');});
        var overdue=entries.filter(function(entry){ return entry.date<date; });
        var checkup=entries.find(function(entry){return entry.kind==='checkup'&&entry.date>date;});
        var upcoming=entries.filter(function(entry){ return entry.date>date&&entry.kind!=='checkup'; });
        var next=el('upcomingCheckup');
        if(next){
          next.classList.toggle('hidden',!checkup);
          if(checkup){
            var left=calendarDay(checkup.date)-calendarDay(date);
            text(next,'다음 검진 · '+checkup.date.slice(5).replace('-','월 ')+'일  D-'+left+'  ›');
          }
        }
        var groups=[
          {title:'오늘 '+todayEntries.length+'개',today:true,entries:todayEntries.slice(0,2),extra:todayEntries.slice(2)},
          {title:'다음 일정',entries:upcoming.slice(0,1),extra:upcoming.slice(1)},
          {title:'날짜가 지난 할 일 '+overdue.length+'개',entries:overdue.slice(-2).reverse(),extra:overdue.slice(0,-2).reverse(),past:true}
        ];
        var undated=(plan&&plan.data.tasks||[]).filter(function(t){return !t.done&&!t.dueDate;}).length;
        var signature=JSON.stringify([groups,undated]);
        if(root.dataset.agenda!==signature){
          root.dataset.agenda=signature;
          root.textContent='';
          groups.forEach(function(group){
            if(!group.entries.length) return;
            var section=document.createElement(group.past?'details':'section'); section.className='home-agenda-group'+(group.today?' today643':'');
            var title=document.createElement(group.past?'summary':'h3'); title.textContent=group.title; section.appendChild(title);
            function appendRow(entry,container){
              var button=document.createElement('button'); button.type='button'; button.className='home-agenda-row';
              var name=document.createElement('strong'); name.textContent=entry.title;
              var detail=document.createElement('small'); detail.textContent=[group.today?'':formatKoreanDate(entry.date),entry.detail].filter(Boolean).join(' · ');
              var arrow=document.createElement('span'); arrow.textContent='›'; arrow.setAttribute('aria-hidden','true');
              button.appendChild(name);if(detail.textContent)button.appendChild(detail);button.appendChild(arrow);
              button.addEventListener('click',function(){
                if(entry.kind==='checkup') openCheckupNotes(entry.date);
                else openChecklist(entry.kind,entry.id);
              });
              container.appendChild(button);
            }
            group.entries.forEach(function(entry){appendRow(entry,section);});
            if(group.extra&&group.extra.length){
              var more=document.createElement('details'),label=document.createElement('summary');
              label.className='home-text-button';label.textContent=(group.past?'지난 할 일 ':group.today?'오늘 일정 ':'다음 일정 ')+group.extra.length+'개 더 보기';
              more.appendChild(label);group.extra.forEach(function(entry){appendRow(entry,more);});section.appendChild(more);
            }
            root.appendChild(section);
          });
        }
        if(undated&&!root.querySelector('.undated-link'))root.appendChild(reactionButton('home-text-button undated-link','날짜 미정 '+undated+'개 ›',function(){openChecklist('tasks','','undated');}));
        var status=error?(loaded?'마지막으로 확인한 일정이야. 최신 일정을 확인하지 못했어.':'일정·할 일을 불러오지 못했어.')
          :!loaded?'일정·할 일을 확인하는 중…':!entries.length?'날짜가 잡힌 할 일이나 일정이 없어.'
          :todayEntries.length===0?'오늘로 잡힌 일정은 없어.':'';
        var showCheckup=!!(pregnancy&&pregnancy.valid!==false&&pregnancy.phase!=='BORN'&&!pregnancy.checkupDate);
        var empty=loaded&&!error&&!entries.length&&!undated;
        var summary=el('homeSummary');
        if(summary&&summary.classList)summary.classList.toggle('agenda-empty629',!!empty);
        // Keep handover first. Put dated entries before shortcuts, with matching keyboard order.
        if(summary&&summary.parentElement&&!summary.contains(document.activeElement)){
          var updates=el('homeUpdates'),priority=!!entries.length;
          if(priority&&summary.parentElement!==updates)updates.insertBefore(summary,el('summaryChecklist').parentElement);
          else if(!priority&&summary.parentElement===updates)updates.after(summary);
        }
        var add=el('addAgenda629');
        if(add&&add.classList)add.classList.toggle('hidden',!empty||!plan);
        if(empty)status='';
        text(el('homeAgendaStatus'),status);
        el('homeAgendaStatus').classList.toggle('hidden',!status);
        el('homeAgendaRetry').classList.toggle('hidden',!error);
        el('summaryCheckup').classList.toggle('hidden',!showCheckup);
      }

      function syncEmptyCare(empty){
        var box=el('homeCareLast'),button=el('openNursery');
        box.dataset.empty=empty?'yes':'no';
        if(!state.session||readNursery()||readCareQueue().length)return;
        text(button,empty?'첫 돌봄 기록 ›':'돌봄 기록 ›');
      }

      function refreshHomeAgenda(force){
        if(!state.session||state.logoutBusy) return;
        var owner=preparationOwner();
        if(preparationState.saving) return;
        if(preparationState.planLoading){
          var seq=preparationState.planSeq,pending=preparationState.planPromise;
          if(!pending||force!==true&&preparationState.planRevision===state.revision)return pending;
          // 저장본과 실제 홈의 버전이 다르면 앞선 요청이 끝난 뒤 새 버전으로 한 번만 읽는다.
          return pending.then(function(){
            if(state.session&&state.session.token===owner&&seq===preparationState.planSeq)return refreshHomeAgenda(force);
          });
        }
        var now=Date.now();
        if(force!==true&&preparationState.planRevision===state.revision&&now-preparationState.planRequestedAt<90000) return;
        return loadPreparationPlan();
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
