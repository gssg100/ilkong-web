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
        el('retryNotify').classList.toggle('hidden',reason!=='prefs');
        if(reason==='prefs')text(el('notifyStatus'),el('notifyHidePreview').checked?
          '서버 저장을 확인하지 못했어. 내용이 보일 수 있어. 연결 후 다시 저장해 줘.':
          '서버 저장을 확인하지 못했어. 선택 항목을 확인하고 다시 저장해 줘.');
      }
      function pushBusy(busy){
        state.pushBusy=busy;
        ['notifyPost','notifyCare','notifyHandover','notifyComment','notifyReaction','notifyHidePreview','notifyQuiet','enablePushBtn','disablePushBtn','retryNotify','testPushBtn'].forEach(function(id){el(id).disabled=busy;});
      }
      function checkPushSubscriptionStatus(){
        var token=state.session&&state.session.token;
        if(!token||state.pushBusy)return;
        var job=state.notifyJob={},status=el('pushStatus'),enable=el('enablePushBtn'),tools=el('pushActiveTools');
        var issue=state.pushIssue||storageGet(pendingPushKey())||'';
        if(issue==='prefs')markPushIssue(issue);
        hide(tools);hide(enable);
        if(window.IlkongNotify){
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
        text(status,'기기 알림 상태 확인 중…');
        return webPushReady().then(function(manager){return manager.getSubscription();}).then(function(sub){
          if(!pushOwner(token)||job!==state.notifyJob||state.pushBusy)return;
          var bound=storageGet('ilkong_push_user');
          if(!sub||issue==='register'||bound&&bound!==currentUserId()||Notification.permission!=='granted'){
            show(enable);enable.disabled=false;
            text(enable,sub?'알림 다시 연결하기':'이 기기에서 알림 켜기');
            text(status,sub?'이 계정의 알림 연결을 완료하지 못했어. 다시 연결해 줘.':'이 기기에서 알림을 켜면 선택한 소식을 받을 수 있어.');
            if(sub){show(tools);hide(el('testPushBtn'));}
          }else{
            show(tools);show(el('testPushBtn'));
            text(status,bound?'이 브라우저에 알림이 연결돼 있어.':'브라우저에 구독이 있어. 테스트 알림으로 수신을 확인해 줘.');
          }
        }).catch(function(error){
          if(!pushOwner(token)||job!==state.notifyJob)return;
          text(status,error.message||'기기 알림 상태를 확인하지 못했어.');
          show(enable);enable.disabled=false;text(enable,'알림 연결 다시 시도');
        });
      }
      function registerSubscription(token,sub,prefs){
        var keys=sub.toJSON().keys||{};
        return callApi('apiSubscribePush',[token,{endpoint:sub.endpoint,keys:keys,prefs:prefs,userAgent:navigator.userAgent}],15000).then(unwrap);
      }
      async function enablePushNotifications(){
        if(!isPushSupported()||!state.session||state.pushBusy)return;
        var token=state.session.token;
        pushBusy(true);text(el('pushStatus'),'기기 알림을 연결하고 있어…');
        try{
          // Ask directly from the gesture, before waiting for the worker.
          if(await Notification.requestPermission()!=='granted'){
            if(pushOwner(token))text(el('pushStatus'),'알림 권한이 허용되지 않았어. 휴대폰이나 브라우저 설정에서 확인해 줘.');
            return;
          }
          if(!pushOwner(token))return;
          markPushIssue('register');
          var manager=await webPushReady();
          if(!pushOwner(token))return;
          var sub=await manager.getSubscription();
          if(!sub&&pushOwner(token))sub=await manager.subscribe({userVisibleOnly:true,applicationServerKey:urlBase64ToUint8Array(VAPID_PUBLIC_KEY)});
          if(!pushOwner(token))return;
          await registerSubscription(token,sub,notifyPrefs());
          if(!pushOwner(token))return;
          storageSet('ilkong_push_user',currentUserId());
          markPushIssue('');saveNotifyPrefs(notifyPrefs());
          toast('알림을 연결했어.');pushBusy(false);checkPushSubscriptionStatus();
        }catch(error){
          if(!pushOwner(token))return;
          text(el('pushStatus'),'알림 연결을 마치지 못했어. '+(error.message||'다시 시도해 줘.'));
          show(el('enablePushBtn'));text(el('enablePushBtn'),'알림 다시 연결하기');
        }finally{if(pushOwner(token))pushBusy(false);}
      }
      async function disablePushNotifications(){
        if(!state.session||state.pushBusy)return;
        var token=state.session.token,stopped=false;
        pushBusy(true);text(el('pushStatus'),'이 기기의 알림을 끄고 있어…');
        try{
          var sub=await (await webPushReady()).getSubscription();
          if(!pushOwner(token))return;
          if(sub&&!(await sub.unsubscribe()))throw Error('브라우저에서 해제를 완료하지 못했어.');
          if(!pushOwner(token))return;
          stopped=true;storageRemove('ilkong_push_user');markPushIssue('');
          hide(el('pushActiveTools'));show(el('enablePushBtn'));text(el('enablePushBtn'),'이 기기에서 알림 켜기');
          if(sub)await callApi('apiUnsubscribePush',[token,{endpoint:sub.endpoint}],10000).then(unwrap);
          if(pushOwner(token)){text(el('pushStatus'),'이 기기에서 알림을 껐어.');saveNotifyPrefs(notifyPrefs());}
        }catch(error){
          if(pushOwner(token))text(el('pushStatus'),stopped?'브라우저 알림을 껐어. 서버의 구독 정리는 확인하지 못했어.':'알림을 끄지 못했어. 다시 시도해 줘.');
        }finally{if(pushOwner(token))pushBusy(false);}
      }
      async function collectNotifyPrefs(event){
        if(!state.session||state.pushBusy)return;
        var token=state.session.token,prefs={post:el('notifyPost').checked,care:el('notifyCare').checked,handover:el('notifyHandover').checked,comment:el('notifyComment').checked,reaction:el('notifyReaction').checked,hidePreview:el('notifyHidePreview').checked,quiet:el('notifyQuiet').checked};
        var retry=event&&event.currentTarget===el('retryNotify');
        saveNotifyPrefs(prefs);
        if(window.IlkongNotify||!isPushSupported()||Notification.permission!=='granted')return;
        var bound=storageGet('ilkong_push_user');
        if(storageGet(pendingPushKey())==='register'||bound&&bound!==currentUserId()){
          text(el('notifyStatus'),'이 기기에만 선택을 저장했어. 알림을 다시 연결해야 적용돼.');return;
        }
        markPushIssue('prefs');text(el('notifyStatus'),'알림 설정을 저장하고 있어…');hide(el('retryNotify'));pushBusy(true);
        try{
          var sub=await (await webPushReady()).getSubscription();
          if(!pushOwner(token))return;
          if(sub){
            if(retry)await registerSubscription(token,sub,prefs);
            else await callApi('apiSubscribePush',[token,{endpoint:sub.endpoint,prefs:prefs,onlyUpdatePrefs:true}],10000).then(unwrap);
            if(!pushOwner(token))return;
            storageSet('ilkong_push_user',currentUserId());
          }
          markPushIssue('');saveNotifyPrefs(prefs);
          if(sub)toast('알림 설정을 저장했어.');
          else text(el('notifyStatus'),'이 기기에 알림을 켜면 선택한 설정이 적용돼.');
        }catch(error){
          if(pushOwner(token))markPushIssue('prefs');
        }finally{if(pushOwner(token)){pushBusy(false);checkPushSubscriptionStatus();}}
      }
