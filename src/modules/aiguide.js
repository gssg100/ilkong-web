      // The hub checks only the account allowance. Comparison views keep their own consent flow.
      var aiGuide626=null;
      function updateCheckHint626(loaded){
        var hint=el('aiCheckHint626');
        if(!loaded||!el('fetalReport').hidden){hide(hint);return;}
        text(hint,'검진 수치를 저장하면 여기에 변화가 보여. 같은 항목을 3주 이상 간격으로 두 번 기록하고 각 검사 당시 주수와 일수를 적으면 AI 해설을 볼 수 있어.');
        show(hint);
      }
      function moreEntry636(missing){
        var more=el('aiMore626'),tab=document.querySelector('[data-tab=growth]'),target=missing?'settings':'aiSheet626';
        text(more.querySelector('b').firstChild,missing?'출생일 확인 ':'AI 해설 ');
        more.setAttribute('aria-controls',target);
        tab.setAttribute('aria-controls',target);
        tab.setAttribute('aria-label',missing?'출생일 확인':'성장·AI');
        text(tab.lastChild,missing?'출생일':'성장·AI');
      }
      function renderAIEntry626(p){
        var born=!!careBirth623(),missing=needsBirth635();
        moreEntry636(missing);
        if(guideActive626(aiGuide626)&&(missing||born!==aiGuide626.born))closeAIGuide626();
        text(el('aiHomeHint626'),missing?'':born?'몸무게 · 수유 등':'검진 수치');
        el('aiHome626').classList.toggle('hidden',missing);
        el('aiDate635').classList.toggle('hidden',!missing);
      }
      function needsBirth635(){
        var app=state.home&&state.home.app||{};
        return String(app.pregnancy&&app.pregnancy.phase||app.phase).toUpperCase()==='BORN'&&!careBirth623();
      }
      function goBirth635(){
        if(!state.session||state.logoutBusy||state.expiring)return;
        if(!needsBirth635()){renderAIEntry626();openAIGuide626(false);return;}
        openSettings();settingsPage('dates');
        var status=el('birthStatus');
        status.focus({preventScroll:true});status.scrollIntoView({block:'center'});
      }
      function resetAIGuide626(logout){
        aiGuide626=null;
        hide(el('aiSheet626'));hide(el('aiRetry626'));hide(el('aiCheckHint626'));
        el('aiDemo626').open=false;
        ['aiStatus626','aiPhase626','aiSample626','aiExplain626','aiAskOne626','aiAskTwo626'].forEach(function(id){text(el(id),'');});
        if(logout){
          if(typeof resetReport628==='function')resetReport628();
          delete state.sheetReturn.aiSheet626;
          text(el('aiHomeHint626'),'');
          hide(el('aiDate635'));show(el('aiHome626'));moreEntry636(false);
          ['aiCheck626','aiGrowth626','aiLife626','aiPhase626'].forEach(function(id){hide(el(id));});
        }
      }
      function closeAIGuide626(){
        resetAIGuide626();closeOverlaySheet('aiSheet626');
      }
      function guideActive626(job){
        return !!(job&&job===aiGuide626&&state.session&&state.session.token===job.owner&&!state.logoutBusy&&!el('aiSheet626').classList.contains('hidden'));
      }
      function aiStatus626(){
        var job=aiGuide626,status=el('aiStatus626'),retry=el('aiRetry626');
        if(!guideActive626(job)||job.checking)return;
        job.checking=true;hide(retry);
        text(status,'이번 달 남은 횟수를 확인하고 있어.');
        function failed(){
          if(!guideActive626(job))return;
          job.checking=false;show(retry);
          text(status,'남은 횟수를 확인하지 못했어.');
        }
        if(navigator.onLine===false){failed();return;}
        callApi('apiCareAIStatusV626',[job.owner],9000).then(unwrap).then(function(r){
          if(!guideActive626(job))return;
          if(!r||typeof r.enabled!=='boolean'||!Number.isSafeInteger(r.limit)||r.limit<1||
             !Number.isSafeInteger(r.remaining)||r.remaining<0||r.remaining>r.limit){failed();return;}
          job.checking=false;
          if(!r.enabled){text(status,'지금은 AI 연결이 꺼져 있어. 수치는 비교할 수 있어.');show(retry);return;}
          var model=r.model==='gpt-6.3-astra'?'GPT-6.3 Astra · ':'';
          text(status,model+(r.remaining?'이번 달 '+r.limit+'회 중 '+r.remaining+'회 남았어.':'이번 달 '+r.limit+'회를 모두 썼어. 다음 달에 다시 쓸 수 있어.'));
        }).catch(failed);
      }
      function openAIGuide626(fromMore){
        if(!state.session||state.logoutBusy||state.expiring)return;
        var born=!!careBirth623();
        var phase=el('aiPhase626'),back=fromMore?'moreSheet':'';
        if(fromMore)hide(el('moreSheet'));
        if(needsBirth635()){
          resetAIGuide626();goBirth635();
          if(back)state.sheetReturn.settings=back;
          return;
        }
        aiGuide626={owner:state.session.token,born:born,back:back};
        el('aiCheck626').classList.toggle('hidden',born);
        el('aiGrowth626').classList.toggle('hidden',!born);
        el('aiLife626').classList.toggle('hidden',!born);
        if(!born){
          text(phase,'출생일을 등록한 뒤에는 성장곡선과 생활 기록을 비교할 수 있어.');
          show(phase);
        }else hide(phase);
        el('aiDemo626').open=false;
        text(el('aiSample626'),born?'가상 수유 기록 · 이전 7일 중 2일, 최근 7일 중 3일':'가상 추정 체중 · 24주 3일 690 g → 28주 3일 1,130 g');
        text(el('aiExplain626'),born?'기록한 날짜 수가 달라. 기록하지 않은 날의 양이나 횟수는 알 수 없어.':'두 검진의 추정 체중 차이는 440 g이야. 이 두 값으로 그사이에 매일 얼마나 자랐는지는 알 수 없어.');
        text(el('aiAskOne626'),born?'기록이 빠진 날이 있을 때 무엇까지 비교할 수 있을까요?':'이 두 시점의 추정 체중을 어떻게 해석하면 될까요?');
        text(el('aiAskTwo626'),born?'다음 진료까지 수유에 관해 어떤 내용을 적어 오면 좋을까요?':'다음 검진에서 어떤 항목을 함께 확인하면 좋을까요?');
        openOverlaySheet('aiSheet626',back);
        el('aiSheet626').querySelector('.sheet').scrollTop=0;
        aiStatus626();
      }
      function openAIComparison626(mode){
        var job=aiGuide626,check=mode==='check';
        if(!guideActive626(job)||check===job.born)return;
        if(needsBirth635()||job.born!==!!careBirth623()){openAIGuide626(!!job.back);return;}
        var id=check?'checkupNotes':'nursery',sheet=el(id),load,seq,comparison;
        var focus=state.dialogReturnFocus;
        resetAIGuide626();delete state.sheetReturn.aiSheet626;
        if(check){
          load=openCheckupNotes();seq=noteState.seq;
        }else{
          openNursery('',true);
          load=careOpen623(mode,true,true);comparison=state.nursery.comparison;
        }
        if(job.back)state.sheetReturn[id]=job.back;
        state.dialogReturnFocus=focus;
        Promise.resolve(load).then(function(ok){
          if(!state.session||state.session.token!==job.owner||state.logoutBusy||sheet.classList.contains('hidden'))return;
          if(check?seq!==noteState.seq:!state.nursery||!comparison||state.nursery.comparison!==comparison)return;
          if(check&&!ok){toast('검진노트를 불러오지 못했어. 잠시 뒤 다시 확인해 줘.');return;}
          // A late response must not take focus away from an editor.
          var active=document.activeElement;
          if(sheet.contains(active)&&active!==el(check?'closeCheckupNotes':'careClose'))return;
          var root=el(check?'fetalReport':'carePanel623');
          var box=root.querySelector(check?'#fetalAI':'#careAI624');
          var target=box||root.querySelector(check?'.fr-reason':'#careReason624')||(check?el('aiCheckHint626'):root);
          if(box)box.open=true;
          target.scrollIntoView({block:'start'});
          if(box)box.querySelector('summary').focus({preventScroll:true});
        });
      }
      function bindAIGuide626(){
        el('aiDate635').onclick=goBirth635;
        el('aiHome626').onclick=function(){openAIGuide626(false);};
        el('aiMore626').onclick=function(){openAIGuide626(true);};
        el('aiClose626').onclick=closeAIGuide626;
        el('aiSheet626').onclick=function(e){if(e.target===this)closeAIGuide626();};
        el('aiRetry626').onclick=aiStatus626;
        el('aiCheck626').onclick=function(){openAIComparison626('check');};
        el('aiGrowth626').onclick=function(){openAIComparison626('growth');};
        el('aiLife626').onclick=function(){openAIComparison626('life');};
      }
