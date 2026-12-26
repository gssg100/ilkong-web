      function settingsPage(group){
        var root=el('settings'),nav=el('settingsNav'),previous=state.settingsGroup;
        state.settingsGroup=group||'';
        var active=nav.querySelector('[data-setting="'+state.settingsGroup+'"]');
        root.querySelectorAll('.settings > [data-page]').forEach(function(panel){
          panel.classList.toggle('hidden',panel.dataset.page!==state.settingsGroup);
        });
        nav.classList.toggle('hidden',!!active);
        el('settingsBack').classList.toggle('hidden',!active);
        text(el('settingsTitle'),active?active.textContent:'이 기기 설정');
        root.querySelector('.sheet').scrollTop=0;
        if(group==='notify')checkPushSubscriptionStatus();
        if(group==='drafts'){el('familyDrafts').open=true;renderDraftInbox();}
        if(group!=='account')['pinCurrent','pinNew','pinNew2'].forEach(function(id){el(id).value='';});
        var target=active?el('settingsBack'):nav.querySelector('[data-setting="'+(previous||'')+'"]');
        if(target)target.focus({preventScroll:true});
      }
      function latestCareEntry(posts,type){
        return posts.filter(function(p){
          return p.title==='[육아] '+type&&/^\d{4}-\d{2}-\d{2}$/.test(p.recordDate)&&/^([01]\d|2[0-3]):[0-5]\d/.test(p.body);
        }).sort(function(a,b){return (b.recordDate+b.body.slice(0,5)).localeCompare(a.recordDate+a.body.slice(0,5));})[0];
      }
      function updateCareHome(born,force){
        el('homeCareLast').classList.toggle('hidden',!born);
        if(!born||!state.session){
          state.careHome=null;
          if(typeof syncEmptyCare==='function')syncEmptyCare(false);
          return;
        }
        var token=state.session.token,prev=state.careHome,revision=state.revision;
        if(!force&&prev&&prev.token===token&&prev.revision===revision&&prev.day===today()&&(prev.busy||Date.now()-prev.at<60000))return;
        if(typeof syncEmptyCare==='function')syncEmptyCare(false);
        var model=state.careHome={token:token,revision:revision,day:today(),started:Date.now(),busy:true};
        var types=['수유','기저귀','수면'],root=el('careLastRows');
        if(!prev||prev.token!==token)root.replaceChildren();
        el('careHomeRefresh').disabled=true;
        text(el('careLastStatus'),'최근 돌봄을 확인하는 중…');
        // The library sorts by date and posting time. Compare the actual event
        // clock in the post body, including earlier entries added out of order.
        // 교대 화면과 공유하는 값에는 시각과 표시용 정보만 남긴다.
        model.checked={};
        model.requests=types.map(function(type){
          return fetchCareType(type,function(){return state.careHome===model;},0,null,null,function(revision,p){
            model.checked[type]={revision:revision,id:p?p.id:null};
          }).then(function(p){
            return p?{id:p.id,body:p.body.slice(0,5),recordDate:p.recordDate,authorId:p.authorId,authorName:p.authorName}:null;
          }).catch(function(){return false;});
        });
        return Promise.all(model.requests).then(function(results){
          if(state.careHome!==model||!state.session||state.session.token!==token)return;
          model.busy=false;model.at=Date.now();model.clock=careNow();model.failed=results.includes(false);
          root.replaceChildren();
          results.forEach(function(p,i){
            var button=document.createElement('button'),label=document.createElement('span'),time=document.createElement('strong'),who=document.createElement('small');
            button.type='button';label.textContent=types[i];
            time.textContent=p?p.body.slice(0,5):p===false?'확인 실패':'기록 없음';
            who.textContent=p?(p.recordDate===today()?'오늘':p.recordDate.slice(5))+' · '+(p.authorId===currentUserId()?'나':p.authorName||'가족'):'';
            button.append(label,time,who);
            button.onclick=function(){openNursery(types[i]);};
            root.appendChild(button);
          });
          el('careHomeRefresh').disabled=false;
          text(el('careLastStatus'),model.failed?'일부 기록 확인 실패 · 다시 확인해 줘.':model.clock+' 확인 · 한국 시간');
          if(typeof syncEmptyCare==='function')syncEmptyCare(results.every(function(p){return p===null;}));
        });
      }
      function renderNoteProgress(){
        var date=el('noteScheduleDate').value,stored=noteState.scheduleBase||'';
        text(el('jumpSchedule'),'일정 · '+(state.checkupBusy?'저장 중':noteState.scheduleFailed?'저장 실패':date!==stored?'미저장':date?'저장됨':'미정'));
        text(el('jumpNote'),'노트 · '+(noteState.busy?'저장 중':noteState.loading?'확인 중':noteState.error||noteState.conflict?'확인 필요':noteFormDirty()?'미저장':noteState.editingId?'저장됨':'새 노트'));
      }
      function bookCounts(posts,from,to){
        var count=0,images=0,usable=0;
        posts.forEach(function(p){
          if(p.recordDate>=from&&p.recordDate<=to){
            count++;var n=(p.images||[]).length;images+=n;usable+=Math.min(4,n);
          }
        });
        return {count:count,images:images,usable:Math.min(110,usable)};
      }
      function estimateBook(){
        var from=el('bookFrom').value,to=el('bookTo').value;
        var stats=bookCounts(state.home&&state.home.posts||[],from,to);
        var note=!from||!to?'기간을 선택해 줘.':from>to?'시작일이 끝일보다 늦어.':
          (state.hasMore?'현재 불러온 범위 · ':'')+'기록 '+stats.count+'개 · 사진 '+stats.images+'장'+(stats.usable<stats.images?' · 최대 '+stats.usable+'장 수록':'')+(stats.count>120?' · 120개 이하로 기간을 나눠 줘.':'');
        text(el('bookEstimate'),note);
        el('makeBook').disabled=bookBusy||!from||!to||from>to||stats.count>120;
        return stats;
      }
      function bindExperience(){
        el('settingsNav').onclick=function(e){
          var b=e.target.closest('[data-setting]');if(b)settingsPage(b.dataset.setting);
        };
        el('settingsBack').onclick=function(){settingsPage('');};
        el('careHomeRefresh').onclick=function(){updateCareHome(true,true);};
        el('libraryResetNow').onclick=function(){
          resetLibraryFilters();
          el('toggleLibraryFilters').focus({preventScroll:true});
        };
        el('jumpSchedule').onclick=function(){el('noteScheduleDate').focus();};
        el('jumpNote').onclick=function(){el('noteQuestions').focus();};
        el('noteScheduleDate').oninput=function(){noteState.scheduleFailed=false;renderNoteProgress();};
        ['bookFrom','bookTo'].forEach(function(id){el(id).oninput=function(){el('bookResult').replaceChildren();text(el('bookStatus'),'');estimateBook();};});
        el('guidebook').addEventListener('click',function(event){
          var summary=event.target.closest('summary');
          if(summary&&summary.id!=='guidePastTitle')state.lastGuide=summary;
        });
        el('guideResume').onclick=function(){
          if(!state.lastGuide)return;
          el('guidePast').open=true;state.lastGuide.parentElement.open=true;state.lastGuide.focus();state.lastGuide.scrollIntoView({block:'start'});
        };
      }

        function fetchCareType(type,active,offset,best,revisionSeen,checked){
          return pagedRequest('search_posts',{filters:{query:'[육아] '+type},offset:offset,limit:40}).then(function(page){
            if(!active()||!page||!Array.isArray(page.posts)||(revisionSeen&&revisionSeen!==page.revision))throw new Error();
            var match=latestCareEntry(best?[best].concat(page.posts):page.posts,type);
            var last=page.posts[page.posts.length-1];
            if(page.hasMore&&(!match||!last||last.recordDate>=match.recordDate)){
              if(!(page.nextOffset>offset)||offset>=160)throw new Error();
              return fetchCareType(type,active,page.nextOffset,match,page.revision,checked);
            }
            if(checked)checked(page.revision,match);
            return match;
          });
        }
