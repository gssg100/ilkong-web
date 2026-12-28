      // The initial home request and draft recovery can finish in either order.
      var waitingNews633='',seenNews633={},newsDialog633;
      function refreshNewsBadge635(){
        var user=currentUserId(),key='ilkong_news633_'+user;
        el('newRelease635').hidden=!user||!newsDialog633||!newsDialog633.showModal||
          seenNews633[key]===VERSION||storageGet(key)===VERSION;
      }
      function offerWhatsNew633(user){
        if(user)waitingNews633=user;
        if(!waitingNews633||!state.home||state.homeFromSnapshot)return;
        var owner=waitingNews633;
        waitingNews633='';
        if(owner!==currentUserId()||state.activeTab!=='home'||location.hash||state.pendingConversation||
           state.resumeWriting||state.pendingRestored||state.saving||hasComposerContent()||
           unsafeToApplyHomeResponse()||document.activeElement&&document.activeElement.tagName==='SELECT')return;
        showWhatsNew633(true);
      }
      function bindWhatsNew633(){
        // Keep a single node so bindWebNavigation can observe open and close.
        newsDialog633=document.createElement('dialog');
        if(!newsDialog633.showModal)return;
        document.body.appendChild(newsDialog633);
        var button=el('versionText');
        button.title='이번 업데이트 보기';
        button.onclick=function(){showWhatsNew633(false);};
      }
      function resetWhatsNew633(){
        waitingNews633='';
        el('newRelease635').hidden=true;
        var popup=state.whatsNew633;
        state.whatsNew633=null;
        if(popup){
          popup.onclose=null;
          if(popup.open)popup.close();
          popup.id='';
          popup.textContent='';
        }
      }
      function showWhatsNew633(auto){
        var user=currentUserId(),key='ilkong_news633_'+user;
        if(!user||state.logoutBusy||state.expiring||document.hidden||state.whatsNew633||
           overlayOpen()||document.querySelector('dialog[open]')||el('appPage').classList.contains('hidden'))return;
        if(auto&&(seenNews633[key]===VERSION||storageGet(key)===VERSION))return;
        var d=newsDialog633;
        if(!d||!d.showModal)return;
        d.id='whatsNew633';
        d.setAttribute('aria-labelledby','changesTitle633');
        d.setAttribute('aria-describedby','changesList633');
        d.innerHTML='<section tabindex="0" aria-labelledby="changesTitle633"><div aria-hidden="true"><i class="bean sticker0 sprout"></i><i class="bean sticker1 flower"></i></div>'+
          '<strong></strong><h2 id="changesTitle633">이번에 달라진 점</h2><ul id="changesList633"></ul>'+
          '<p>위쪽 제목이나 버전 번호를 누르면 다시 볼 수 있어.</p></section><button class="save" type="button" autofocus>확인했어</button>';
        text(d.querySelector('strong'),'일콩 v'+VERSION+' · '+releaseDateLabel(RELEASE_INFO.date));
        var list=d.querySelector('ul');
        RELEASE_INFO.notes.forEach(function(note){
          var li=document.createElement('li');text(li,note);list.appendChild(li);
        });
        d.onclick=function(e){if(e.target===d||e.target===d.querySelector('button'))d.close();};
        d.onclose=function(){
          if(state.whatsNew633!==d||d.open)return;
          resetWhatsNew633();
          if(user!==currentUserId()||state.logoutBusy||state.expiring)return;
          seenNews633[key]=VERSION;
          storageSet(key,VERSION);
          refreshNewsBadge635();
        };
        state.whatsNew633=d;
        try{d.showModal();d.scrollTop=0;}catch(error){resetWhatsNew633();refreshNewsBadge635();}
      }
