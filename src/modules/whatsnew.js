      function bindWhatsNew633(){
        // Keep the node stable for Back navigation. Only the settings button opens it.
        var d=document.createElement('dialog');
        if(!d.showModal)return;
        document.body.appendChild(d);
        var button=el('versionText');
        button.title='이번 업데이트 보기';
        button.onclick=function(){
          if(!currentUserId()||state.logoutBusy||state.expiring||document.hidden||state.whatsNew633||
             (overlayOpen()&&el('settings').classList.contains('hidden'))||document.querySelector('dialog[open]')||el('appPage').classList.contains('hidden'))return;
          d.id='whatsNew633';
          d.setAttribute('aria-labelledby','changesTitle633');
          d.setAttribute('aria-describedby','changesList633');
          d.innerHTML='<section tabindex="0" aria-labelledby="changesTitle633"><div aria-hidden="true"><i class="bean sticker0 sprout"></i><i class="bean sticker1 flower"></i></div>'+
            '<strong></strong><h2 id="changesTitle633">이번에 달라진 점</h2><ul id="changesList633"></ul>'+
            '<p>설정의 앱 업데이트에서 다시 볼 수 있어.</p></section><button class="save" type="button" autofocus>확인했어</button>';
          text(d.querySelector('strong'),'일콩 v'+VERSION+' · '+releaseDateLabel(RELEASE_INFO.date));
          var list=d.querySelector('ul');
          RELEASE_INFO.notes.forEach(function(note){
            var li=document.createElement('li');text(li,note);list.appendChild(li);
          });
          d.onclick=function(e){if(e.target===d||e.target===d.querySelector('button'))d.close();};
          d.onclose=function(){
            if(state.whatsNew633===d&&!d.open)resetWhatsNew633();
          };
          state.whatsNew633=d;
          try{d.showModal();d.scrollTop=0;}catch(error){resetWhatsNew633();}
        };
      }
      function resetWhatsNew633(){
        var popup=state.whatsNew633;
        state.whatsNew633=null;
        if(popup){
          popup.onclose=null;
          if(popup.open)popup.close();
          popup.id='';
          popup.textContent='';
        }
      }
