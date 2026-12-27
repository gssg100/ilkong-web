      // Keep each report and consent in memory for this view and this signed-in session only.
      var reportJob628=null,reportRequest628=null;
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
        hide(el('reportData628'));reportCheck628(false);
        ['reportPeriod628','reportPrior628','reportState628','reportNote628','reportSections628','reportWarnings628',
         'reportBalance628','reportScope628','reportResult628'].forEach(function(id){el(id).replaceChildren();});
        el('reportPrev628').disabled=el('reportNext628').disabled=true;
      }
      function resetReport628(){
        reportJob628=reportRequest628=null;
        delete state.sheetReturn.reportSheet628;
        clearReport628();hide(el('reportSheet628'));
      }
      function closeReport628(){
        var job=reportJob628;
        if(!reportCurrent628(job))return;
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
          resetAIGuide626();delete state.sheetReturn.aiSheet626;
        }
        openOverlaySheet('reportSheet628');
        viewReport628(mode,anchor,back);
      }
      function viewReport628(mode,anchor,back){
        if(!back&&!reportCurrent628(reportJob628))return;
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
        callApi('apiGrowthReportV628',[job.owner,{mode:mode,anchor:anchor}],24000).then(unwrap).then(function(r){
          if(!reportCurrent628(job))return;
          if(!validReport628(r,mode,anchor)){failed();return;}
          if(r.born!==!!job.phase||job.phase!==careBirth623()||r.end>=r.asOf){
            text(status,'날짜나 설정이 바뀌었어. 홈을 새로고침한 뒤 다시 열어 줘.');return;
          }
          job.data=r;
          prev.disabled=!r.prev;next.disabled=!r.next;
          renderReport628(job);
        }).catch(failed);
      }
      // Reuse only displayed comparisons. Rank by coverage, never by the size of a change.
      function reportHighlight628(r){
        var missing='',place='',growth='',life='',readings=0,days=0;
        r.sections.forEach(function(item){
          var lines=item.lines,label=item.title+' · ';
          if(!missing&&lines.some(function(s){return s.includes('양 미입력 ');}))missing=label+'양을 적지 않은 기록도 횟수에는 포함돼.';
          if(r.topics.indexOf(item.key)<0)return;
          if(!place&&lines.includes('측정 장소가 다르거나 빠져 있어.'))place=label+'측정 장소를 먼저 확인해 봐.';
          var n=/이번 기간 (\d+)회$/.exec(lines[0]),d=/^이번 · (\d+)\//.exec(lines[1]),change=lines[2]||'';
          if(n&&+n[1]>readings&&change.startsWith('최근 ')){
            readings=+n[1];growth=label+change.split(' · ')[0];
          }else if(d&&+d[1]>days&&change.startsWith('기록일 평균 ')){
            days=+d[1];life=label+change.split(' (')[0];
          }
        });
        return missing||place||growth||life;
      }
      function renderReport628(job){
        var r=job.data,dayOne=r.start>r.end,topics=new Set(r.topics),count=topics.size;
        function range(a,b){
          return a.replace(/-/g,'.')+' – '+(a.slice(0,4)===b.slice(0,4)?b.slice(5):b).replace(/-/g,'.');
        }
        text(el('reportPeriod628'),dayOne?r.start.slice(0,7).replace('-','년 ')+'월':range(r.start,r.end));
        text(el('reportPrior628'),dayOne||r.priorStart>r.priorEnd?'어제까지 저장한 기록 기준':'이전 '+range(r.priorStart,r.priorEnd));
        var message=dayOne?'이전 달 보고서는 왼쪽 화살표로 볼 수 있어.':
          !r.sections.length?'이 기간에 표시할 '+(r.born?'성장·생활 기록이 없어. 함께 공유한 기록만 보여.':'검진 수치가 없어. 검진노트의 수치 입력란을 확인해 줘.'):
          (r.born?'출생 후 성장·생활':'임신 중 검진')+' · 기록에서 계산한 '+r.sections.length+'개 항목';
        text(el('reportState628'),message);
        var hint=!dayOne&&reportHighlight628(r);
        if(hint)el('reportState628').appendChild(duoNode('span',hint,'rp-key'));
        r.warnings.forEach(function(s){el('reportWarnings628').appendChild(duoNode('p',s));});
        text(el('reportNote628'),count?'아래 ‘전송 대상’ 표시가 있는 항목만 동의 후 AI에 보내.':'');
        var group=el('reportSections628');
        r.sections.forEach(function(item){
          var article=duoNode('article'),head=duoNode('h3',item.title);
          head.appendChild(duoNode('span',topics.has(item.key)?'전송 대상':'앱에서만',topics.has(item.key)?'rp-in':''));
          article.appendChild(head);
          item.lines.forEach(function(s){article.appendChild(duoNode('p',s));});
          group.appendChild(article);
        });
        text(el('reportScope628'),(r.born?'출생 후':'임신 중')+' · '+({week:'주간',month:'월간',overall:'종합 90일'})[r.mode]+
          ' 구분과 전송 대상 '+count+'개 항목의 이름과 내용을 보내. AI가 설명과 진료 질문, 다음 기록 팁을 골라 줘.');
        show(el('reportData628'));
        reportReady628(job);
      }
      function reportBalance628(r){
        return r.remaining?'이번 달 앱에서 '+r.limit+'회 중 '+r.remaining+'회 남았어.':'이번 달 앱에서 '+r.limit+'회를 모두 썼어. 다음 달에 다시 쓸 수 있어.';
      }
      function reportFresh628(job){
        return job.data.asOf===today()&&job.phase===careBirth623();
      }
      function reportReady628(job){
        var r=job.data;
        var reason=!reportFresh628(job)?'날짜나 설정이 바뀌었어. 새로고침으로 확인해 줘.':
          !r.topics.length?(r.born?'성장은 서로 다른 날의 두 측정이, 생활은 두 기간에 공통으로 기록한 항목이 필요해.':'같은 항목을 3주 이상 간격으로 두 번 기록하고 두 검진의 주수와 일수를 확인해 줘.'):
          !r.enabled||r.model!=='gpt-6.3-astra'?'지금은 AI를 사용할 수 없어. 보고서는 계속 볼 수 있어.':
          !r.remaining?reportBalance628(r):reportRequest628?'이전 요청이 끝난 뒤 새로고침으로 확인해 줘.':'';
        text(el('reportBalance628'),reason||'GPT-6.3 Astra · '+reportBalance628(r));
        job.ready=!reason;reportCheck628(job.ready);
      }
      function sendReport628(){
        var job=reportJob628;
        if(!reportCurrent628(job)||!job.ready||reportRequest628||!el('reportConfirm628').checked)return;
        job.ready=false;reportCheck628(false);
        var r=job.data,status=el('reportBalance628');
        if(!reportFresh628(job)||navigator.onLine===false){
          text(status,'연결과 날짜를 확인하고 새로고침을 눌러 줘. 전송하지 않았어.');return;
        }
        var payload={mode:r.mode,anchor:r.anchor,id:uuid(),confirmed:true,asOf:r.asOf,revision:r.revision,sections:r.sections,born:r.born,topics:r.topics};
        var request=job.pending=reportRequest628={};
        show(el('reportCancel628'));text(status,'AI 해설을 준비하고 있어. 화면을 바꿔도 횟수가 차감될 수 있어.');
        function active(){return reportCurrent628(job)&&job.pending===request;}
        function stop(message){job.pending=null;hide(el('reportCancel628'));text(status,message);}
        callApi('apiGrowthExplainV628',[job.owner,payload],34000).then(unwrap).then(function(answer){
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
          if(answer.model!==r.model||!ok(answer.explanation,550)||!ok(answer.nextTip,220)||!Array.isArray(answer.questions)||answer.questions.length!==2||
             !answer.questions.every(function(q){return ok(q,160)&&!/[\r\n]/.test(q);})||answer.questions[0].trim()===answer.questions[1].trim())throw Error();
          stop(reportBalance628(answer));
          var result=el('reportResult628'),list=duoNode('ol');
          answer.questions.forEach(function(q){list.appendChild(duoNode('li',q));});
          result.append(duoNode('strong','AI가 고른 설명'),duoNode('p',answer.explanation),duoNode('strong','진료 때 물어볼 질문'),list,
            duoNode('strong','다음 기록 팁'),duoNode('p',answer.nextTip));
          result.scrollIntoView({block:'nearest'});
        }).catch(function(){
          if(active())stop('결과를 확인하지 못했어. 자동으로 다시 보내지 않아. 새로고침으로 남은 횟수를 확인해 줘.');
        }).finally(function(){if(reportRequest628===request)reportRequest628=null;});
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
          if(reportCurrent628(reportJob628))viewReport628(reportJob628.mode,reportJob628.anchor);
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
          if(!reportCurrent628(reportJob628)||!reportJob628.pending)return;
          reportJob628.pending=null;hide(this);
          text(el('reportBalance628'),'기다리기를 취소했어. 전송된 요청은 차감될 수 있어. 잠시 뒤 새로고침해 줘.');
        };
      }
