      // Browser permission, local subscription and server registration can fail separately.
      function webPushReady(){
        return new Promise(function(resolve,reject){
          var timer=setTimeout(function(){reject(Error('알림 준비가 늦어지고 있어. 연결을 확인한 뒤 다시 시도해 줘.'));},8500);
          navigator.serviceWorker.ready.then(function(reg){
            clearTimeout(timer);
            if(!reg.pushManager)reject(Error('이 브라우저에서는 웹 알림을 사용할 수 없어.'));
            else resolve(reg.pushManager);
          },function(error){clearTimeout(timer);reject(error);});
        });
      }
      function pushOwner(token){return !!(state.session&&state.session.token===token&&!state.logoutBusy);}
      function pendingPushKey(){return 'ilkong_push_pending_'+currentUserId();}
      function markPushIssue(reason){
        if(reason)storageSet(pendingPushKey(),reason);else storageRemove(pendingPushKey());
        state.pushIssue=reason;
        state.pushSync631=reason?'':currentUserId()+JSON.stringify(pushFields631());
      }
      function resetPush631(){
        state.pushSync631='';state.pushLocalError=false;state.notifyJob=null;
        ['notifyStatus','pushStatus'].forEach(function(id){text(el(id),'');});
        hide(el('retryNotify'));hide(el('pushActiveTools'));
      }
      function pushNote631(message,retry){
        var failed=state.pushLocalError,warning=retry&&el('notifyHidePreview').checked?' 내용이 보일 수 있어.':'';
        el('retryNotify').classList.toggle('hidden',!retry);
        text(el('notifyStatus'),(failed?'기기 저장 공간을 확인해 줘. ':'')+message+warning);
      }
      function pushLocal631(){
        pushNote631(state.pushLocalError?'이 기기에 선택을 저장하지 못했어.':'선택은 이 기기에만 저장돼. 알림을 연결해야 적용돼.');
      }
      function pushFields631(){
        return {post:el('notifyPost').checked,care:el('notifyCare').checked,handover:el('notifyHandover').checked,comment:el('notifyComment').checked,reaction:el('notifyReaction').checked,hidePreview:el('notifyHidePreview').checked,quiet:el('notifyQuiet').checked};
      }
      function pushBusy(busy){
        state.pushBusy=busy;
        if(busy)state.notifyJob=null;
        ['notifyPost','notifyCare','notifyHandover','notifyComment','notifyReaction','notifyHidePreview','notifyQuiet','enablePushBtn','disablePushBtn','retryNotify','testPushBtn'].forEach(function(id){el(id).disabled=busy;});
      }
      function checkPushSubscriptionStatus(){
        var token=state.session&&state.session.token;
        if(!pushOwner(token)||!token||state.pushBusy)return;
        var job=state.notifyJob={},status=el('pushStatus'),enable=el('enablePushBtn'),tools=el('pushActiveTools');
        var issue=storageGet(pendingPushKey())||state.pushIssue||'';
        pushLocal631();
        hide(tools);hide(enable);
        if(window.IlkongNotify){
          ['notifyCare','notifyHandover','notifyReaction','notifyHidePreview'].forEach(function(id){hide(el(id).parentElement);});
          hide(el('previewNote'));
          pushNote631('설치 앱에서 공감은 댓글 설정을 따라. 새 알림에는 내용을 숨겨. 이전 알림은 휴대폰에서 지울 수 있어.');
          text(status,'앱 알림은 휴대폰 설정에서 확인해 줘.');return;
        }
        if(!isPushSupported()){
          var ios=/iphone|ipad|ipod/i.test(navigator.userAgent)||navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1;
          text(status,ios&&!navigator.standalone?'아이폰·아이패드는 Safari 공유 메뉴에서 홈 화면에 추가한 뒤 그 아이콘으로 열어 줘.':'현재 환경에서는 웹 푸시 알림을 지원하지 않아.');
          return;
        }
        if(Notification.permission==='denied'){
          text(status,'알림 권한이 차단되어 있어. 브라우저나 휴대폰 설정에서 일콩 알림을 허용해 줘.');return;
        }
        text(status,'기기 알림 상태 확인 중…');pushNote631('');
        return webPushReady().then(function(manager){return manager.getSubscription();}).then(function(sub){
          if(!pushOwner(token)||job!==state.notifyJob||state.pushBusy)return;
          var bound=storageGet('ilkong_push_user');
          if(!sub||issue==='register'||bound&&bound!==currentUserId()||Notification.permission!=='granted'){
            pushLocal631();show(enable);enable.disabled=false;
            text(enable,sub?'알림 다시 연결하기':'이 기기에서 알림 켜기');
            text(status,!sub?'기기 알림 꺼짐':bound&&bound!==currentUserId()?'다른 계정에 연결돼 있어. 다시 연결하면 이 계정의 알림을 받아.':'알림 연결을 완료하지 못했어. 다시 연결해 줘.');
            if(sub&&(!bound||bound===currentUserId())){show(tools);hide(el('testPushBtn'));}
          }else{
            var pending=issue==='prefs'||issue==='local';
            show(tools);el('testPushBtn').classList.toggle('hidden',pending);
            text(status,bound?'기기 알림 연결됨':'브라우저 구독 있음 · 이 계정과의 연결은 확인이 필요해.');
            if(pending)pushNote631((navigator.onLine===false?'오프라인이야. ':'')+
              (state.pushLocalError?'':'선택은 이 기기에만 저장했어. ')+'서버 반영을 확인하지 못했어. 연결 후 다시 저장해 줘.',true);
            else pushNote631(state.pushSync631===currentUserId()+JSON.stringify(pushFields631())?'서버에 설정을 반영했어.':'항목을 바꾸면 자동으로 저장해.');
          }
        }).catch(function(error){
          if(!pushOwner(token)||job!==state.notifyJob)return;
          pushNote631('서버 반영 여부는 연결 후 확인해 줘.',issue==='prefs');text(status,'기기 연결을 확인하지 못했어. 잠시 뒤 다시 시도해 줘.');
          show(enable);enable.disabled=false;text(enable,'알림 연결 다시 시도');
        });
      }
      function registerSubscription(token,sub,prefs){
        var keys=sub.toJSON().keys||{};
        return callApi('apiSubscribePush',[token,{endpoint:sub.endpoint,keys:keys,prefs:prefs,userAgent:navigator.userAgent}],15000).then(unwrap);
      }
      async function enablePushNotifications(){
        if(!isPushSupported()||!state.session||state.logoutBusy||state.pushBusy)return;
        var token=state.session.token,prefs=pushFields631();
        if(navigator.onLine===false){text(el('pushStatus'),'인터넷에 연결한 뒤 알림을 다시 연결해 줘.');return;}
        pushBusy(true);text(el('pushStatus'),'기기 알림을 연결하고 있어…');
        try{
          // Ask directly from the gesture, before waiting for the worker.
          if(await Notification.requestPermission()!=='granted'){
            if(pushOwner(token)){
              text(el('pushStatus'),'알림 권한이 허용되지 않았어. 휴대폰이나 브라우저 설정에서 확인해 줘.');
              if(Notification.permission==='denied')hide(el('enablePushBtn'));
            }
            return;
          }
          if(!pushOwner(token))return;
          markPushIssue('register');
          var manager=await webPushReady();
          if(!pushOwner(token))return;
          var sub=await manager.getSubscription();
          if(!sub&&pushOwner(token))sub=await manager.subscribe({userVisibleOnly:true,applicationServerKey:urlBase64ToUint8Array(VAPID_PUBLIC_KEY)});
          if(!pushOwner(token))return;
          await registerSubscription(token,sub,prefs);
          if(!pushOwner(token))return;
          storageSet('ilkong_push_user',currentUserId());
          markPushIssue('');saveNotifyPrefs(prefs);
          toast('알림을 연결했어.');pushBusy(false);checkPushSubscriptionStatus();
        }catch(error){
          if(!pushOwner(token))return;
          pushLocal631();text(el('pushStatus'),'알림 연결을 마치지 못했어. 인터넷과 권한을 확인해 줘.');
          show(el('enablePushBtn'));text(el('enablePushBtn'),'알림 다시 연결하기');
        }finally{if(pushOwner(token))pushBusy(false);}
      }
      async function disablePushNotifications(){
        if(!state.session||state.logoutBusy||state.pushBusy)return;
        var token=state.session.token,stopped=false;
        pushBusy(true);text(el('pushStatus'),'이 기기의 알림을 끄고 있어…');
        try{
          var sub=await (await webPushReady()).getSubscription();
          if(!pushOwner(token))return;
          if(sub&&!(await sub.unsubscribe()))throw Error('브라우저에서 해제를 완료하지 못했어.');
          if(!pushOwner(token))return;
          stopped=true;storageRemove('ilkong_push_user');markPushIssue('');state.pushSync631='';pushLocal631();
          hide(el('pushActiveTools'));show(el('enablePushBtn'));text(el('enablePushBtn'),'이 기기에서 알림 켜기');
          if(sub)await callApi('apiUnsubscribePush',[token,{endpoint:sub.endpoint}],10000).then(unwrap);
          if(pushOwner(token)){text(el('pushStatus'),'이 기기에서 알림을 껐어.');}
        }catch(error){
          if(pushOwner(token))text(el('pushStatus'),stopped?'브라우저 알림을 껐어. 서버의 구독 정리는 확인하지 못했어.':'알림을 끄지 못했어. 다시 시도해 줘.');
        }finally{if(pushOwner(token))pushBusy(false);}
      }
      async function collectNotifyPrefs(){
        if(!state.session||state.logoutBusy||state.pushBusy)return;
        var token=state.session.token,prefs=pushFields631();
        saveNotifyPrefs(prefs);
        var bound=storageGet('ilkong_push_user');
        if(storageGet(pendingPushKey())==='register'||state.pushIssue==='register'||bound&&bound!==currentUserId()){
          return checkPushSubscriptionStatus();
        }
        if(window.IlkongNotify||!isPushSupported()||Notification.permission!=='granted'){
          markPushIssue('local');return checkPushSubscriptionStatus();
        }
        markPushIssue('prefs');pushNote631('서버에 설정을 반영하고 있어…');pushBusy(true);
        try{
          var sub=await (await webPushReady()).getSubscription();
          if(!pushOwner(token))return;
          if(!sub){markPushIssue('local');return;}
          if(navigator.onLine===false)return;
          if((storageGet('ilkong_push_user')||'')!==(bound||'')){markPushIssue('register');return;}
          await callApi('apiSubscribePush',[token,{endpoint:sub.endpoint,prefs:prefs,onlyUpdatePrefs:true}],10000).then(unwrap);
          if(!pushOwner(token))return;
          storageSet('ilkong_push_user',currentUserId());markPushIssue('');
          toast('알림 설정을 저장했어.');
        }catch(error){
          if(pushOwner(token)&&error&&error.code==='CONFLICT')markPushIssue('register');
        }finally{if(pushOwner(token)){pushBusy(false);await checkPushSubscriptionStatus();}}
      }
