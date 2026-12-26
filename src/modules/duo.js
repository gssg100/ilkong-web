      // Two-person views. Only explicit actions can publish a draft or claim a task.
      function duoNode(tag,label,cls){
        var node=document.createElement(tag);node.className=cls||'';node.textContent=label||'';return node;
      }
      function duoButton(label,fn,cls){return reactionButton(cls||'secondary',label,fn);}
      function resetDuo(){
        resetYear();resetExpenses();
        el('sharedChanges').open=false;state.changeReturn=null;el('monthBody').inert=false;state.shiftJob=state.monthJob=state.changeJob=state.photoSearch=null;
        ['shiftBody','monthBody','noteActions','changeList','partnerLine'].forEach(function(id){el(id).replaceChildren();});
        ['shiftSheet','monthSheet','partnerLine','sharedChanges','restorePhotoSearch'].forEach(function(id){hide(el(id));});
        el('partnerLine').onclick=null;
        document.querySelectorAll('[data-changes]').forEach(function(box){box.checked=false;});
      }
      function bindDuo(){
        el('yearMoreMenu').onclick=function(){hide(el('moreSheet'));openYear('','moreSheet');};
        el('expenseMore').onclick=function(){hide(el('moreSheet'));openExpenses('','moreSheet');};
        el('yearClose').onclick=closeYear;el('yearRefresh').onclick=refreshYear;
        el('expenseClose').onclick=closeExpenses;el('expenseRefresh').onclick=refreshExpenses;
        el('libraryCompose').onclick=openComposer;
        el('offlineOpen').onclick=function(){viewQueuedPost(firstQueuedPost());};
        el('restorePhotoSearch').onclick=restorePhotoSearch;
        el('shiftMore').onclick=function(){openShortcut('shift',true);};
        el('monthMore').onclick=function(){openShortcut('month',true);};
        el('homeShift').onclick=function(){openShift();};
        el('shiftBody').addEventListener('click',function(e){
          if(e.target.closest('button')&&state.shiftJob&&state.shiftJob.at&&Date.now()-state.shiftJob.at>300000){
            e.stopImmediatePropagation();toast('5분이 지나 최신 내용으로 갱신했어. 확인 후 다시 눌러 줘.');openShift(state.sheetReturn.shiftSheet,true);
          }
        },true);
        el('shiftClose').onclick=function(){closeOverlaySheet('shiftSheet');};
        el('shiftRefresh').onclick=function(){openShift(state.sheetReturn.shiftSheet,true);};
        el('monthClose').onclick=closeMonth;
        el('monthRefresh').onclick=function(){if(state.monthJob)openMonth(state.monthJob.key,state.sheetReturn.monthSheet);};
        document.querySelectorAll('[data-changes]').forEach(function(box){
          box.onchange=function(){
            if(!storageSet('ilkong_updates_'+currentUserId()+'_'+box.dataset.changes,box.checked?'1':'0')){
              box.checked=!box.checked;toast('기기에 선택을 저장하지 못했어.');
            }
          };
        });
      }
      function startPhotoSearch(){
        var raw=el('searchInput').value,here=state.activeTab==='records',cache=pagedCache('records');
        if(state.photoSearch&&state.recordView==='photos')return;
        var returning=here||!!(cache&&state.tabViews&&state.tabViews.records&&cache.signature===pagedSignature('records'));
        if(!returning&&!raw.trim()&&!state.searchQuery&&!state.catFilter&&!state.monthFilter&&!state.rangeFrom&&!state.rangeTo&&!state.recordFavorite&&!state.recordTrip&&state.recordSegment==='ALL')return;
        var data=state.photoSearch={owner:currentUserId(),raw:raw,searchQuery:raw.trim().toLowerCase(),count:20};
        ['recordView','catFilter','monthFilter','rangeFrom','rangeTo','recordSegment','recordFavorite','recordTrip'].forEach(function(k){data[k]=state[k];});
        if(data.searchQuery===state.searchQuery&&cache&&cache.signature===pagedSignature('records')){
          data.count=Math.max(20,cache.posts.length);
          data.view=here?captureFeedView():state.tabViews&&state.tabViews.records;
        }
        var back=el('restorePhotoSearch');
        text(back,state.recordView==='photos'?'이전 사진 검색으로':'이전 글 목록으로');show(back);
      }
      function restorePhotoSearch(){
        var data=state.photoSearch;
        if(!data||!state.session||state.activeTab!=='records'||data.owner!==currentUserId())return;
        resetLibraryFilters({defer:true});
        ['searchQuery','catFilter','monthFilter','rangeFrom','rangeTo','recordSegment','recordFavorite','recordTrip','recordView'].forEach(function(k){state[k]=data[k];});
        if(el('segTrip').classList.contains('hidden'))state.recordTrip=false;
        state.viewFilter=state.recordSegment;
        el('searchInput').value=data.raw;
        state.photoSearch=null;hide(el('restorePhotoSearch'));
        // Recover the loaded depth in the current account, never reuse another query's rows.
        fetchPagedFeed('records',false,false,{count:data.count,view:data.view||{scrollY:0}});
        renderPosts(state.home&&state.home.posts||[]);
        el(state.recordView==='photos'?'libraryPhotosView':'libraryListView').focus({preventScroll:true});
      }
      function appendHomeGroup(feed,posts,i,opened){
        var end=i,first=posts[i],notes=[],counts={},comments=0,photos=0;
        while(end<posts.length&&posts[end].recordDate===first.recordDate&&/^\[육아\] (기저귀|수유|수면|성장)$/.test(posts[end].title)){
          var p=posts[end++],type=p.title.slice(5);
          counts[type]=(counts[type]||0)+1;
          comments+=Number(p.commentState?p.commentState.count:(p.comments||[]).length)||0;
          photos+=(p.images||[]).length;
        }
        if(end-i<2){feed.appendChild(postCard(first));return i;}
        var group=duoNode('details','','duo-card care-group'),title=duoNode('summary','돌봄 기록 '+(end-i)+'건');
        Object.keys(counts).forEach(function(k){notes.push(k+' '+counts[k]);});
        if(photos)notes.push('사진 '+photos);
        if(comments)notes.push('댓글 '+comments);
        title.appendChild(duoNode('small',notes.join(' · ')));group.appendChild(title);
        // Don't mount comments or load images before expansion.
        group.ontoggle=function(){
          if(group.open&&group.children.length===1)posts.slice(i,end).forEach(function(post){group.appendChild(postCard(post));});
        };
        group.dataset.last=posts[end-1].id;
        if(opened.has(group.dataset.last)){group.open=true;group.ontoggle();}
        feed.appendChild(group);return end-1;
      }
      function changeEnabled(kind){return storageGet('ilkong_updates_'+currentUserId()+'_'+kind)==='1';}
      function loadSharedChanges(){
        var names={HEALTH_LOG:'건강 기록',CHECKUP_NOTE:'검진노트',BIRTH_PLAN:'출산 계획서'};
        var root=el('changeList'),panel=el('sharedChanges'),token=state.session.token,job=state.changeJob={};
        if(state.newsFilter!=='all'){hide(panel);return;}
        root.replaceChildren();hide(panel);
        if(!Object.keys(names).some(changeEnabled))return;
        show(panel);text(panel.querySelector('summary'),'함께 편집한 내용');text(root,'변경 이력을 확인하는 중…');
        callApi('apiGetHealthLogsV470',[token,'history'],16000).then(unwrap).then(function(data){
          if(state.changeJob!==job||!state.session||state.session.token!==token)return;
          root.replaceChildren();var seen=new Set();
          (data.history||[]).forEach(function(item){
            var kind=String(item.kind).replace(/^CHECKUP_NOTE_.*/,'CHECKUP_NOTE'),key=kind+item.date;
            if(!names[kind]||!changeEnabled(kind)||seen.has(key)||item.actor===currentUserId()||!['JISU','HAKONG'].includes(item.actor))return;
            seen.add(key);
            var label=names[kind]+(item.kind==='CHECKUP_NOTE_DELETE'?' 삭제':' 변경')+' · '+(item.date||formatOperationalTime(item.at));
            if(item.kind==='CHECKUP_NOTE_DELETE'){root.appendChild(duoNode('p',label));return;}
            root.appendChild(duoButton(label+' ›',function(){
              state.changeReturn=this;
              hide(el('newsSheet'));
              if(kind==='HEALTH_LOG'){resetHealthContext();el('healthDate').value=item.date;openHealthSheet();}
              else if(kind==='CHECKUP_NOTE')openCheckupNotes(item.date);
              else openBirthPlan();
              state.sheetReturn[{HEALTH_LOG:'healthSheet',CHECKUP_NOTE:'checkupNotes',BIRTH_PLAN:'birthPlanSheet'}[kind]]='newsSheet';
            },'home-text-button'));
          });
          text(panel.querySelector('summary'),'함께 편집한 내용 · '+root.childElementCount+'건');
          if(!root.childElementCount)text(root,'최근에 상대가 바꾼 내용이 없어.');
        }).catch(function(){if(job===state.changeJob)root.replaceChildren(duoButton('변경 이력 다시 확인',loadSharedChanges));});
      }

      function openShift(back,force){
        if(!state.session)return;
        var owner=state.session.token,job=state.shiftJob={at:Date.now()},root=el('shiftBody');
        function active(){return state.session&&state.session.token===owner&&job===state.shiftJob&&!el('shiftSheet').classList.contains('hidden');}
        openOverlaySheet('shiftSheet',back);
        var stamp=duoNode('p','전달 내용 확인 중…','upload-note');
        stamp.setAttribute('role','status');root.replaceChildren(stamp);
        function section(title){
          var box=duoNode('section','','duo-card');
          box.appendChild(duoNode('h3',title));root.appendChild(box);return box;
        }
        var care=section('마지막 돌봄'),hand=section('전달 메모'),tasks=section('남은 일');
        var handStatus=duoNode('p','메모 확인 중…'),taskStatus=duoNode('p','할 일 확인 중…');
        hand.appendChild(handStatus);tasks.appendChild(taskStatus);
        var pregnancy=state.home&&state.home.app&&state.home.app.pregnancy;
        var model=state.careHome,age=model&&job.at-model.started;
        // 같은 사용자가 방금 확인한 세 종류만 공유한다. 재확인 버튼은 항상 새로 요청한다.
        if(!model||model.token!==owner||model.revision!==state.revision||model.day!==today()||
           model.failed||!model.requests||force||!(age>=0&&age<10000)){
          model=null;
          if(pregnancy&&pregnancy.phase==='BORN'){
            updateCareHome(true,true);model=state.careHome;
          }
        }
        var careStamp=duoNode('small',model&&model.clock?model.clock+' 확인 · 한국 시간':'돌봄 확인 중…');
        care.appendChild(careStamp);
        var requests=['수유','기저귀','수면'].map(function(type,i){
          var row=duoNode('p',type+' 확인 중…');care.appendChild(row);
          var pending=model?model.requests[i]:fetchCareType(type,active,0);
          return pending.catch(function(){return false;}).then(function(p){
            if(!active())return false;
            if(model&&state.careHome!==model)p=false;
            if(!p){text(row,type+' · '+(p===false?'확인 실패':'기록 없음'));return p!==false;}
            var clock=p.body.slice(0,5),minutes=Math.floor((Date.parse(today()+'T'+careNow()+':00+09:00')-Date.parse(p.recordDate+'T'+clock+':00+09:00'))/60000);
            var ago=minutes<0?'시각 확인 필요':minutes<60?minutes+'분 전':Math.floor(minutes/60)+'시간 '+minutes%60+'분 전';
            row.replaceWith(duoButton(type+'　'+(p.recordDate===today()?'':p.recordDate+' ')+clock+' · '+ago+' ›',function(){
              openDiscussion(p.id,'',{back:'shiftSheet'});
            },'home-text-button'));
            return true;
          });
        });
        var careDone=Promise.all(requests).then(function(done){
          if(!active())return false;
          text(careStamp,done.includes(false)?'일부 확인 실패':(model&&model.clock||careNow())+' 확인 · 한국 시간');
          return !done.includes(false);
        });
        var newsDone=callApi('apiFamilyActivityV630',[owner,'v660',{filter:'handover'}],18000).then(unwrap).then(function(news){
          if(!active())return false;
          if(!news||!Array.isArray(news.events))throw Error();
          handStatus.remove();
          var all=news.events.filter(function(n){return n.type==='handover';});
          var pending=all&&all.filter(function(n){return !n.mine&&!n.confirmed;});
          if(pending&&pending.length&&pending[0]!==all[0])pending.unshift(all[0]);
          if(!all.length)hand.appendChild(duoNode('p','전달 메모가 없어.'));
          else (pending.length?pending:all.slice(0,1)).forEach(function(n){
            hand.append(duoButton((n.mine?'나':n.authorName)+' · '+shortDateTime(n.createdAt)+' ›',function(){openDiscussion(n.postId,'',{back:'shiftSheet'});},'home-text-button'),duoNode('p',n.preview));
            if(n.mine||n.confirmed){hand.appendChild(duoNode('small',n.confirmed?'확인 완료':'상대 확인 대기'));return;}
            var ack=duoButton('확인했어',function(){
              ack.disabled=true;
              callApi('apiConfirmHandoverV630',[owner,n.postId,n.version],16000).then(unwrap).then(function(data){
                if(!data.confirmed)throw Error();
                if(state.session&&state.session.token===owner){
                  if(state.shiftJob===job)text(ack,'확인 완료');
                  refreshNews(true);
                }
              }).catch(function(){if(state.shiftJob===job){ack.disabled=false;if(active())toast('최신 메모를 다시 확인해 줘.');}});
            });hand.appendChild(ack);
          });
          if(news.nextCursor)hand.appendChild(duoButton('인수인계 더 보기 ›',function(){closeOverlaySheet('shiftSheet');openNews('handover');},'home-text-button'));
          return true;
        }).catch(function(){
          if(active())hand.replaceChildren(duoNode('h3','전달 메모'),duoNode('p','메모 확인 실패'));
          return false;
        });
        var planRequest=!force&&preparationState.owner===owner&&preparationState.planRevision===state.revision&&preparationState.planPromise;
        var tasksDone=(planRequest||loadPreparationPlan()).then(function(ok){
          if(!active())return false;
          var plan=ok&&preparationState.plan;
          taskStatus.remove();
          if(!plan)tasks.appendChild(duoNode('p','할 일을 확인하지 못했어.'));
          else {
            var todo=plan.data.tasks.filter(function(t){return !t.done;}).sort(function(a,b){return (a.dueDate||'9999').localeCompare(b.dueDate||'9999');});
            if(todo.length)tasks.appendChild(duoNode('small','‘내가 할게’를 누르면 담당이 '+myTaskRole()+'로 바뀌어.'));
            if(!todo.length)tasks.appendChild(duoNode('p','남은 일이 없어.'));
            todo.forEach(function(t){
              var row=duoNode('div','','duo-tools');
              row.appendChild(duoNode('span',t.title+' · '+(t.dueDate||'날짜 미정')+' · '+t.owner));
              if(t.owner==='함께')row.appendChild(duoButton('내가 할게',function(){
                if(!active()||preparationState.saving||preparationState.taskChanging)return;
                row.querySelector('button').disabled=true;
                changeTask(t,{owner:myTaskRole()},'내가 맡은 일에 추가했어.').then(function(result){
                  if(active()){if(!result.ok)toast(result.reason||'담당을 바꾸지 못했어. 최신 계획을 확인해 줘.',null,null,6000);openShift(back);}
                });
              }));
              tasks.appendChild(row);
            });
          }
          tasks.appendChild(duoButton('할 일 전체 보기 ›',function(){
            hide(el('shiftSheet'));openChecklist('tasks','','all');state.sheetReturn.checklist='shiftSheet';
          },'home-text-button'));
          return !!plan;
        });
        return Promise.allSettled([careDone,newsDone,tasksDone]).then(function(results){
          if(!active())return;
          var partial=results.some(function(r){return r.status==='rejected'||!r.value;});
          text(stamp,partial?'일부 정보 확인 실패 · 새로고침해 줘.':today()+' '+careNow()+' 확인 · 한국 시간');
        });
      }

      // Question status is part of the plain-text line so earlier notes stay readable.
      function questionLines(raw){
        return raw.split('\n').map(function(line,i){
          var m=line.match(/^\[(물어봄|다음에)\]\s*/);
          return {index:i,status:m?m[1]:'',body:line.slice(m?m[0].length:0).trim()};
        }).filter(function(item){return item.body;});
      }
      function renderNoteActions(locked){
        var box=el('noteActions'),input=el('noteQuestions'),rows=questionLines(input.value);
        if(box.dataset.source!==noteState.date)noteState.carryDate=null;
        box.dataset.source=noteState.date;
        box.replaceChildren();if(locked||!rows.length)return;
        var wrapper=duoNode('details','','duo-card');
        wrapper.open=!!noteState.questionsOpen;
        wrapper.ontoggle=function(){if(wrapper.isConnected)noteState.questionsOpen=wrapper.open;};
        var count=rows.filter(function(q){return q.status==='물어봄';}).length;
        wrapper.appendChild(duoNode('summary','질문 확인 '+count+'/'+rows.length+' · 다음 검진으로 옮기기'));
        rows.forEach(function(q){
          var row=duoNode('div','','duo-tools');row.appendChild(duoNode('span',q.body));
          ['물어봄','다음에'].forEach(function(label){
            var b=duoButton(label,function(){
              var lines=input.value.split('\n');lines[q.index]=(label===q.status?'':'['+label+'] ')+q.body;
              if(lines.join('\n').length>3000){toast('질문을 3,000자 이내로 줄여 줘.');return;}
              noteState.questionsOpen=true;input.value=lines.join('\n');input.dispatchEvent(new Event('input'));
              var next=box.querySelector('[data-line="'+q.index+label+'"]');if(next)next.focus({preventScroll:true});
            });
            b.dataset.line=q.index+label;b.setAttribute('aria-pressed',String(label===q.status));row.appendChild(b);
          });
          row.appendChild(duoButton('할 일로',function(){
            if(!el('noteDate').value||noteFormDirty()&&!storeNoteDraft()){toast('검진 날짜를 고르고 노트를 먼저 보관해 줘.');return;}
            if(readPrep('tasks')||preparationState.taskDraft){toast('쓰던 할 일을 먼저 정리해 줘.');return;}
            var token=state.session.token;
            hide(el('checkupNotes'));
            var ready=openChecklist('tasks');state.sheetReturn.checklist='checkupNotes';
            ready.then(function(ok){
              if(!state.session||state.session.token!==token||el('checklist').classList.contains('hidden'))return;
              if(preparationState.tab!=='tasks')return;
              if(ok===false||preparationState.taskDraft){toast('할 일을 불러온 뒤 다시 시도해 줘.');return;}
              if(q.body.length>2000){toast('할 일에 담을 질문을 2,000자 이내로 줄여 줘.');closeOverlaySheet('checklist');return;}
              editPreparationTask({id:uuid(),title:q.body.slice(0,200).replace(/[\uD800-\uDBFF]$/,''),note:q.body.length>200?q.body.slice(0,2000):''});
              var field=el('prepTaskEditor').querySelector('input');if(field){field.dispatchEvent(new Event('input'));field.focus();}
            });
          },'home-text-button'));wrapper.appendChild(row);
        });
        var selected=rows.filter(function(q){return q.status==='다음에';});
        if(selected.length){
          var date=duoNode('input');date.type='date';date.setAttribute('aria-label','질문을 복사할 검진 날짜');
          if(noteState.carryDate!=null)date.value=noteState.carryDate;
          else if(noteState.scheduleBase>noteState.date)date.value=noteState.scheduleBase;
          var actions=duoNode('div','','duo-tools');wrapper.appendChild(actions);
          var copy=duoButton('',function(){
            if(!noteState.date||!date.value||date.value<=noteState.date){toast('현재 검진보다 뒤의 날짜를 골라 줘.');return;}
            if(noteState.conflict||noteFormDirty()&&!storeNoteDraft()){toast('현재 검진노트를 먼저 확인해 줘.');return;}
            var target=date.value,latest=noteForDate(target),saved;
            try{saved=JSON.parse(storageGet(noteDraftKey(target))||'null');}catch(e){toast('대상 날짜의 초안을 확인해 줘.');return;}
            var existing=String((saved&&saved.data||latest||{}).questions||'');
            var seen=new Set(questionLines(existing).map(function(q){return q.body;}));
            var lines=selected.map(function(q){return q.body;}).filter(function(body){if(seen.has(body))return false;seen.add(body);return true;});
            if(!lines.length){toast('이미 다음 노트에 있는 질문이야.');return;}
            var result=[existing].concat(lines).filter(Boolean).join('\n');
            if(result.length>3000){toast('복사할 질문을 줄여 줘. 다음 노트가 3,000자를 넘어.');return;}
            fillNoteForm(latest,target);restoreNoteDraft(target);
            input.value=result;input.dispatchEvent(new Event('input'));input.focus();
            toast('다음 노트에 복사했어. 검토하고 저장해 줘.');
          });
          function updateCopyLabel(){
            text(copy,(date.value?date.value+'로 ':'날짜 선택 후 ')+'질문 '+selected.length+'개 복사');
          }
          date.oninput=date.onchange=function(){noteState.carryDate=date.value;updateCopyLabel();};
          updateCopyLabel();actions.append(date,copy);
        }
        box.appendChild(wrapper);
      }


      function monthScenes(value){
        if(!value||!Array.isArray(value.lines))return null;
        var lines=[0,1,2].map(function(i){return typeof value.lines[i]==='string'?value.lines[i]:'';});
        return lines.some(function(s){return s.trim();})?{lines:lines,letter:value.letter===true}:null;
      }
      function monthWords(key,notes){
        if(!notes)return '';
        var when=key.slice(0,4)+'년 '+Number(key.slice(5))+'월';
        var lines=notes.lines.map(function(s){return s.trim();}).filter(Boolean);
        if(!lines.length)return '';
        var scenes=lines.map(function(s){return /[.!?…~。！？’”)]$/.test(s)?s:s+'.';}).join(' ');
        return notes.letter?'일콩아,\n'+scenes+'\n\n'+when+', 너에게 남기는 편지.':when+'의 우리\n'+scenes;
      }
      function monthPen(key,saved,body,job,active){
        var panel=duoNode('details','','month-pen'),letter=!!(saved&&saved.letter),last=null;
        panel.id='monthPen';panel.open=!!saved;
        var tones=duoNode('div','','pen-tones');
        tones.setAttribute('role','group');tones.setAttribute('aria-label','한마디 형식');
        function tone(value){
          var button=duoButton(value?'일콩이에게':'우리의 일기',function(){
            if(!active()||job.busy||letter===value)return;
            letter=value;refresh();if(notes())job.persist();
          });
          button.id=value?'monthLetter':'monthDiary';tones.appendChild(button);return button;
        }
        var diary=tone(false),baby=tone(true);
        panel.append(duoNode('summary','일기·편지 초안 만들기'),tones,
          duoNode('p','기억할 장면을 한 문장씩 적어 줘. 기본 초안은 이 기기에서 만들고, 원하면 아래에서 AI로 다듬을 수 있어.','upload-note'));
        var fields=[1,2,3].map(function(n){
          var field=duoNode('input');field.id='monthScene'+n;field.type='text';field.autocomplete='off';
          field.placeholder=n===1?'예) 첫눈 오는 날 같이 걸었어':'장면 '+n+' (선택)';
          field.setAttribute('aria-label','기억할 장면 '+n);
          field.value=saved?saved.lines[n-1]:'';
          field.oninput=changed;panel.appendChild(field);return field;
        });
        function notes(){return monthScenes({lines:fields.map(function(f){return f.value;}),letter:letter});}
        function compose(){
          var words=monthWords(key,notes());
          return {words:words,next:body.value+(body.value&&words?'\n\n':'')+words};
        }
        var preview=duoNode('p'),count=duoNode('p','','upload-note');
        preview.id='monthPenPreview';count.id='monthPenCount';count.setAttribute('role','status');
        function insert(words,chosen){
          if(!active()||job.busy)return;
          var next=body.value+(body.value?'\n\n':'')+words;
          if(!words||next.length>300||!notes())return;
          last={before:body.value,after:next,notes:notes()};
          body.value=next;
          fields.forEach(function(f,i){if(!chosen||chosen[i])f.value='';});
          panel.open=false;refresh();job.persist();undo.focus();
        }
        var apply=duoButton('',function(){insert(compose().words);},'save');
        apply.id='monthPenApply';apply.setAttribute('aria-describedby',count.id);
        panel.append(preview,count,apply);
        var undo=duoButton('한마디에 넣기 취소',function(){
          if(!active()||job.busy||!last||last.after!==body.value)return;
          body.value=last.before;letter=last.notes.letter;
          fields.forEach(function(f,i){f.value=last.notes.lines[i];});
          last=null;panel.open=true;refresh();job.persist();apply.focus();
        },'home-text-button');
        undo.id='monthPenUndo';
        var ai=typeof monthAIEditor==='function'&&monthAIEditor(panel,key,fields,body,job,active,insert);
        function refresh(){
          diary.setAttribute('aria-pressed',String(!letter));baby.setAttribute('aria-pressed',String(letter));
          var draft=compose(),size=draft.next.length;
          text(preview,draft.words);preview.hidden=!draft.words;
          text(count,!draft.words?'한마디에 넣은 내용만 공유할 수 있어.':size>300?
            '한마디와 합쳐서 '+size+'자야. '+(size-300)+'자 이상 줄여 줘.':'넣은 뒤 '+size+' / 300자 · 공유 전 수정할 수 있어.');
          text(apply,body.value?'전체 장면을 한마디 뒤에 덧붙이기':'전체 장면을 한마디에 넣기');
          apply.disabled=!draft.words||size>300;
          undo.classList.toggle('hidden',!last);
          if(ai)ai(letter);
        }
        function changed(){if(active()&&!job.busy){last=null;refresh();job.persist();}}
        body.oninput=changed;refresh();
        return {panel:panel,undo:undo,notes:notes};
      }
      function monthDraftKey(key){return 'ilkong_month_draft_'+currentUserId()+'_'+key;}
      function readMonthDraft(key){
        try{
          var data=JSON.parse(storageGet(monthDraftKey(key))||'null');
          return data&&typeof data.caption==='string'&&typeof data.photoId==='string'?data:null;
        }catch(e){return null;}
      }
      function monthCanLeave(){
        var job=state.monthJob;
        if(!job)return true;
        if(job.busy){toast('공유가 끝나면 이동해 줘.');return false;}
        if(!job.dirty||job.persist())return true;
        toast('기기에 보관하지 못했어. 공유하거나 초안을 정리한 뒤 이동해 줘.');return false;
      }
      function closeMonth(){
        var job=state.monthJob;
        function done(){
          state.monthJob=null;el('monthBody').replaceChildren();closeOverlaySheet('monthSheet');
          if(state.yearJob&&state.yearJob.changed&&!el('yearSheet').classList.contains('hidden'))refreshYear();
        }
        if(job&&job.dirty&&!job.busy){
          askDraftExit('monthSheet','우리의 한 달',job.persist,function(){return removeDeviceDraft(monthDraftKey(job.key));},done);
        }else if(monthCanLeave())done();
      }
      function monthNavigation(key,now,go){
        var nav=duoNode('div','','month-navigation');
        function step(by){
          var next=new Date(key+'-01T00:00:00Z');next.setUTCMonth(next.getUTCMonth()+by);
          go(next.toISOString().slice(0,7));
        }
        var prev=duoButton('‹ 이전',function(){step(-1);}),next=duoButton('다음 ›',function(){step(1);});
        prev.disabled=key==='2000-01';next.disabled=key>=now;
        var panel=duoNode('div','','month-jump hidden'),year=duoNode('select'),month=duoNode('select');
        panel.id='monthJump';year.id='momentYear';month.id='momentMonth';
        year.setAttribute('aria-label','연도');month.setAttribute('aria-label','월');
        for(var y=Number(now.slice(0,4));y>=2000;y--)year.add(new Option(y+'년',String(y)));
        for(var m=1;m<=12;m++)month.add(new Option(m+'월',String(m).padStart(2,'0')));
        function limit(){
          var last=year.value===now.slice(0,4)?now.slice(5):'12';
          Array.from(month.options).forEach(function(opt){opt.disabled=opt.value>last;});
          if(month.value>last)month.value=last;
        }
        year.onchange=limit;
        function popup(show){
          panel.classList.toggle('hidden',!show);toggle.setAttribute('aria-expanded',String(show));
          if(show){year.value=key.slice(0,4);month.value=key.slice(5);limit();year.focus();}
          else toggle.focus();
        }
        function choose(value){
          if(value===key)popup(false);
          else if(value>='2000-01'&&value<=now)go(value);
        }
        var toggle=duoButton(key.replace('-','년 ')+'월 ▾',function(){popup(panel.classList.contains('hidden'));},'home-text-button');
        toggle.id='monthJumpToggle';toggle.setAttribute('aria-controls',panel.id);toggle.setAttribute('aria-expanded','false');
        toggle.setAttribute('aria-label',key.replace('-','년 ')+'월 · 연월 선택');
        var apply=duoButton('이동',function(){choose(year.value+'-'+month.value);},'save');
        panel.append(year,month,apply);
        if(key!==now)panel.appendChild(duoButton('이번 달로 돌아가기',function(){choose(now);},'home-text-button'));
        panel.onkeydown=function(e){if(e.key==='Escape'){e.preventDefault();e.stopPropagation();popup(false);}};
        nav.append(prev,toggle,next,panel);return nav;
      }
      function monthPhotoPicker(key,active,choose){
        var box=duoNode('div','','moment-picker'),bar=duoNode('div','','moment-scope hidden');
        var status=duoNode('p','','upload-note'),grid=duoNode('div','','moment-grid');
        var current=duoButton(Number(key.slice(5))+'월 기록',function(){change(false);});
        var all=duoButton('전체 기간',function(){change(true);});
        bar.setAttribute('role','group');bar.setAttribute('aria-label','사진을 찾을 기간');bar.append(current,all);
        status.setAttribute('role','status');status.id='monthPhotoStatus';
        var more=duoButton('기록에서 사진 고르기',function(){load();});
        more.id='monthPhotoPick';
        var request=null,offset=0,revision='',seen=new Set(),every=false;
        function reset(){
          request=null;offset=0;revision='';seen.clear();grid.replaceChildren();
          more.disabled=false;show(more);text(status,'');
        }
        function change(value){
          if(every===value)return;
          reset();every=value;load();
        }
        function load(){
          if(request||!active())return;
          var job=request={},filters={photo:true};
          if(!every)filters.month=key;
          show(bar);
          current.setAttribute('aria-pressed',String(!every));all.setAttribute('aria-pressed',String(every));
          more.disabled=true;text(status,'사진을 찾는 중…');text(more,'불러오는 중…');
          pagedRequest('search_posts',{filters:filters,offset:offset,limit:12}).then(function(page){
            if(job!==request||!active())return;
            if(!page||!Array.isArray(page.posts)||page.hasMore&&!(Number(page.nextOffset)>offset))throw Error();
            if(offset&&page.revision!==revision){
              reset();text(status,'목록이 바뀌었어. 처음부터 다시 불러와 줘.');text(more,'사진 다시 불러오기');return;
            }
            revision=page.revision;
            page.posts.forEach(function(p){
              (p.images||[]).forEach(function(image,index){
                if(!image.id||seen.has(image.id))return;
                seen.add(image.id);
                var b=duoButton('',function(){
                  if(!active()||!grid.contains(b))return;
                  reset();hide(bar);every=false;text(more,'사진 다시 고르기');choose(image.id);
                },'photo');
                b.setAttribute('aria-label',p.recordDate+' '+(p.title||'사진')+' '+(index+1)+' 선택');
                grid.appendChild(b);observeImage(image.id,b,'thumbnail');
              });
            });
            request=null;offset=Number(page.nextOffset);more.disabled=false;text(more,'사진 더 보기');
            if(!page.hasMore)hide(more);
            text(status,seen.size?(every?'전체 기간':key.replace('-','년 ')+'월 기록')+' · 사진 '+seen.size+'장':
              every?'사진이 없어. 한마디만 남겨도 좋아.':'이달에는 사진이 없어. 전체 기간에서 고르거나 한마디만 남겨도 좋아.');
          }).catch(function(){
            if(!active()||job!==request)return;
            request=null;more.disabled=false;text(more,'사진 다시 불러오기');
            text(status,'사진 목록을 불러오지 못했어. 다시 시도해 줘.');
          });
        }
        box.append(bar,status,grid,more);return box;
      }
      function validMonthRecap(data,key){
        if(!data||data.month!==key||!data.care)return false;
        var c=data.care,max=new Date(Date.UTC(Number(key.slice(0,4)),Number(key.slice(5)),0)).getUTCDate();
        return [data.days,data.posts,data.photos,c.days].every(function(n){return Number.isSafeInteger(n)&&n>=0;})&&
          data.days<=max&&data.days<=data.posts&&(!data.photos||data.posts>0)&&c.days<=max&&validCareTotals(c)&&
          !!c.days===!!(c.feeds||c.meals||c.diapers||c.sleeps);
      }
      function monthRecapCard(data,key){
        var card=duoNode('section','','month-recap');
        card.id='monthRecap';card.setAttribute('aria-label','이달의 기록 요약');
        if(!validMonthRecap(data,key)){
          card.appendChild(duoNode('p','통계를 불러오지 못했어. 위의 새로고침으로 다시 볼 수 있어.','upload-note'));
          return card;
        }
        var grid=duoNode('div','','month-counts');
        function metric(label,n,unit){
          var item=duoNode('div');
          item.append(duoNode('span',label),duoNode('strong',n.toLocaleString('ko-KR')+unit));
          grid.appendChild(item);
        }
        metric('기록한 날',data.days,'일');metric('공유한 글',data.posts,'개');metric('사진',data.photos,'장');
        card.appendChild(grid);
        if(!data.posts)card.appendChild(duoNode('p','이달에 공유한 글은 없어. 한마디로 추억을 남겨 봐.','upload-note'));
        var c=data.care;
        if(c.days||c.legacy){
          var detail=duoNode('details','','month-care'),body=duoNode('div','','month-care-grid');
          var notes=renderCareTotals(c,body,true);
          detail.append(duoNode('summary',c.days?'돌봄을 기록한 '+c.days+'일의 합계':'돌봄 합산 기준'),body);
          if(notes)detail.appendChild(duoNode('p',notes,'upload-note'));
          card.appendChild(detail);
        }
        return card;
      }
      function openMonth(key,back,recovered){
        if(!recovered&&state.monthJob&&state.monthJob.key===key)recovered=state.monthJob.recovery;
        if(!state.session||(!recovered&&!monthCanLeave()))return;
        var token=state.session.token,root=el('monthBody');
        key=key||today().slice(0,7);
        var job=state.monthJob={key:key},now=today().slice(0,7);
        if(recovered){
          job.recovery=recovered;job.dirty=true;
          job.snapshot=function(){return recovered;};
          job.persist=function(){return storageSet(monthDraftKey(key),JSON.stringify(recovered));};
        }
        function active(){return state.monthJob===job&&state.session&&state.session.token===token;}
        openOverlaySheet('monthSheet',back);root.closest('.sheet').scrollTop=0;
        var nav=monthNavigation(key,now,function(value){if(active())openMonth(value,back);});
        var status=duoNode('p','두 사람의 한 달을 확인하는 중…','upload-note');status.setAttribute('role','status');
        root.replaceChildren(nav,status);
        callApi('apiMonthV670',[token,key],16000).then(unwrap).then(function(data){
          if(!active())return;
          if(!Array.isArray(data.entries))throw Error();
          status.before(monthRecapCard(data.recap,key));
          text(status,'사진 한 장, 서로에게 남기는 한마디. 둘 중 하나만 남겨도 좋아.');
          var mine=data.entries.find(function(a){return a.authorId===currentUserId();});
          data.entries.forEach(function(a){
            var card=duoNode('article','','duo-card');
            card.appendChild(duoNode('h3',a===mine?'나의 한 달':a.authorId==='HAKONG'?'하콩의 한 달':'지수의 한 달'));
            if(a.photoId)card.appendChild(photoStrip([{id:a.photoId}]));
            if(a.missing)card.appendChild(duoNode('small','원본 사진을 볼 수 없어.'));
            if(a.caption)card.appendChild(duoNode('p',a.caption));
            if(a.postId)card.appendChild(duoButton('사진 기록에서 대화하기 ›',function(){
              if(!monthCanLeave())return;
              openDiscussion(a.postId,'',{back:'monthSheet',write:true});
            },'home-text-button'));
            root.appendChild(card);
          });
          var editor=duoNode('details','','duo-card'),body=duoNode('textarea'),pick=duoNode('div','','duo-tools');
          var original=mine&&mine.photoId||'',caption=mine&&mine.caption||'',version=mine&&mine.version||'';
          var draft=recovered||readMonthDraft(key),scenes=monthScenes(draft&&draft.pen);
          if(draft&&(draft.penOnly===true||draft.caption.trim()===caption&&draft.photoId===original)){
            if(scenes)draft={caption:caption,photoId:original,version:version};
            else{removeDeviceDraft(monthDraftKey(key));draft=null;}
          }
          var selected=draft?draft.photoId:original;
          var conflict=!!draft&&draft.version!==version;
          var base=draft?draft.version:version;
          var draftNote=duoNode('p','','upload-note');draftNote.setAttribute('role','status');
          var submit=duoButton('두 사람에게 공유',function(){save(false);},'save');
          var use=duoButton('최신 내용과 비교했어 · 초안 유지',function(){
            base=version;conflict=false;use.remove();submit.disabled=false;job.persist();
          });
          var discard=duoButton('이 기기 초안 버리기',function(){
            if(!active()||job.busy||!confirm('이번 달의 기기 초안만 지울까? 이미 공유한 내용은 그대로 남아.'))return;
            if(!removeDeviceDraft(monthDraftKey(key))){toast('초안을 지우지 못했어.');return;}
            job.dirty=false;openMonth(key,back);
          },'home-text-button');
          job.dirty=!!draft;
          job.snapshot=function(){
            var penNotes=pen.notes(),only=body.value===caption&&selected===original;
            var record=only?{caption:'',photoId:'',penOnly:true}:{caption:body.value,photoId:selected,version:base};
            if(penNotes)record.pen=penNotes;
            return record;
          };
          job.recovery=null;
          job.persist=function(){
            if(!active())return false;
            var record=job.snapshot();
            job.dirty=!record.penOnly||!!record.pen;
            discard.classList.toggle('hidden',!job.dirty);
            var ok=job.dirty?storageSet(monthDraftKey(key),JSON.stringify(record)):removeDeviceDraft(monthDraftKey(key));
            text(draftNote,!ok?'기기 보관 실패 · 닫기 전에 공유해 줘.':!job.dirty?'':conflict?'다른 기기에서 변경됐어. 위의 최신 내용과 내 초안을 비교해 줘.':'이 기기에만 보관 중 · 공유를 눌러야 상대가 볼 수 있어.');
            return ok;
          };
          editor.open=!mine||!!draft;editor.appendChild(duoNode('summary',mine?'내 한마디와 사진 수정':'나의 한 달 남기기'));
          body.maxLength=300;body.placeholder='이번 달 함께해서 좋았던 순간은?';body.value=draft?draft.caption:caption;
          body.setAttribute('aria-label','한 달의 한마디');
          var pen=monthPen(key,scenes,body,job,active);
          function preview(){
            pick.replaceChildren();if(!selected)return;
            pick.append(photoStrip([{id:selected}]),duoButton('선택 해제',function(){selected='';preview();job.persist();}));
          }
          preview();
          var photos=monthPhotoPicker(key,active,function(id){
            selected=id;job.persist();preview();pick.scrollIntoView({block:'nearest'});
          });
          var hint=duoNode('p','기존 사진을 연결해. 원본을 지우면 여기에서도 보이지 않아.','upload-note');
          hint.setAttribute('role','status');
          function save(remove){
            if(!active()||job.busy||conflict)return;
            if(remove&&job.dirty){toast('초안을 먼저 정리한 뒤 공유한 내용을 삭제해 줘.');return;}
            if(remove&&!confirm('이달에 남긴 내 한마디와 사진 선택을 지울까? 원본은 그대로 남아.'))return;
            var pending=pen.notes();
            if(pending){
              if(body.value===caption&&selected===original){
                pen.panel.open=true;pen.panel.scrollIntoView({block:'nearest'});toast('초안을 한마디에 넣은 뒤 공유해 줘.');return;
              }
              if(!job.persist()){toast('장면을 보관하지 못했어. 한마디에 넣거나 먼저 정리해 줘.');return;}
              if(!confirm('한마디와 선택한 사진만 공유할까? 넣지 않은 장면은 이 기기에 남아.'))return;
            }
            if(!remove&&!selected&&!body.value.trim()){body.focus();text(hint,'사진이나 한마디를 남겨 줘.');return;}
            job.busy=true;root.inert=true;text(hint,'저장 중…');
            callApi('apiSaveMonthV670',[token,key,{photoId:remove?'':selected,caption:body.value.trim(),version:mine&&mine.version||'',remove:remove}],18000).then(unwrap).then(function(result){
              if(!active())return;
              if(!result.saved)throw Error();
              if(back==='yearSheet'&&state.yearJob)state.yearJob.changed=true;
              if(pending)storageSet(monthDraftKey(key),JSON.stringify({caption:'',photoId:'',penOnly:true,pen:pending}));
              else removeDeviceDraft(monthDraftKey(key));
              job.dirty=job.busy=false;root.inert=false;openMonth(key,back);toast(remove?'내 선택을 지웠어.':'우리의 한 달에 남겼어.');
            }).catch(function(e){
              if(!active())return;
              job.busy=false;root.inert=false;
              if(e.code==='CONFLICT'&&!remove&&job.persist()){
                openMonth(key,back);return;
              }
              text(hint,errorMessage(e)+' 입력은 그대로 있어. 다시 시도해 줘.');
            });
          }
          editor.append(body,pen.undo,pen.panel,pick,photos,hint,draftNote);
          if(conflict){submit.disabled=true;editor.appendChild(use);}
          editor.append(submit,discard);
          discard.classList.toggle('hidden',!draft);
          if(draft)text(draftNote,conflict?'다른 기기에서 변경됐어. 위의 최신 내용과 내 초안을 비교해 줘.':'이 기기에만 보관된 초안을 열었어.');
          if(recovered&&draft)job.persist();
          if(mine&&!conflict)editor.appendChild(duoButton('내 선택 삭제',function(){save(true);},'home-text-button'));
          root.append(editor,duoButton('이달의 기록으로 책 만들기 ›',function(){
            if(!monthCanLeave())return;
            hide(el('monthSheet'));
            el('bookFrom').value=key+'-01';
            el('bookTo').value=key===today().slice(0,7)?today():new Date(Date.UTC(Number(key.slice(0,4)),Number(key.slice(5)),0)).toISOString().slice(0,10);
            openBookMaker();state.sheetReturn.bookMaker='monthSheet';
          },'home-text-button'));
        }).catch(function(){if(active())text(status,'한 달을 불러오지 못했어. 새로고침을 눌러 줘.');});
      }
