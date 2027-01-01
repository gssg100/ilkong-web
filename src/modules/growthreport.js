      var reportJob628=null;
      function noteReady638(owner){
        if(noteState.owner===owner&&(noteState.busy||noteState.loading||noteState.merge||noteState.orphan||noteState.conflict||noteFormDirty()&&!el('noteDate').value)){
          toast('먼저 작성 중인 검진노트를 확인해 줘.');return false;
        }
        return true;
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
           typeof r.born!=='boolean'||typeof r.revision!=='string'||!r.revision||
           r.asOf!==today()||![r.start,r.end,r.priorStart,r.priorEnd].every(day)||
           ![r.prev,r.next].every(function(s){return s===null||mode!=='overall'&&cursor(s);})||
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
      function clearReport628(){
        hide(el('reportData628'));
        ['reportPeriod628','reportPrior628','reportState628','reportNote628','reportSections628','reportWarnings628','reportActions630'].forEach(function(id){
          el(id).replaceChildren();
        });
        el('reportPrev628').disabled=el('reportNext628').disabled=true;
      }
      function resetReport628(){
        reportJob628=null;
        delete state.sheetReturn.reportSheet628;
        clearReport628();hide(el('reportSheet628'));
      }
      function closeReport628(){
        if(!reportCurrent628(reportJob628))return;
        var back=reportJob628.back;
        resetReport628();
        if(back.month!==state.monthJob)return;
        show(el('monthSheet'));
        state.dialogReturnFocus=back.focus;
        if(back.source.isConnected)back.source.focus({preventScroll:true});
      }
      function openReport628(mode,anchor,source){
        if(!state.session||state.logoutBusy||state.expiring||reportJob628||!source||source.id!=='monthReport628')return;
        if(!state.monthJob||state.monthJob.key!==anchor||el('monthSheet').classList.contains('hidden'))return;
        var back={source:source,month:state.monthJob,focus:state.dialogReturnFocus,anchors:{}};
        hide(el('monthSheet'));
        openOverlaySheet('reportSheet628');
        viewReport628(mode,anchor,back);
      }
      function viewReport628(mode,anchor,back){
        if(!back&&!reportCurrent628(reportJob628))return;
        var job=reportJob628={mode:mode,anchor:anchor,home:state.revision,phase:careBirth623(),back:back||reportJob628.back,owner:state.session.token};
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
        callApi('apiGrowthReportV628',[job.owner,{mode:mode,anchor:anchor}],24000).then(unwrap).then(function(r){
          if(!reportCurrent628(job))return;
          if(!validReport628(r,mode,anchor)){failed();return;}
          if(job.home!==state.revision||r.born!==!!job.phase||job.phase!==careBirth623()||r.end>=r.asOf){
            text(status,'날짜나 설정이 바뀌었어. 홈을 새로고침한 뒤 다시 열어 줘.');return;
          }
          job.data=r;
          if(job.phase&&r.start<=job.phase)r.prev=null;
          prev.disabled=!r.prev;next.disabled=!r.next;
          renderReport628(job);
        }).catch(failed);
      }
      function action630(label,run){
        var b=duoNode('button',label);b.type='button';b.onclick=run;return b;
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
      function input630(job,part){
        if(!reportCurrent628(job)||!job.data||state.expiring)return;
        if(!reportFresh628(job)){invalidateReport630();return;}
        var care=job.data.born,id=care?'nursery':'checkupNotes';
        if(!care&&!noteReady638(job.owner))return;
        hide(el('reportSheet628'));
        job.child=id;
        if(care){
          var key=part&&part.key;
          openNursery(kind638(key),true,key);
        }else openCheckupNotes();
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
          // Older reports may append a service notice to the short-interval label.
          if(l[3]&&!place)line(l[3].startsWith('최근 두 검진 간격이 3주 미만')?'최근 두 검진 간격은 3주 미만이야.':l[3]);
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
      function renderReport628(job){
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
              if(anchor!=null)viewReport628(r.mode,anchor);else input630(job,part);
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
        }
        text(el('reportNote628'),!n?'':r.born?'우리 아이 측정 추이 · 성장은 마지막 두 측정, 생활은 두 기간의 기록일 평균을 비교해. 출생 후 형식이 맞는 예전 글도 포함하고, 미기록일은 0으로 세지 않아.':'검진노트에 저장한 수치를 비교해.');
        if(!first)r.warnings.forEach(function(s){
          if(dayOne&&s.startsWith('이번 달은 아직')||before&&s.startsWith('출생 후 하루'))return;
          el('reportWarnings628').appendChild(duoNode('p',s));
        });
        r.sections.forEach(function(item){group.appendChild(card630(item,r.topics.includes(item.key)));});
        show(el('reportData628'));
      }
      function reportFresh628(job){
        return job.home===state.revision&&job.data.asOf===today()&&job.phase===careBirth623();
      }
      function invalidateReport630(){
        var job=reportJob628;
        if(!job||!job.data||job.child)return;
        if(!state.session||job.owner!==state.session.token){resetReport628();return;}
        if(reportFresh628(job))return;
        job.data=null;clearReport628();
        text(el('reportState628'),'날짜나 자료가 바뀌었어. 새로고침으로 다시 확인해 줘.');
      }
      function bindReport628(){
        Object.keys(reportTabs628).forEach(function(mode){
          el(reportTabs628[mode]).onclick=function(){
            if(reportCurrent628(reportJob628)&&reportJob628.mode!==mode)viewReport628(mode,reportJob628.back.anchors[mode]||'');
          };
        });
        el('reportClose628').onclick=closeReport628;
        el('reportSheet628').onclick=function(e){if(e.target===this)closeReport628();};
        el('reportRefresh628').onclick=function(){
          var job=reportJob628;
          if(reportCurrent628(job))viewReport628(job.mode,job.anchor);
        };
        function shift(key){
          var job=reportJob628;
          if(reportCurrent628(job)&&job.data&&job.data[key])viewReport628(job.mode,job.data[key]);
        }
        el('reportPrev628').onclick=function(){shift('prev');};
        el('reportNext628').onclick=function(){shift('next');};
      }
