      // Keep each report and consent in memory for this view and this signed-in session only.
      var reportJob628=null,reportRequest628=null,reportCache630=[];
      // The short explanations live in memory only. A new session, date or record revision retires them.
      var visitCache638=[];
      function context638(){
        var p=state.home&&state.home.app&&state.home.app.pregnancy;
        return JSON.stringify([today(),state.revision,p&&p.phase,p&&p.birthDate,p&&p.valid]);
      }
      function revisit638(key,answer){
        var owner=state.session&&state.session.token,context=context638();
        if(!owner||state.logoutBusy){visitCache638=[];return;}
        visitCache638=visitCache638.filter(function(x){return x.owner===owner&&x.context===context&&(!answer||key!==x.key);});
        if(answer){
          visitCache638.unshift({context:context,owner:owner,key:key,answer:answer});
          if(visitCache638.length>8)visitCache638.pop();
        }
        var hit=visitCache638.find(function(x){return key===x.key;});
        return hit&&hit.answer;
      }
      function exists638(value,q){
        return questionLines(value).some(function(row){return row.body===q.trim();});
      }
      function noteReady638(owner){
        if(noteState.owner===owner&&(noteState.busy||noteState.loading||noteState.merge||noteState.orphan||noteState.conflict||noteFormDirty()&&!el('noteDate').value)){
          toast('먼저 작성 중인 검진노트를 확인해 줘.');return false;
        }
        return true;
      }
      function visitPick643(){
        var p=state.home&&state.home.app&&state.home.app.pregnancy;
        var next=p&&p.valid!==false&&p.checkupDate>=today()&&isFinite(calendarDay(p.checkupDate))?p.checkupDate:'';
        var previous=typeof noteState!=='undefined'&&state.session&&noteState.owner===state.session.token&&noteState.date;
        var root=duoNode('div','','visit638'),field=duoNode('input'),buttons=[];
        field.type='date';field.value=next||today();field.setAttribute('aria-label','질문을 넣을 검진노트 날짜');
        root.append(duoNode('small','질문을 넣을 날짜 · 직접 저장하기 전에는 초안이야.'),field);
        function sync(){
          buttons.forEach(function(b){
            var disabled=!isFinite(calendarDay(field.value));
            var label=disabled?'날짜를 골라 줘':(next&&field.value===next?'다음 검진 ':'')+field.value+' 초안에 추가';
            // WebKit may deliver change during the first press on the button.
            if(b.disabled!==disabled)b.disabled=disabled;
            if(b.textContent!==label)b.textContent=label;
          });
        }
        field.oninput=field.onchange=sync;
        function shortcut(label,date){
          root.append(action630(label+' '+date,function(){field.value=date;sync();}));
        }
        if(previous&&previous!==field.value&&isFinite(calendarDay(previous))){
          shortcut('현재 노트',previous);
          shortcut(next?'다음 검진':'오늘',field.value);
        }
        return {root:root,field:field,add:function(button){buttons.push(button);sync();return button;}};
      }
      function prepare638(owner,question,current,target){
        var load=openCheckupNotes(target),seq=noteState.seq;
        if(!question)return;
        Promise.resolve(load).then(function(ok){
          if(!state.session||state.session.token!==owner||state.logoutBusy||state.expiring||noteState.owner!==owner||
             el('checkupNotes').classList.contains('hidden')||noteState.seq!==seq||!current())return;
          var box=el('noteQuestions'),value=box.value,latest=noteForDate(el('noteDate').value);
          if(ok&&((latest&&latest.id||'')!==noteState.editingId||latest&&latest.version!==noteState.version)){
            noteState.conflict=true;renderNoteFormState('노트가 바뀌어 질문을 추가하지 않았어. 먼저 초안과 비교해 줘.');return;
          }
          if(!ok||target&&target!==el('noteDate').value||box.disabled||!el('noteDate').value||noteState.conflict||noteState.orphan||noteState.merge||noteState.loading||noteState.busy){
            toast('노트 상태를 확인해 줘. 질문은 추가하지 않았어.');return;
          }
          if(exists638(value,question)){toast('이미 있는 질문이야.');return;}
          var next=value+(value&&!value.endsWith('\n')?'\n':'')+question;
          if(next.length>3000){toast('3,000자를 넘어 질문을 추가하지 않았어.');return;}
          box.value=next;box.dispatchEvent(new Event('input',{bubbles:true}));box.focus();
          toast(noteState.error||'질문을 초안에 넣었어. 날짜와 내용을 확인한 뒤 저장해 줘.');
        });
      }
      var reportTabs628={overall:'reportOverall628',week:'reportWeek628',month:'reportMonth628'};
      function validReport628(r,mode,anchor){
        function day(s){return typeof s==='string'&&isFinite(calendarDay(s));}
        function line(s){return typeof s==='string'&&!!s.trim()&&s.length<=240&&!/[\r\n]/.test(s);}
        function cursor(s){
          return typeof s==='string'&&(mode==='week'?day(s):mode==='month'?/^\d{4}-(0[1-9]|1[0-2])$/.test(s):s==='');
        }
        var allowed=['efw','crl','bpd','hc','ac','fl','weight','length','height','head','milk','food','sleep','diaper'];
        if(!r||r.mode!==mode||!cursor(r.anchor)||anchor&&r.anchor!==anchor||
           typeof r.born!=='boolean'||typeof r.enabled!=='boolean'||typeof r.revision!=='string'||!r.revision||
           r.asOf!==today()||![r.start,r.end,r.priorStart,r.priorEnd].every(day)||
           ![r.prev,r.next].every(function(s){return s===null||mode!=='overall'&&cursor(s);})||
           !Number.isSafeInteger(r.limit)||r.limit!==10||!Number.isSafeInteger(r.remaining)||r.remaining<0||r.remaining>r.limit||
           !Array.isArray(r.sections)||r.sections.length>8||!Array.isArray(r.topics)||!Array.isArray(r.warnings)||
           r.warnings.length>6||!r.warnings.every(line))return false;
        var keys=new Set();
        return r.sections.every(function(item){
          if(!item||Object.keys(item).length!==3||allowed.indexOf(item.key)<0||keys.has(item.key)||
             !line(item.title)||!Array.isArray(item.lines)||!item.lines.length||item.lines.length>4||!item.lines.every(line))return false;
          keys.add(item.key);return true;
        })&&r.topics.every(function(k){return keys.has(k);})&&new Set(r.topics).size===r.topics.length;
      }
      function reportCurrent628(job){
        return !!(job&&reportJob628===job&&state.session&&state.session.token===job.owner&&
          !state.logoutBusy&&!el('reportSheet628').classList.contains('hidden'));
      }
      function reportCheck628(ready){
        var agree=el('reportConfirm628');
        agree.checked=false;agree.disabled=!ready;
        el('reportSend628').disabled=true;
        el('reportConsent628').classList.toggle('hidden',!ready);
        hide(el('reportCancel628'));
      }
      function clearReport628(){
        hide(el('reportData628'));reportCheck628(false);el('reportFocus630').onchange=null;
        ['reportPeriod628','reportPrior628','reportState628','reportNote628','reportSections628','reportWarnings628',
         'reportBalance628','reportScope628','reportResult628','reportActions630','reportFocus630','reportHow630','reportOptions630'].forEach(function(id){el(id).replaceChildren();});
        el('reportPrev628').disabled=el('reportNext628').disabled=true;
      }
      function resetReport628(){
        reportJob628=reportRequest628=null;reportCache630=[];visitCache638=[];
        delete state.sheetReturn.reportSheet628;
        clearReport628();hide(el('reportSheet628'));
      }
      function closeReport628(){
        var job=reportJob628;
        if(!reportCurrent628(job))return;
        if(job.pending)toast('보낸 요청은 화면을 닫아도 차감될 수 있어.');
        var back=job.back;
        reportJob628=null;clearReport628();hide(el('reportSheet628'));
        if(back.month){
          if(back.month===state.monthJob)show(el('monthSheet'));
        }else openAIGuide626(back.more);
        state.dialogReturnFocus=back.focus;
        function refocus(){if(back.source.isConnected)back.source.focus({preventScroll:true});}
        if(back.month)refocus();
        else{
          // The guide schedules its default focus when it reopens. Restore the launcher after that.
          var guide=aiGuide626;
          setTimeout(function(){if(guideActive626(guide))refocus();},0);
        }
      }
      function openReport628(mode,anchor,source){
        if(!state.session||state.logoutBusy||reportJob628)return;
        var month=source.id==='monthReport628';
        var back={source:source,month:month?state.monthJob:null,more:false,focus:state.dialogReturnFocus,anchors:{}};
        if(month){
          if(!back.month||back.month.key!==anchor||el('monthSheet').classList.contains('hidden'))return;
          hide(el('monthSheet'));
        }else{
          if(!guideActive626(aiGuide626))return;
          back.more=!!aiGuide626.back;
          if(aiGuide626.mode===mode&&!anchor&&aiGuide626.context===context638()&&Date.now()-aiGuide626.at<30000){
            back.initial=aiGuide626.request;
            back.context=aiGuide626.context;
          }
          resetAIGuide626();delete state.sheetReturn.aiSheet626;
        }
        openOverlaySheet('reportSheet628');
        viewReport628(mode,anchor,back);
      }
      function viewReport628(mode,anchor,back){
        if(!back&&!reportCurrent628(reportJob628))return;
        if(!back&&reportJob628.pending)toast('이미 보낸 요청은 차감될 수 있어.');
        var prior=reportJob628,resume;
        if(!back&&prior.unsent&&prior.data&&prior.mode===mode&&prior.anchor===anchor&&reportFresh628(prior)){
          if(navigator.onLine===false){toast('인터넷에 연결한 뒤 다시 확인해 줘.');return;}
          resume={signature:prior.signature,revision:prior.data.revision,focus:prior.focus,selected:prior.selected.slice()};
        }
        var job=reportJob628={mode:mode,anchor:anchor,phase:careBirth623(),back:back||reportJob628.back,owner:state.session.token};
        job.back.anchors[mode]=anchor;
        clearReport628();
        var status=el('reportState628'),prev=el('reportPrev628'),next=el('reportNext628');
        el('reportSheet628').querySelector('.sheet').scrollTop=0;
        Object.keys(reportTabs628).forEach(function(key){
          el(reportTabs628[key]).setAttribute('aria-pressed',String(key===mode));
        });
        prev.classList.toggle('hidden',mode==='overall');next.classList.toggle('hidden',mode==='overall');
        text(el('reportPeriod628'),anchor||(mode==='overall'?'최근 90일':mode==='week'?'최근 7일':'이번 달'));
        text(status,'저장된 기록을 확인하고 있어.');
        function failed(){
          if(!reportCurrent628(job))return;
          job.data=null;clearReport628();
          text(status,navigator.onLine===false?'인터넷에 연결한 뒤 새로고침을 눌러 줘.':'기록을 확인하지 못했어. 새로고침으로 다시 확인해 줘.');
        }
        if(navigator.onLine===false){failed();return;}
        var initial=back&&back.initial;
        if(back)back.initial=null;
        (initial||callApi('apiGrowthReportV628',[job.owner,{mode:mode,anchor:anchor}],24000).then(unwrap)).then(function(r){
          if(!reportCurrent628(job))return;
          if(!validReport628(r,mode,anchor)){failed();return;}
          if(initial&&back.context!==context638()||r.born!==!!job.phase||job.phase!==careBirth623()||r.end>=r.asOf){
            text(status,'날짜나 설정이 바뀌었어. 홈을 새로고침한 뒤 다시 열어 줘.');return;
          }
          job.data=r;
          if(job.phase&&r.start<=job.phase)r.prev=null;
          prev.disabled=!r.prev;next.disabled=!r.next;
          renderReport628(job,resume);
          if(back&&back.source.id==='aiPreview647'&&r.topics.length)jump630('reportReview630');
        }).catch(failed);
      }
      function action630(label,run){
        var b=duoNode('button',label);b.type='button';b.onclick=run;return b;
      }
      function jump630(id){
        var node=el(id);node.focus({preventScroll:true});node.scrollIntoView({block:'start'});
      }
      function kind638(key){
        return ({milk:'수유',food:'수유',sleep:'수면',diaper:'기저귀'})[key]||'성장';
      }
      function record638(key){
        var c=state.nursery,type=kind638(key);
        if(!c||!careCurrent(c)||c.busy||el('careFields').disabled)return;
        var feed=key==='food'?'이유식':'수유';
        if(type==='수유'&&slot643(c)!==feed){
          if(c.dirty&&!rememberCare())return;
          fillCare(c,c.drafts[feed]||{choice:key==='food'?'이유식':'분유'},type);
        }else if(c.type!==type)switchCare(c,type);
        if(c.type!==type)return;
        el('careTypes').querySelector('[aria-pressed=true]').focus({preventScroll:true});
        el('careFields').scrollIntoView({block:'start'});
      }
      function input630(job,question,part,target){
        if(!reportCurrent628(job)||job.pending||!job.data||state.expiring)return;
        if(!reportFresh628(job)){invalidateReport630();return;}
        var care=job.data.born&&!question,id=care?'nursery':'checkupNotes';
        if(!care&&!noteReady638(job.owner))return;
        reportCheck628(false);hide(el('reportSheet628'));
        job.child=id;
        if(care){
          var key=part&&part.key;
          openNursery(kind638(key),true,key);
        }else prepare638(job.owner,question,function(){
          return reportJob628===job&&job.child===id&&job.data&&reportFresh628(job);
        },target);
        state.sheetReturn[id]='reportSheet628';
      }
      function resumeReport630(id){
        var job=reportJob628;
        if(!job||job.child!==id||!state.session||job.owner!==state.session.token||state.logoutBusy)return;
        openOverlaySheet('reportSheet628');viewReport628(job.mode,job.data.anchor,job.back);
      }
      function card630(item,eligible){
        var a=duoNode('article'),head=duoNode('h3',item.title),l=item.lines;
        head.appendChild(duoNode('span',eligible?'비교 가능':'보류',eligible?'rp-in':''));
        a.appendChild(head);
        var span=/^최근 (\d+)일 (.+)$/.exec(l[2]);
        function line(s){a.appendChild(duoNode('p',s));}
        if(span){
          var place=l[3]&&l[3].includes('측정 장소');
          if(place)line(l[3]);
          line('마지막 두 측정 사이 '+span[1]+'일 · '+span[2].split(' · ')[0]);
          line(l[1]);line(l[0]);
          if(span[2].includes(' · '))line(span[2].split(' · ')[1]);
          if(l[3]&&!place)line(l[3]);
        }else{
          if(['milk','food','sleep','diaper'].includes(item.key)){
            // Older summaries remain readable even if the server wording changes.
            var pair=l.slice(0,2).map(function(s){
              var m=/^(?:이전|이번) · (\d+)\/(\d+)일 기록 · (\d+)(?:분|회)(?: · ([\d.]+) (?:mL|g))?(?: · 양 미입력 (\d+)회)?$/.exec(s);
              return m&&{days:+m[1],size:+m[2],count:+m[3],amount:m[4]==null?null:+m[4],missing:+m[5]||0};
            });
            if(pair.length===2&&pair.every(Boolean)){
              var hint=lifeHint637(pair,item.key);
              if(hint)line(hint);
              a.appendChild(duoNode('b','기록한 날 · 입력 합계'));
            }
          }
          l.forEach(line);
        }
        return a;
      }
      function renderReport628(job,resume){
        var r=job.data,dayOne=r.start>r.end,count=r.topics.length,n=r.sections.length;
        function range(a,b){
          return a.replace(/-/g,'.')+' – '+(a.slice(0,4)===b.slice(0,4)?b.slice(5):b).replace(/-/g,'.');
        }
        text(el('reportPeriod628'),dayOne?r.start.slice(0,7).replace('-','년 ')+'월':range(r.start,r.end));
        text(el('reportPrior628'),dayOne||r.priorStart>r.priorEnd?'어제까지 저장한 기록 기준':'이전 '+range(r.priorStart,r.priorEnd));
        var before=r.born&&r.next&&r.end<job.phase,first=!before&&r.born&&job.phase===r.asOf;
        var message=before?'출생 전 기간이야. 성장·생활 기록은 출생일부터 볼 수 있어.':first?'오늘은 첫 기록을 남겨 봐. 오늘 기록은 내일부터 보고서에 반영돼.':
          dayOne?'이번 달은 내일부터 볼 수 있어.':
          !n?'이 기간에 '+(r.born?'공유한 성장·생활 기록이 없어.':'저장된 검진 수치가 없어.'):
          n+'개 중 '+count+'개 비교 가능 · '+(n-count)+'개 보류';
        text(el('reportState628'),message);
        var actions=el('reportActions630'),group=el('reportSections628');
        if(!count){
          function add(label,part,anchor){
            actions.appendChild(action630(label,function(){
              if(!reportCurrent628(job)||job.data!==r)return;
              if(anchor!=null)viewReport628(r.mode,anchor);else input630(job,null,part);
            }));
          }
          if(before)add(r.mode==='month'?'출생한 달 보기':'최근 7일 보기',null,r.mode==='month'?job.phase.slice(0,7):'');
          else if(first)add('오늘 첫 기록 남기기');
          else if(r.prev&&(dayOne||!n||r.next))add(dayOne?'지난달 보기':'이전 기간 보기',null,r.prev);
          else if(!r.born)add('검진노트 열기');
          else{
            var growth=!n;
            r.sections.forEach(function(part){
              var kind=kind638(part.key);
              if(kind==='성장')growth=true;
              else add((part.key==='food'?'이유식':kind)+' 기록하기',part);
            });
            if(growth)add('성장 측정 입력');
          }
        }else actions.appendChild(action630(r.enabled&&r.remaining?'보낼 항목 검토':'AI 해설 이용 상태',function(){jump630('reportReview630');}));
        text(el('reportNote628'),!n?'':r.born?'우리 아이 측정 추이 · 성장은 마지막 두 측정, 생활은 두 기간의 기록일 평균을 비교해. 출생 후 형식이 맞는 예전 글도 포함하고, 미기록일은 0으로 세지 않아.':'검진 시점의 수치를 비교해. 최근 두 검진 간격이 3주 이상이어야 해설을 볼 수 있어.');
        if(!first)r.warnings.forEach(function(s){
          if(dayOne&&s.startsWith('이번 달은 아직')||before&&s.startsWith('출생 후 하루'))return;
          el('reportWarnings628').appendChild(duoNode('p',s));
        });
        r.sections.forEach(function(item){group.appendChild(card630(item,r.topics.includes(item.key)));});
        show(el('reportData628'));
        job.home=state.revision;
        job.signature=JSON.stringify([r.mode,r.anchor,r.start,r.end,r.priorStart,r.priorEnd,r.sections,r.topics,r.warnings,r.model]);
        reportCache630=reportCache630.filter(function(x){
          return x.home===state.revision&&x.owner===job.owner&&x.phase===job.phase&&x.day===r.asOf&&x.rev===r.revision&&
            (x.period!==r.mode+r.anchor||x.signature===job.signature);
        });
        var last=reportCache630.find(function(x){return x.signature===job.signature;});
        var select=el('reportFocus630'),options=el('reportOptions630');
        function focus(k,title){var o=duoNode('option',title);o.value=k;select.appendChild(o);}
        focus('change',r.born?'측정 간격과 기록 변화':'지난 검진과 비교');
        if(r.topics.includes('milk'))focus('feeding','수유 횟수와 양');
        if(r.topics.includes('sleep'))focus('sleep','수면을 기록한 날의 차이');
        focus('quality','비교하기 어려운 이유');focus('visit','진료 때 물어볼 것');
        var restore=resume&&resume.signature===job.signature&&resume.revision===r.revision&&r.enabled&&r.remaining;
        select.value=restore?resume.focus:'change';job.selected=restore?resume.selected:[];job.buttons=[];
        r.sections.forEach(function(item){
          if(!r.topics.includes(item.key))return;
          var b=action630(item.title,function(){
            if(!reportCurrent628(job)||job.locked)return;
            var i=job.selected.indexOf(item.key);
            var must=select.value==='feeding'?'milk':select.value==='sleep'?'sleep':'';
            if(i>=0&&must&&job.selected.length===2&&!job.selected.includes(must))job.selected[i]=must;
            else if(i>=0)job.selected.splice(i,1);
            else if(job.selected.length<2)job.selected.push(item.key);
            reportReady628(job);
          });
          job.buttons.push({b:b,item:item});options.appendChild(b);
        });
        select.onchange=function(){if(reportCurrent628(job)&&!job.locked)reportReady628(job);};
        if(last)actions.appendChild(pick646(job,last));
        reportReady628(job);
      }
      function pick646(job,last){
        return action630(last?'이번 해설 다시 보기':'다른 항목 선택',function(){
          if(!reportCurrent628(job)||!job.data||job.locked)return;
          if(!reportFresh628(job)){invalidateReport630();return;}
          if(!last||last.focus!==job.focus||last.topics.join()!==job.topics.join()){
            job.selected=last?last.topics.slice():[];el('reportFocus630').value=last?last.focus:'change';
            reportReady628(job);
          }
          jump630(last?'reportResult628':'reportReview630');
        });
      }
      function evidence638(parts,q){
        var related=parts.filter(function(s){
          return q.includes(s.title)||s.key==='sleep'&&/낮잠|밤잠|깬 시간/.test(q)||s.key==='diaper'&&/소변|대변/.test(q);
        });
        if(!related.length)related=parts;
        return related.map(function(s){
          var l=s.lines,detail=l[2]||l[0];
          if(/장소/.test(q)&&l[3]&&l[3].includes('장소'))detail=l[3];
          else if(/백분위/.test(q)&&l[3]&&l[3].includes('백분위'))detail=l[3];
          else if(/양|평균량|수유량|섭취량/.test(q)&&l[3]&&/평균량|입력한 양/.test(l[3])){
            var missing=l.slice(0,2).reduce(function(n,line){var found=/양 미입력 (\d+)회/.exec(line);return n+(found?+found[1]:0);},0);
            detail=missing?'두 기간에 양 미입력 '+missing+'회 · 양 비교 보류':l[3];
          }
          else if(/기록일|며칠/.test(q)&&/기록/.test(l[0]))detail=l.slice(0,2).map(function(x){return x.split(' · ').slice(0,2).join(' ');}).join(' → ');
          return s.title+' · '+detail.split(' · 표시한')[0];
        }).join('\n');
      }
      function result630(job,answer){
        var result=el('reportResult628'),list=duoNode('ol'),parts=job.parts,pick=visitPick643();
        function still(){return job.parts===parts&&reportCurrent628(job)&&job.data;}
        result.replaceChildren();
        answer.questions.forEach(function(q){
          var li=duoNode('li',q);
          li.appendChild(duoNode('small',evidence638(parts,q),'why638'));
          li.appendChild(pick.add(action630('',function(){if(still()&&isFinite(calendarDay(pick.field.value)))input630(job,q,null,pick.field.value);})));
          list.appendChild(li);
        });
        var next=duoNode('div','','visit638');
        next.append(duoNode('strong','다음 기록 팁'),duoNode('p',answer.nextTip));
        var choices=job.data.born?parts:[parts[0]];
        choices.forEach(function(part){
          next.appendChild(action630('다음 기록 · '+(job.data.born?part.title:'검진노트'),function(){
            if(still())input630(job,null,part);
          }));
        });
        result.append(duoNode('strong','달라진 점'),duoNode('p',answer.explanation),
          duoNode('strong','해석할 때 주의할 점'),duoNode('p',answer.caution),
          duoNode('strong','진료 때 물어볼 질문'),duoNode('p','아래는 함께 본 기록이야. 고른 질문만 초안에 담고 직접 저장할 수 있어.','upload-note'),pick.root,list,next);
        if(job.data.enabled&&job.data.remaining)result.appendChild(pick646(job));
      }
      function reportBalance628(r){
        return r.remaining?'이번 달 앱에서 '+r.limit+'회 중 '+r.remaining+'회 남았어.':'이번 달 0회 남음 · 앱에서 '+r.limit+'회를 모두 썼어. 다음 달에 다시 쓸 수 있어.';
      }
      function reportFresh628(job){
        return job.home===state.revision&&job.data.asOf===today()&&job.phase===careBirth623();
      }
      function invalidateReport630(){
        if(typeof staleGuide647==='function')staleGuide647();
        revisit638();
        var c=state.nursery;
        if(c&&c.comparison&&c.comparison.validate638)c.comparison.validate638();
        if(typeof fetalReportJob!=='undefined'&&fetalReportJob&&fetalReportJob.validate638)fetalReportJob.validate638();
        var job=reportJob628;
        if(reportCache630.length){
          var last=reportCache630[0];
          if(!state.session||state.session.token!==last.owner||last.day!==today()||last.phase!==careBirth623()||last.home!==state.revision)reportCache630=[];
        }
        if(!job||!job.data||job.child)return;
        if(!state.session||job.owner!==state.session.token){resetReport628();return;}
        if(reportFresh628(job))return;
        reportCache630=[];job.check=job.pending=null;job.ready=false;job.data=null;clearReport628();
        text(el('reportState628'),'날짜나 자료가 바뀌었어. 새로고침으로 다시 확인해 줘.');
      }
      function reportReady628(job){
        var r=job.data,select=el('reportFocus630'),focus=select.value,parts=[];
        var required=focus==='feeding'?'milk':focus==='sleep'?'sleep':'';
        var need=required&&!job.selected.includes(required);
        var swap=need&&job.selected.length===2;
        var scope=el('reportScope628'),status=el('reportBalance628');
        job.buttons.forEach(function(x){
          var item=x.item,on=job.selected.includes(item.key);
          if(on)parts.push(item);
          text(x.b,(on?'✓ ':'')+item.title);
          x.b.setAttribute('aria-pressed',String(on));
          x.b.disabled=!on&&(job.selected.length===2||need&&job.selected.length===1&&item.key!==required);
        });
        var n=parts.length;
        text(el('reportHow630'),swap?(required==='milk'?'수유로':'수면으로')+' 바꿀 항목을 골라 줘. 다른 한 항목은 유지돼.':need?(required==='milk'?'수유를':'수면을')+' 포함해 최대 2개를 골라 줘.':'보낼 항목 · '+n+'개 선택 (최대 2개)');
        select.disabled=false;
        var fresh=reportFresh628(job);
        var reason=!fresh?'날짜나 설정이 바뀌었어. 새로고침으로 확인해 줘.':
          !r.topics.length?(r.born?'성장은 서로 다른 날의 두 측정이, 생활은 두 기간에 공통으로 기록한 항목이 필요해.':'같은 항목을 3주 이상 간격으로 두 번 기록하고 두 검진의 주수와 일수를 확인해 줘.'):
          !r.enabled||r.model!=='gpt-6.3-astra'?'지금은 AI를 사용할 수 없어. 보고서는 계속 볼 수 있어.':
          !r.remaining?reportBalance628(r):reportRequest628?'이전 요청이 끝난 뒤 새로고침으로 확인해 줘.':'';
        job.topics=parts.map(function(s){return s.key;});job.parts=parts;job.focus=focus;
        var saved=fresh&&reportCache630.find(function(x){
          return job.signature===x.signature&&focus===x.focus&&x.topics.join()===job.topics.join();
        });
        el('reportPick630').classList.toggle('hidden',!!reason&&!saved);
        el('reportResult628').replaceChildren();
        scope.replaceChildren();
        job.ready=!reason&&!!n&&!need&&!saved;
        if(job.unsent&&navigator.onLine===false){
          job.ready=false;reportCheck628(false);
          text(status,'전송하지 않았어. 연결되면 선택한 내용을 확인하고 다시 동의해 줘.');return;
        }
        reportCheck628(job.ready);
        text(status,reason||'GPT-6.3 Astra · '+reportBalance628(r));
        if(saved){
          text(status,'이번 해설 · 추가 차감 없음 · '+reportBalance628(r));result630(job,saved.answer);
        }else if(job.ready){
          var label=select.options[select.selectedIndex].textContent;
          text(scope,'OpenAI에 보낼 내용 · '+(r.born?'출생 후':'임신 중')+' · '+({week:'주간',month:'월간',overall:'종합 90일'})[r.mode]+' · '+label);
          parts.forEach(function(s){
            scope.appendChild(duoNode('strong',s.title));
            s.lines.forEach(function(l){scope.appendChild(duoNode('p',l));});
          });
          text(el('reportSend628'),'선택 '+n+'개만 보내기 · 1회 사용');
        }
      }
      function resumeUnsent636(){
        var job=reportJob628;
        if(!reportCurrent628(job)||!job.unsent||!job.data||job.locked)return;
        if(!reportFresh628(job)){invalidateReport630();return;}
        reportReady628(job);
      }
      function sendReport628(){
        var job=reportJob628;
        if(!reportCurrent628(job)||!job.ready||reportRequest628||!el('reportConfirm628').checked)return;
        if(job.focus!==el('reportFocus630').value){reportReady628(job);return;}
        var r=job.data,status=el('reportBalance628');
        if(!reportFresh628(job)||state.expiring){
          job.ready=false;job.unsent=false;job.data=null;clearReport628();
          var stale='날짜나 자료가 바뀌어 전송하지 않았어. 새로고침으로 다시 확인해 줘.';
          text(el('reportState628'),stale);text(status,stale);return;
        }
        if(navigator.onLine===false){
          job.unsent=true;reportReady628(job);return;
        }
        job.unsent=false;job.locked=true;job.ready=false;reportCheck628(false);el('reportFocus630').disabled=true;
        var actions=el('reportActions630');
        actions.replaceChildren(action630('요청 상태 보기',function(){jump630('reportReview630');}));
        job.buttons.forEach(function(x){x.b.disabled=true;});
        var payload={mode:r.mode,anchor:r.anchor,id:uuid(),confirmed:true,asOf:r.asOf,revision:r.revision,sections:job.parts,born:r.born,topics:job.topics,focus:job.focus};
        var request=job.pending=reportRequest628={};
        show(el('reportCancel628'));text(status,'AI 해설을 준비하고 있어. 화면을 바꿔도 횟수가 차감될 수 있어.');
        function active(){return reportCurrent628(job)&&job.pending===request;}
        function stop(message){
          job.pending=null;hide(el('reportCancel628'));hide(el('reportPick630'));text(status,message);
          var label='남은 횟수 확인 · 다시 선택';
          job.check=function(){
            if(!reportCurrent628(job)||job.data!==r||state.expiring)return;
            if(reportRequest628===request){
              request.after=job.check;
              text(status,'요청 처리가 끝나면 남은 횟수만 확인할게. 해설은 다시 보내지 않아.');return;
            }
            viewReport628(job.mode,job.anchor);
          };
          actions.replaceChildren(action630(label,job.check));
          var retry=action630(label,job.check);
          retry.className='home-text-button';status.appendChild(retry);
        }
        request.cancel=function(){
          if(active())stop('기다리기를 취소했어. 이미 보낸 요청은 차감될 수 있어.');
        };
        callApi('apiGrowthExplainV630',[job.owner,payload],34000).then(unwrap).then(function(answer){
          if(!active())return;
          if(!reportFresh628(job)){stop('날짜나 설정이 바뀌었어. 새로고침해 줘.');return;}
          if(!answer||answer.limit!==r.limit||!Number.isSafeInteger(answer.remaining)||answer.remaining<0||answer.remaining>r.limit)throw Error();
          if(answer.unavailable){
            var messages={stale:'기록이나 설정이 바뀌었어. 새로고침한 뒤 내용을 다시 확인해 줘.',limit:'이번 달 횟수를 모두 썼어.',
              disabled:'지금은 AI를 사용할 수 없어.',duplicate:'이미 처리한 요청이야.',busy:'마지막 요청에서 20초가 지난 뒤 새로고침해 줘.',
              budget:'일콩 전용 키의 월 예산을 모두 썼어.',billing:'OpenAI 결제 한도나 크레딧을 확인해 줘.',
              capacity:'지금은 요청이 제한돼 있어. 잠시 뒤 다시 확인해 줘.',setup:'AI 연결 설정과 모델 권한을 확인해 줘.',
              timeout:'응답 시간이 초과됐어. 자동으로 다시 보내지 않아.'};
            stop((Object.prototype.hasOwnProperty.call(messages,answer.reason)?messages[answer.reason]:'해설을 받지 못했어. 자동으로 다시 보내지 않아.')+
              (['stale','disabled','limit'].includes(answer.reason)?'':' '+reportBalance628(answer)));return;
          }
          function ok(s,max){return typeof s==='string'&&s.trim()&&s.length<=max;}
          if(answer.model!==r.model||!ok(answer.explanation,550)||!ok(answer.caution,350)||!ok(answer.nextTip,220)||!Array.isArray(answer.questions)||answer.questions.length!==2||
             !answer.questions.every(function(q){return ok(q,160)&&!/[\r\n]/.test(q);})||answer.questions[0].trim()===answer.questions[1].trim())throw Error();
          job.pending=null;job.locked=false;r.remaining=answer.remaining;
          reportCache630.unshift({home:state.revision,owner:job.owner,phase:job.phase,day:r.asOf,rev:r.revision,period:r.mode+r.anchor,
            signature:job.signature,topics:job.topics,focus:job.focus,answer:answer});
          reportCache630.length=Math.min(6,reportCache630.length);
          actions.replaceChildren(pick646(job,reportCache630[0]));
          if(r.remaining)actions.appendChild(pick646(job));
          reportReady628(job);text(status,reportBalance628(r));jump630('reportResult628');
        }).catch(function(){
          if(active()){
            stop('결과를 확인하지 못했어. 자동으로 다시 보내지 않아. 새로고침으로 남은 횟수를 확인해 줘.');
            job.unsent=true;
          }
        }).finally(function(){
          if(reportRequest628!==request)return;
          reportRequest628=null;
          if(request.after)request.after();
        });
      }
      function bindReport628(){
        var routes={overall:'aiReport628',week:'aiWeek628',month:'aiMonth628'};
        Object.keys(routes).forEach(function(mode){
          el(routes[mode]).onclick=function(){openReport628(mode,'',this);};
          el(reportTabs628[mode]).onclick=function(){
            if(reportCurrent628(reportJob628)&&reportJob628.mode!==mode)viewReport628(mode,reportJob628.back.anchors[mode]||'');
          };
        });
        el('reportClose628').onclick=closeReport628;
        el('reportSheet628').onclick=function(e){if(e.target===this)closeReport628();};
        el('reportRefresh628').onclick=function(){
          var job=reportJob628;
          if(reportCurrent628(job)){
            if(job.check)job.check();else viewReport628(job.mode,job.anchor);
          }
        };
        function shift(key){
          var job=reportJob628;
          if(reportCurrent628(job)&&job.data&&job.data[key])viewReport628(job.mode,job.data[key]);
        }
        el('reportPrev628').onclick=function(){shift('prev');};
        el('reportNext628').onclick=function(){shift('next');};
        el('reportConfirm628').onchange=function(){
          el('reportSend628').disabled=!(this.checked&&reportCurrent628(reportJob628)&&reportJob628.ready&&!reportRequest628);
        };
        el('reportSend628').onclick=sendReport628;
        el('reportCancel628').onclick=function(){
          if(reportRequest628)reportRequest628.cancel();
        };
      }
