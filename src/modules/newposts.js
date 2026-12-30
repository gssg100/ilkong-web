      // 상대가 쓴 새 글. 본 표시는 나에게만 쓰고 상대에게는 알리지 않는다.
      function newPosts(){
        var seen=new Set();
        return (state.featuredNews||[]).concat(state.news||[]).filter(function(n){
          if(!n.isNew||seen.has(n.postId))return false;
          seen.add(n.postId);return true;
        });
      }
      function applySeenPosts(list){
        var seen=state.seenPosts||{},queued=false;
        (list||[]).forEach(function(n){
          if(!n.isNew||!seen[n.postId])return;
          if(seen[n.postId]==='opened'){seen[n.postId]='wait';queued=true;}
          n.isNew=false;
        });
        if(queued)flushSeenPosts();
        return list;
      }
      // 화면 위쪽 카드가 생기거나 사라져도 읽던 글은 제자리에 둔다. 브라우저가 이미 맞췄으면 건드리지 않는다.
      function holdFeed(change){
        var from=window.scrollY||0,anchor=from>0&&Array.from(el('feed').querySelectorAll('.post,.memory-tile')).find(function(card){return card.getBoundingClientRect().bottom>90;});
        if(!anchor){change();return;}
        var before=anchor.getBoundingClientRect().top+from;
        change();
        requestAnimationFrame(function(){requestAnimationFrame(function(){
          if(!anchor.isConnected)return;
          var now=window.scrollY||0,shift=anchor.getBoundingClientRect().top+now-before,moved=now-from;
          if(Math.abs(shift)>2&&Math.abs(moved-shift)>=Math.abs(moved))window.scrollBy(0,shift);
        });});
      }
      // 첫 화면에 아직 없는 글은 맨 위 카드 한 건만 조회한다. 미리보기는 읽음 처리하지 않는다.
      function loadNewPostPhoto(postId,box,thumb){
        if(!state.session||state.logoutBusy||navigator.onLine===false){delete box.dataset.key;return;}
        var owner=state.session.token,job=state.newPostPhotoJob={owner:owner,id:postId,at:Date.now(),revision:state.revision,generation:state.homeApplyGeneration,news:state.newsJob};
        function current(){return state.newPostPhotoJob===job&&state.session&&state.session.token===owner&&!state.logoutBusy;}
        job.request=callApi('apiConversationV630',[owner,postId],18000).then(unwrap);
        job.request.then(function(data){
          if(!current())return;
          var post=data&&data.post,photo=post&&post.id===postId&&(post.images||[])[0];
          if(!photo||!photo.id){job.request=null;delete box.dataset.key;return;}
          thumb.className='photo';observeImage(photo.id,thumb,'thumbnail');
        }).catch(function(){job.request=null;if(current())delete box.dataset.key;});
        // 미리보기를 누르지 않아도 대화 전체를 화면 상태에 계속 보관하지 않는다.
        if(window.setTimeout)window.setTimeout(function(){job.request=null;},2000);
      }
      function paintNewPosts(){
        var list=newPosts(),n=list[0],box=el('partnerNew'),card=el('openNewPost'),more=el('allNewPosts');
        var post=n&&n.photos?findPost(n.postId):null,photo=post&&(post.images||[])[0];
        var total=state.newsSummary?Math.max(list.length,state.newsSummary.fresh):list.length;
        var key=n?JSON.stringify([n.postId,n.title,n.preview,n.createdAt,n.photos,photo&&photo.id,total]):'';
        if(box.dataset.key===key)return;
        holdFeed(function(){
          state.newPostPhotoJob=null;
          box.dataset.key=key;box.classList.toggle('hidden',!n);
          card.replaceChildren();card.onclick=null;more.classList.toggle('hidden',total<2);
          if(!n)return;
          if(n.photos){
            var thumb=document.createElement('span');thumb.className=photo?'photo':'hidden';thumb.setAttribute('aria-hidden','true');card.append(thumb);
            if(photo)observeImage(photo.id,thumb,'thumbnail');
            else loadNewPostPhoto(n.postId,box,thumb);
          }
          var words=document.createElement('span'),kind=document.createElement('small'),line=document.createElement('strong');
          var what=n.type==='answer'?'의 새 답변':n.title==='오늘 한 줄'?'의 새 한 줄':'의 새 글';
          text(kind,(n.authorName||'상대')+what+(n.photos?' · 사진 '+n.photos+'장':'')+(n.createdAt?' · '+shortDateTime(n.createdAt):''));
          text(line,newsPreview(n)||'기록 보기');words.append(kind,line);
          var arrow=document.createElement('span');arrow.setAttribute('aria-hidden','true');text(arrow,'›');
          card.append(words,arrow);
          card.onclick=function(){openDiscussion(n.postId,'',{homePreview:true});};
          text(more,'새 글 '+total+'개 모두 보기 ›');
        });
      }
      function markPostsSeen(ids){
        if(!state.session||!ids.length)return;
        // 알림으로 먼저 연 글도 소식에서 새 글로 확인될 때만 서버에 표시한다.
        var seen=state.seenPosts=state.seenPosts||{};
        if(state.newsSummary){
          var count=newPosts().filter(function(n){return ids.indexOf(n.postId)>=0;}).length;
          state.newsSummary.fresh=Math.max(0,state.newsSummary.fresh-count);
        }
        ids.forEach(function(id){if(!seen[id])seen[id]='opened';});
        applySeenPosts(state.featuredNews);
        applySeenPosts(state.news);paintNewsSummary();
      }
      function flushSeenPosts(){
        var seen=state.seenPosts||{},owner=state.session&&state.session.token;
        var ids=Object.keys(seen).filter(function(id){return seen[id]==='wait';}).slice(0,50);
        if(!owner||!ids.length||state.seenJob||state.logoutBusy||navigator.onLine===false||Date.now()<(state.seenRetryAt||0))return;
        var job=state.seenJob={};
        callApi('apiSeePostsV680',[owner,ids],12000).then(unwrap).then(function(){
          ids.forEach(function(id){seen[id]='sent';});
          if(state.seenJob===job&&state.newsSummary&&state.newsSummary.fresh&&!newPosts().length)refreshNews(true);
        }).catch(function(){if(state.seenJob===job)state.seenRetryAt=Date.now()+15000;})
        .then(function(){if(state.seenJob===job)state.seenJob=null;});
      }
      // 기록 목록에서 새 글을 1.5초쯤 읽으면 본 것으로 표시한다. 스쳐 지나간 글은 그대로 둔다.
      function watchNewPosts(){
        flushSeenPosts();
        var list=newPosts();
        if(!list.length||document.hidden||state.homeFromSnapshot||overlayOpen()||document.querySelector('dialog[open]'))return;
        var now=Date.now(),looks=state.postLooks=state.postLooks||{},done=[],limit=innerHeight-80;
        list.forEach(function(n){
          var card=el('feed').querySelector('.post[data-post-id="'+cssEscape(n.postId)+'"]'),look=looks[n.postId];
          var r=card&&card.getBoundingClientRect(),top=r&&Math.max(r.top,60),bottom=r&&Math.min(r.bottom,limit);
          var shown=!!r&&r.width>0&&bottom-top>=Math.min(r.height*.6,limit*.45)&&card.contains(document.elementFromPoint(Math.round(r.left+r.width/2),Math.round((top+bottom)/2)));
          if(!shown){delete looks[n.postId];return;}
          if(!look||now-look.last>1300)look=looks[n.postId]={since:now};
          look.last=now;
          if(now-look.since>=1500)done.push(n.postId);
        });
        if(done.length)markPostsSeen(done);
      }
      function resetNewPosts(){
        state.seenPosts={};state.seenJob=null;state.seenRetryAt=0;state.postLooks={};
        state.newPostPhotoJob=null;
        var box=el('partnerNew'),card=el('openNewPost');delete box.dataset.key;hide(box);card.onclick=null;card.replaceChildren();text(el('allNewPosts'),'');
      }

      // 홈에서 사진을 고르면 쓰기 창이 사진과 함께 바로 열린다. 고르지 않고 닫으면 아무 일도 없다.
      function pickHomePhotos(){
        if(!state.session||state.saving||state.offlineFlushBusy)return;
        if(state.offlineQueued||state.composerMode==='edit'||composerDraftLocked()){openHomeComposer();return;}
        el('photoInput').click();
      }
      function takePickedPhotos(files){
        if(!state.session||!files.length)return;
        if(el('composer').classList.contains('hidden'))openComposer();
        addFiles(files);
      }
