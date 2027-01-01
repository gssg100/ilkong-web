      // Only track temporary layers. At the feed the browser retains its usual Back action.
      function bindWebNavigation(){
        if(!IS_EXTERNAL_WEB||!window.history||!history.pushState)return;
        var marker='ilkongLayers',level=0,moving=false,guard=0,auto=history.scrollRestoration==='auto';
        // Closing a layer must not restore the previous feed over the new tab.
        function unlockScroll(){
          if(auto&&!level)history.scrollRestoration='auto';
        }
        function depth(){
          if(!state.session)return 0;
          var panel=document.querySelector('.overlay:not(.hidden),.viewer:not(.hidden)');
          var count=panel?1:0;
          if(state.discussion&&state.discussion.back)count+=state.sheetReturn[state.discussion.back]?2:1;
          if(state.viewerRecordOpen&&(panel===el('photoViewer')||state.discussion&&state.discussion.back==='photoViewer'))count++;
          if(panel&&state.sheetReturn[panel.id])count++;
          if(panel===el('settings')&&state.settingsGroup)count++;
          if(document.querySelector('dialog[open]'))count++;
          return count;
        }
        function sync(){
          if(moving)return;
          var next=depth();
          try{
            if(next<level){
              moving=true;
              clearTimeout(guard);
              guard=setTimeout(function(){moving=false;level=Number(history.state&&history.state[marker])||0;unlockScroll();},1200);
              history.go(next-level);return;
            }
            if(auto&&!level&&next)history.scrollRestoration='manual';
            while(level<next){
              history.pushState({ilkongLayers:level+1},'',location.href);
              level++;
            }
          }catch(ignore){moving=false;unlockScroll();}
        }
        if(history.state&&history.state[marker])history.replaceState(null,'',location.href);
        window.addEventListener('popstate',function(event){
          var old=level;
          level=Number(event.state&&event.state[marker])||0;
          clearTimeout(guard);
          if(!moving&&level<old&&depth()){
            var dialog=document.querySelector('dialog[open]');
            if(dialog){if(!state.composerClosing)dialog.close();}
            else if(!state.saving)closeTopDialogFromKeyboard();
          }
          moving=false;
          if(level>old&&depth()===0){history.replaceState(null,'',location.href);level=0;}
          sync();
          if(auto&&!level)requestAnimationFrame(unlockScroll);
        });
        var observer=new MutationObserver(sync);
        document.querySelectorAll('.overlay,.viewer,dialog,#settingsTitle,[data-setting]').forEach(function(node){
          observer.observe(node,{attributes:true,attributeFilter:['class','open','aria-pressed'],childList:node.id==='settingsTitle'});
        });
      }
      function discussionNotice(message){
        var note=el('discussionNotice');
        text(note,message||'');note.classList.toggle('hidden',!message);
      }
      function refreshDiscussion(manual,commentId){
        var current=state.discussion;
        if(!current||!state.session||state.logoutBusy||current.loading||state.engagementBusy[current.id])return;
        if(!current.post){
          if(current.retry)current.retry();
          return;
        }
        var card=el('discussionBody').querySelector('.post'),owner=state.session.token,previous=current.post;
        if(!card)return;
        if(navigator.onLine===false){discussionNotice('오프라인 · 연결되면 대화를 다시 확인할게.');return;}
        current.loading=true;
        var revision=state.homeApplyGeneration;
        if(manual)discussionNotice('새 답글을 확인하는 중…');
        callApi('apiConversationV630',[owner,current.id],18000).then(unwrap).then(function(data){
          if(!state.session||state.session.token!==owner||current!==state.discussion)return;
          if(!data||!data.post||data.post.id!==current.id)throw Error();
          if(revision!==state.homeApplyGeneration||state.engagementBusy[current.id]){
            discussionNotice('새로고침을 눌러 최신 대화를 확인해 줘.');return;
          }
          var post=data.post,headerChanged=threadHeaderKey(previous)!==threadHeaderKey(post);
          var changed=headerChanged||JSON.stringify(previous.comments)!==JSON.stringify(post.comments)||JSON.stringify(previous.reactions)!==JSON.stringify(post.reactions);
          if(changed&&(state.commentComposing||card.querySelector('.comment-edit-input')||document.querySelector('dialog[open]'))){
            discussionNotice('대화가 바뀌었어. 입력을 마치고 새로고침해 줘.');return;
          }
          var field=card.querySelector('.comment-form textarea'),sheet=el('discussion').querySelector('.sheet');
          field=field&&(field.editor||field);
          var anchor=document.activeElement===field?field:Array.from(card.querySelectorAll('.comment-item[data-comment-id]')).find(function(n){
            var rect=n.getBoundingClientRect();return rect.top>=sheet.getBoundingClientRect().top+62&&rect.top<innerHeight;
          });
          var top=anchor&&anchor.getBoundingClientRect().top;
          current.post=post;
          if(changed){
            if(headerChanged)updateThreadHeader(card,post);
            updateEngagement(post.id,post);
            reconcileThread(post);paintNewsSummary();
            if(anchor&&anchor!==field)anchor=card.querySelector('.comment-item[data-comment-id="'+cssEscape(anchor.dataset.commentId)+'"]');
            if(anchor)sheet.scrollTop+=anchor.getBoundingClientRect().top-top;
          }
          discussionNotice(manual?'최신 대화를 확인했어.':'');
          if(current.source)checkTaskOrigin(current.source,post,current.target);
          if(commentId){current.target=commentId;showLinkedComment(post,commentId);}
          if(manual){paintNewsSummary();refreshNews(true);}
        }).catch(function(error){
          if(state.discussion!==current)return;
          discussionNotice(error&&error.code==='NOT_FOUND'?'더 이상 볼 수 없는 기록이야.':'연결을 확인해 줘. 이전 대화를 표시하고 있어.');
        }).finally(function(){current.loading=false;});
      }
      function onWebReturn(visibleAgain){
        if(document.hidden||navigator.onLine===false||!state.session||state.logoutBusy)return;
        if(state.discussion){refreshDiscussion(false);return;}
        if(!el('newsSheet').classList.contains('hidden')){
          var current=newsPage(),job=state.newsJob;
          if(job&&job.failed&&job.more)refreshNews(true,true);
          else if(!current||current.depth<2)refreshNews(true);
          else if(job&&job.failed)renderNews();
          return;
        }
        if(state.homeFromSnapshot||!state.home){
          if(!unsafeToApplyHomeResponse())refreshHome({source:'reconnect',silent:true,force:true});
          else refreshNews(true);
        }else if(!visibleAgain||Date.now()-state.lastRefreshAt<AUTO_REFRESH_MS||shouldPauseAutoRefresh())refreshNews(false);
      }
      // 오래 비운 홈은 변경 확인과 함께 소식을 갱신한다. 확인이 느리더라도 소식은 따로 불러온다.
      function scheduleReturnCheck(){
        var owner=state.session.token,prior=state.newsJob;
        function current(){return !document.hidden&&state.session&&state.session.token===owner&&!state.logoutBusy;}
        function newsIfNeeded(){
          if(current()&&navigator.onLine!==false&&prior===state.newsJob&&!state.discussion&&el('newsSheet').classList.contains('hidden'))refreshNews(false);
        }
        setTimeout(function(){
          if(!current())return;
          var timer=setTimeout(newsIfNeeded,1200);
          Promise.resolve(checkForUpdates()).finally(function(){clearTimeout(timer);newsIfNeeded();});
        },250);
      }
      function bindWebContinuity(){
        bindWebNavigation();
        el('refreshDiscussion').onclick=function(){refreshDiscussion(true);};
        document.addEventListener('visibilitychange',function(){
          if(!document.hidden)onWebReturn(true);
        });
        window.addEventListener('pageshow',function(e){if(e.persisted)onWebReturn();});
        function refreshReplyStatus(){
          if(state.session)threadRoot().querySelectorAll('.comment-form textarea').forEach(replyStatus);
        }
        window.addEventListener('online',function(){refreshReplyStatus();onWebReturn();});
        window.addEventListener('offline',refreshReplyStatus);
        window.addEventListener('offline',function(){
          if(state.discussion)discussionNotice('오프라인 · 연결되면 대화를 다시 확인할게.');
          if(!el('newsSheet').classList.contains('hidden')){
            var page=newsPage();
            state.newsJob={filter:state.newsFilter,failed:true,more:!!(page&&page.cursor&&state.newsJob&&state.newsJob.more&&(state.newsJob.failed||state.newsJob.loading))};
            state.newsPaging=false;renderNews();
          }
        });
        window.setInterval(function(){
          if(document.hidden||!state.session||state.logoutBusy||navigator.onLine===false)return;
          if(state.discussion)refreshDiscussion(false);
          else if(!el('newsSheet').classList.contains('hidden'))refreshNews(false);
        },AUTO_REFRESH_MS);
      }
