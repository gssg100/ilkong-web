      // Device drafts are keyed by the signed-in person, post and exact reply target.
      function threadDrafts(){
        var user=currentUserId();
        if(!state.threadStore||state.threadStore.user!==user){
          var rows=[];
          try{rows=JSON.parse(storageGet('ilkong_discussion_'+user)||'[]');}catch(e){}
          state.threadStore={user:user,rows:Array.isArray(rows)?rows.filter(function(d){return d&&d.postId&&typeof d.value==='string';}):[]};
        }
        return state.threadStore.rows;
      }
      function draftFor(postId,parent,edit){
        return threadDrafts().find(function(d){return d.postId===postId&&d.parent===(parent||'')&&!!d.edit===!!edit;});
      }
      function writeThreadDraft(postId,parent,value,edit,options,nextParent){
        if(!state.session||state.logoutBusy)return;
        var rows=threadDrafts(),old=draftFor(postId,parent,edit);
        if(old)rows.splice(rows.indexOf(old),1);
        if(value||edit&&options)rows.unshift(Object.assign({postId:postId,parent:parent||'',edit:!!edit,value:value},options||{}));
        // 답글을 해제해도 보관함에는 둔다. 탭을 옮기거나 다시 열 때는 직접 고른 대상만 복원한다.
        if(nextParent!==undefined){
          rows.forEach(function(d){
            if(d.postId===postId&&d.parent&&!d.edit)d.parked=d.parent!==nextParent;
          });
          var chosen=draftFor(postId,nextParent);
          if(chosen)rows.unshift(rows.splice(rows.indexOf(chosen),1)[0]);
        }
        persistThreadDrafts(rows);
      }
      function persistThreadDrafts(rows){
        var key='ilkong_discussion_'+currentUserId();
        state.threadStore.failed=!(rows.length?storageSet(key,JSON.stringify(rows)):removeDeviceDraft(key));
        if(state.threadStore.failed)toast('이 기기에 보관하지 못했어. 창을 닫기 전에 내용을 복사해 줘.');
        return !state.threadStore.failed;
      }
      function restoreThread(post){
        var id=post.id;
        if(state.replyTargets[id]||Object.prototype.hasOwnProperty.call(state.commentDrafts,id))return;
        var d=threadDrafts().find(function(row){return row.postId===id&&!row.edit&&!row.parked;});
        if(!d)return;
        if(d.parent)state.replyTargets[id]={id:d.parent,name:d.name,quote:d.quote};
        state.commentDrafts[id]=d.value;
      }
      // 결과를 모르는 채 남은 댓글. 보낸 내용과 요청 번호를 함께 기억해야 고쳐 보내도 한 건이 된다.
      function unsureComment(row){
        return {operation:row.operation,sent:row.sent===undefined?row.value:row.sent,earlier:row.earlier||[]};
      }
      function threadRoot(){return state.discussion?el('discussionBody'):el('feed');}
      function replyStatus(input){
        if(input.stickerBox)stickerDraft(input);
        var id=input.dataset.postId,info=state.replyTargets[id],row=draftFor(id,info&&info.id);
        var box=input.closest('.comments-panel').querySelector('.reply-status');
        if(!box)return;
        text(box,row?(state.threadStore.failed?'기기 저장 실패 · 화면을 닫기 전에 복사해 줘.':row.operation?(unsureComment(row).sent===row.value?'전송 확인 전 · 다시 누르면 한 건으로 저장돼.':'앞서 보낸 댓글을 고치는 중 · 등록하면 한 건으로 저장돼.'):navigator.onLine===false?'오프라인 · 등록을 누르면 연결될 때 자동으로 보내.':'이 기기에만 보관 중'):'');
        // WebKit can cancel a tap if blur replaces the text node under the pointer.
        var send=input.closest('.comment-form').querySelector('.comment-send'),label=row&&row.operation&&unsureComment(row).sent===row.value?'재시도':'등록';
        if(send.textContent!==label)send.textContent=label;
      }
      function selectReply(postId,comment,input){
        if(!input||state.engagementBusy[postId])return;
        input.pendingComment=null;
        if(isImeComposing(input)){toast('한글 입력을 마친 뒤 다시 눌러 줘.');return;}
        rememberCommentDraft(input,comment?comment.id:'');
        if(comment)state.replyTargets[postId]={id:comment.id,name:comment.authorName||'상대',quote:previewText(stickerText(comment.content),55)};
        else delete state.replyTargets[postId];
        var d=draftFor(postId,comment&&comment.id),value=d?d.value:'';
        state.commentDrafts[postId]=value;
        input.value=value;
        renderReplyTarget(postId,input.closest('.comments-panel').querySelector('.reply-target'),input);
        if(input.id==='photoMessage')syncPhotoDraft(postId,value);
        (input.editor||input).focus();
        if(input.id!=='photoMessage')keepReplyVisible();
      }
      function showThreadDrafts(root){
        var owner=currentUserId();
        threadDrafts().slice().forEach(function(row){
          var line=document.createElement('div');line.className='local-discussion';
          var label=row.edit?'수정 중인 댓글':row.parent?(row.name||'상대')+'에게 쓸 답글':'댓글';
          if(row.operation)label='전송 확인 전 · '+label;
          var open=reactionButton('secondary family-option',label+' · '+previewText(stickerText(row.value),32)+'  ›',function(){
            if(owner!==currentUserId())return;
            closeSettingsInner();openDiscussion(row.postId,row.parent,{draft:row});
          });
          var discard=reactionButton('comment-action','버리기',function(){
            if(owner!==currentUserId()||!confirm(label+' 초안을 버릴까? 이 기기에 보관한 내용만 지워져.'))return;
            writeThreadDraft(row.postId,row.parent,'',row.edit);
            if(row.edit){
              var edit=el('feed').querySelector('[data-comment-id="'+cssEscape(row.parent)+'"] .comment-edit-input');
              if(edit)edit.closest('.comment-bubble').querySelector('.cancel-comment-edit').click();
            }
            if(!row.edit&&((state.replyTargets[row.postId]||{}).id||'')===row.parent){
              delete state.commentOperations[row.postId+'\n'+row.parent];delete state.replyTargets[row.postId];delete state.commentDrafts[row.postId];
              var field=el('feed').querySelector('.post[data-post-id="'+cssEscape(row.postId)+'"] .comment-form textarea');
              if(field){field.value='';renderReplyTarget(row.postId,field.closest('.comments-panel').querySelector('.reply-target'),field);}
            }
            renderDraftInbox();
          });
          line.append(open,discard);root.append(line);
        });
      }
      function keepReplyVisible(){
        var field=document.activeElement;
        if(!field||!field.classList.contains('comment-input')&&!field.stickerSource)return;
        clearTimeout(state.replyViewportTimer);
        state.replyViewportTimer=setTimeout(function(){
          if(document.activeElement!==field||!field.isConnected)return;
          var r=field.getBoundingClientRect(),vh=window.visualViewport;
          var bottom=vh?vh.height+vh.offsetTop:innerHeight;
          if(r.bottom>bottom-68||r.top<(vh?vh.offsetTop:0)+70)field.scrollIntoView({block:'center',behavior:'instant'});
        },130);
      }
      function paintNewsSummary(){
        var list=(state.featuredNews||[]).concat(state.news||[]);
        text(el('newsLabel'),'소식');
        paintPrivateMarks();paintNewPosts();
        var line=list.find(function(n){return n.type==='post'&&n.title==='오늘 한 줄';}),target=el('partnerLine');
        // 새 글 카드에 이미 보이는 한 줄은 두 번 보여 주지 않는다.
        if(newPosts().length)line=null;
        if(target){
          target.classList.toggle('hidden',!line);text(target,line?(line.authorName||'상대')+'의 한 줄'+(line.createdAt?' · '+shortDateTime(line.createdAt):'')+'\n'+previewText(line.preview,55)+' ›':'');
          target.onclick=line?function(){openDiscussion(line.postId,'',{write:true});}:null;
        }
        var hand=list.find(function(n){return n.type==='handover'&&!n.mine&&!n.confirmed;});
        var button=el('homeHandover'),enabled=storageGet('ilkong_hide_handover_'+currentUserId())!=='1';
        button.classList.toggle('hidden',!hand||!enabled);
        text(button,hand&&enabled?'인수인계 · '+previewText(hand.preview.replace(/^\d\d:\d\d\s*/, ''),40)+'  ›':'');
      }
      // Keep each successful page separate. The first page of all news is not a comment list.
      function refreshNews(force,more,reset,autoMarks){
        if(!state.session||state.logoutBusy)return;
        var owner=state.session.token,stamp=Date.now();
        var viewing=state.discussion&&state.discussion.back==='newsSheet'||!el('newsSheet').classList.contains('hidden');
        var filter=viewing?state.newsFilter||'all':'all';
        if(!state.newsPages||state.newsOwner!==owner){
          state.newsPages=new Map();state.newsOwner=owner;state.newsSummary=null;state.lastMark631='';state.newsJob=null;state.newsAt=0;
        }
        var previous=state.newsPages.get(filter),active=state.newsJob;
        if(more&&(!previous||!previous.cursor||active&&active.filter===filter&&active.loading))return;
        // Background checks, replies and pin changes must not replace a longer list with page one.
        if(viewing&&previous&&previous.depth>1&&!more&&!reset)return;
        if(!force&&active&&active.filter===filter&&state.newsAt&&stamp-state.newsAt<25000)return;
        var job=state.newsJob={filter:filter,more:!!more,loading:true,autoMarks:autoMarks},pinsVersion=state.pinsVersion;
        state.newsAt=stamp;state.newsPaging=!!more;
        function current(){
          return state.session&&state.session.token===owner&&!state.logoutBusy&&state.newsJob===job;
        }
        function failed(){
          if(!current())return;
          state.newsPaging=false;job.loading=false;job.failed=true;
          if(!el('newsSheet').classList.contains('hidden'))renderNews();
          if(!viewing)text(el('newsLabel'),'다시 확인');
        }
        if(navigator.onLine===false){failed();return;}
        if(!el('newsSheet').classList.contains('hidden'))renderNews();
        return callApi('apiFamilyActivityV630',[owner,'v660',{filter:filter,cursor:more?previous.cursor:null}],18000).then(unwrap).then(function(data){
          if(!current())return;
          var marked=filter==='later'||filter==='keep';
          if(!data||!Array.isArray(data.events)||marked&&!Array.isArray(data.pins))throw Error();
          if(marked&&(state.pinning||pinsVersion!==state.pinsVersion))return failed();
          function mergePage(first,next){
            var keys=new Set(first.map(function(n){return n.id;}));
            return first.concat(next.filter(function(n){
              if(keys.has(n.id))return false;
              keys.add(n.id);return true;
            }));
          }
          if(more){
            data.events=mergePage(previous.news,data.events);
            data.pins=marked?mergePage(previous.pins,data.pins):state.pins;
          }else state.featuredNews=data.featured||[];
          if(data.summary){
            state.newsSummary=data.summary;
            if(!more){state.visibleMarks=new Map();state.markRequest=null;}
            var hiddenFresh=new Set();
            state.featuredNews.concat(data.events).forEach(function(n){if(n.isNew&&state.seenPosts&&state.seenPosts[n.postId])hiddenFresh.add(n.postId);});
            state.newsSummary.fresh=Math.max(0,state.newsSummary.fresh-hiddenFresh.size);
            applySeenPosts(state.featuredNews);
          }else state.newsSummary=null;
          applySeenPosts(data.events);
          if(!state.pinning&&pinsVersion===state.pinsVersion&&Array.isArray(data.pins))state.pins=data.pins;
          state.news=data.events;
          state.newsDepth=more?previous.depth+1:1;
          state.newsPageFilter=filter;
          state.newsCursor=data.nextCursor||null;
          state.newsPages.set(filter,{news:data.events,pins:marked?data.pins:[],depth:state.newsDepth,cursor:state.newsCursor});
          state.newsPaging=false;job.loading=false;
          paintNewsSummary();
          if(!el('newsSheet').classList.contains('hidden')){
            if(marked&&state.newsFilter===filter){
              var preferred=markFilter631();
              if(autoMarks&&preferred!==filter){chooseNews(preferred);return;}
              if(data.pins.some(function(x){return x.kind===filter;}))state.lastMark631=filter;
            }
            renderNews();
          }
        }).catch(failed);
      }
      function newsPage(){
        if(state.session&&state.newsOwner===state.session.token&&state.newsPages)return state.newsPages.get(state.newsFilter);
      }
      function markFilter631(){
        if(!state.session||state.newsOwner!==state.session.token)return 'later';
        var s=state.newsSummary;
        if(s&&s.keep>0&&s.later===0)return 'keep';
        if(s&&s.later>0&&s.keep===0)return 'later';
        return state.lastMark631||'later';
      }
      function chooseNews(filter,reopen){
        var auto=filter==='marked';
        if(auto)filter=markFilter631();
        var sheet=el('newsSheet').querySelector('.sheet'),last=newsPage();
        if(last&&!reopen)last.top=sheet.scrollTop;
        state.newsFilter=filter==='unread'?'comment':filter||'all';
        var kind=state.newsFilter,marked=kind==='later'||kind==='keep',comments=kind==='comment';
        el('newsFilter').value=kind;
        el('newsFilter').classList.toggle('hidden',marked||comments);
        el('newsMarks').classList.toggle('hidden',!marked);
        el('newsCommentTitle').classList.toggle('hidden',!comments);
        el('newsAll').setAttribute('aria-pressed',String(!marked&&!comments));
        el('newsComments').setAttribute('aria-pressed',String(comments));
        el('newsMarked').setAttribute('aria-pressed',String(marked));
        el('newsLater').setAttribute('aria-pressed',String(kind==='later'));
        el('newsKeep').setAttribute('aria-pressed',String(kind==='keep'));
        var page=newsPage();
        loadSharedChanges();
        if(page)applySeenPosts(page.news);
        if(!reopen&&page&&page.depth>1){
          state.newsJob={filter:kind,failed:navigator.onLine===false};state.newsPaging=false;
          renderNews();
          if(marked&&page.pins.length)state.lastMark631=kind;
        }else refreshNews(true,false,true,auto);
        sheet.scrollTop=reopen?0:page&&page.top||0;
      }
      function openNews(filter){
        openOverlaySheet('newsSheet');
        chooseNews(filter,true);
      }
      function newsStatus(page,job,hasItems){
        var kind=state.newsFilter,name=kind==='comment'?'댓글':kind==='later'||kind==='keep'?'표시한 댓글':'소식';
        if(job.failed){
          var offline=navigator.onLine===false?'오프라인 · ':'';
          if(job.more)return offline+'이전 '+name+'을 불러오지 못했어.';
          return offline+name+'을 불러오지 못했어.'+(page&&hasItems?' 이전에 불러온 '+name+'이야.':'');
        }
        if(job.loading)return (job.more?'이전 ':'')+name+'을 불러오는 중이야.';
        return hasItems?'최신순':'';
      }
      function renderNews(){
        var root=el('newsList'),sheet=root.closest('.sheet'),top=sheet.scrollTop;
        var page=newsPage(),items=page?newsGroups(page):[];
        var job=state.newsJob&&state.newsJob.filter===state.newsFilter?state.newsJob:{};
        var s=state.newsSummary,counts=s&&state.session&&state.newsOwner===state.session.token&&Number.isSafeInteger(s.keep)&&Number.isSafeInteger(s.later);
        text(el('newsLater'),'나중에 답하기'+(counts?' '+s.later:''));
        text(el('newsKeep'),'보관'+(counts?' '+s.keep:''));
        var focus=document.activeElement,focused=focus&&root.contains(focus);
        var focusId=focused&&focus.dataset.newsId;
        var anchor=top>0&&root.dataset.filter===state.newsFilter&&Array.from(root.querySelectorAll('[data-news-id]')).find(function(row){
          return row.getBoundingClientRect().bottom>sheet.getBoundingClientRect().top+65;
        });
        var before=anchor&&anchor.getBoundingClientRect().top;
        root.dataset.filter=state.newsFilter;
        text(el('newsState'),newsStatus(page,job,items.length>0));
        root.setAttribute('aria-busy',String(!!job.loading));
        var expanded=Array.from(root.querySelectorAll('details[open]'),function(d){return d.dataset.key;});
        root.replaceChildren();
        if(items.length&&(state.newsFilter==='later'||state.newsFilter==='keep')){
          var info=document.createElement('p');info.className='upload-note';
          info.textContent='나만 볼 수 있어. '+(state.newsFilter==='later'?'이 댓글에 직접 답하면 목록에서 빠져.':'원문이 삭제되면 보관함에서도 사라져.');
          root.appendChild(info);
        }
        items.forEach(function(group){
          var n=group[0];
          var row=document.createElement('article');row.className='news-entry';
          var jump=reactionButton('news-jump','',function(){
            if(n.type==='month'){openMonth(n.month,'newsSheet');return;}
            openDiscussion(n.postId,n.commentId,{back:'newsSheet'});
          });
          jump.dataset.newsId=n.id||'';
          var meta=document.createElement('small'),title=document.createElement('strong'),snippet=document.createElement('span');
          meta.textContent=(n.isNew?'● 새 소식 · ':'')+(n.mine?'나':n.authorName||'상대')+(n.createdAt?' · '+shortDateTime(n.createdAt):'');
          title.textContent=newsReactionTitle(n)+'  ›';
          snippet.textContent=newsPreview(n)||'기록 보기';
          jump.append(meta,title);
          if(n.context){
            var context=document.createElement('small'),quote=n.context;
            if(n.commentId){
              if(n.title!=='답글'&&quote.includes('\u2063['))quote=stickerPreview(quote,48,true);
              else if(n.title==='답글'||n.kind)quote=stickerPreview(quote,48);
            }
            context.textContent='“'+quote+'”';jump.appendChild(context);
          }
          jump.appendChild(snippet);row.appendChild(jump);
          if(n.type==='handover'&&!n.mine&&!n.confirmed){
            var ack=reactionButton('secondary','확인했어',function(){
              var owner=state.session.token;ack.disabled=true;
              callApi('apiConfirmHandoverV630',[owner,n.postId,n.version],16000).then(unwrap).then(function(data){
                if(!state.session||state.session.token!==owner)return;
                if(!data||!data.confirmed)throw Error();
                n.confirmed=true;n.title='확인한 인수인계';paintNewsSummary();renderNews();refreshNews(true);
                toast('확인했다고 표시했어.');
              }).catch(function(){if(state.session&&state.session.token===owner){ack.disabled=false;toast('최신 인수인계를 다시 확인해 줘.');refreshNews(true);}});
            });
            row.appendChild(ack);
          }
          appendNewsActions(row,n,group,expanded);
          root.appendChild(row);
        });
        if(job.failed){
          var retry=reactionButton('secondary',job.more?'이전 소식 다시 시도':'다시 시도',function(){refreshNews(true,job.more,true,job.autoMarks);});
          retry.id='newsRetry';
          if(job.more)root.appendChild(retry);else root.prepend(retry);
        }else if(!items.length&&page&&!job.loading&&!page.cursor){
          var empty={fresh:'안 본 새 글이 없어.',comment:'아직 받은 댓글이나 답글이 없어.',later:'댓글의 ‘더보기 → 나중에 답하기’를 누르면 여기에서 이어서 답할 수 있어.',keep:'댓글에서 ‘더보기 → 이 댓글 보관’을 눌러 봐.'};
          var note=document.createElement('p');note.className='news-empty';note.setAttribute('role','status');
          var none=counts&&!s.keep&&!s.later&&(state.newsFilter==='later'||state.newsFilter==='keep');
          note.textContent=none?'댓글 더보기에서 고른 ‘나중에 답하기’와 ‘이 댓글 보관’은 나만 볼 수 있어.':empty[state.newsFilter]||'이곳에 표시할 소식이 없어.';
          root.appendChild(note);
          if(state.newsFilter==='later'||state.newsFilter==='keep'){
            root.appendChild(reactionButton('secondary','댓글 보기',function(){
              chooseNews('comment');el('newsComments').focus({preventScroll:true});
            }));
          }
        }
        if(page&&page.cursor&&!(job.failed&&job.more)){
          var more=reactionButton('secondary',job.loading&&job.more?'이전 소식 불러오는 중…':'이전 소식 더 보기',function(){refreshNews(true,true);});
          more.disabled=!!job.loading;more.id='newsMore';root.appendChild(more);
        }
        sheet.scrollTop=top;
        if(anchor){
          var after=Array.from(root.querySelectorAll('[data-news-id]')).find(function(row){return row.dataset.newsId===anchor.dataset.newsId;});
          if(after)sheet.scrollTop+=after.getBoundingClientRect().top-before;
        }
        if(focused){
          var next=focusId&&Array.from(root.querySelectorAll('[data-news-id]')).find(function(n){return n.dataset.newsId===focusId;});
          if(!next&&focus.id)next=el(focus.id);
          if(next&&!next.disabled)next.focus({preventScroll:true});
        }
      }
      function closeDiscussion(){
        var discussion=state.discussion,target=state.compositionTarget,body=el('discussionBody');
        if(!discussion)return;
        if(state.engagementBusy[discussion.id]){toast('전송 결과를 확인한 뒤 닫아 줘.');return;}
        if(target&&body.contains(target)){
          afterInput643(target,'pendingFinish',function(){if(state.discussion===discussion)closeDiscussion();});
          (target.editor||target).blur();
          return;
        }
        if(state.threadStore&&state.threadStore.failed&&threadDrafts().some(function(d){return d.postId===discussion.id;})&&
          !persistThreadDrafts(state.threadStore.rows)&&!confirm('댓글 초안을 기기에 저장하지 못했어. 필요한 내용을 복사했으면 닫을까?'))return;
        state.discussion=null;body.replaceChildren();
        hide(el('discussion'));
        if(discussion.back)show(el(discussion.back));
        if(discussion.yearTop!==undefined)el('yearSheet').querySelector('.sheet').scrollTop=discussion.yearTop;
        if(discussion.focus&&discussion.focus.isConnected)discussion.focus.focus({preventScroll:true});
        var post=findPost(discussion.id);
        if(post){
          var card=el('feed').querySelector('.post[data-post-id="'+cssEscape(post.id)+'"]');
          if(card){
            var field=card.querySelector('.comment-form textarea');
            if(field)field.value=state.commentDrafts[post.id]||'';
            updateEngagementDom(card,post);
          }
        }
        if(discussion.back==='photoViewer'&&discussion.post){state.viewerPost=discussion.post;state.viewerRecordOpen=false;toggleViewerRecord();}
        if(discussion.back==='newsSheet'){
          var buttons=el('newsList').querySelectorAll('.news-jump'),index=Array.prototype.indexOf.call(buttons,discussion.focus);
          renderNews();
          var button=el('newsList').querySelectorAll('.news-jump')[index];
          if(button)button.focus({preventScroll:true});
          if(!newsPage()||newsPage().depth===1)refreshNews(true);
        }
      }
      function showLinkedComment(post,id){
        if(!(post.comments||[]).some(function(c){return c.id===id&&!c.deleted;})){
          state.discussion.target='';
          el('discussion').querySelector('.sheet').scrollTop=0;
          discussionNotice('지워진 댓글이야. 원글을 열었어.');
          return;
        }
        revealConversation(post.id,id);
      }
      function openDiscussion(postId,commentId,options){
        if(!state.session||state.discussion)return;
        options=options||{};
        var owner=state.session.token,root=el('discussionBody'),dialog=el('discussion');
        var current=state.discussion={id:postId,back:options.back,focus:document.activeElement,target:commentId,source:options.source};
        if(options.back)hide(el(options.back));
        discussionNotice('');
        el('discussion').querySelector('.sheet').scrollTop=0;
        show(dialog);el('closeDiscussion').focus();text(root,'대화를 불러오는 중…');
        // 홈 카드에서 바로 연 같은 글에만 미리보기 호출을 한 번 공유한다. 읽음 처리는 본문 표시 후에 한다.
        var preview=options.homePreview&&state.newPostPhotoJob,request;
        if(preview&&preview.request&&preview.owner===owner&&preview.id===postId&&preview.revision===state.revision&&
           preview.generation===state.homeApplyGeneration&&preview.news===state.newsJob&&navigator.onLine!==false&&
           Date.now()>=preview.at&&Date.now()-preview.at<2000){
          request=preview.request;preview.request=null;
        }
        (request||callApi('apiConversationV630',[owner,postId],18000).then(unwrap)).then(function(data){
          if(!state.session||owner!==state.session.token||current!==state.discussion)return;
          if(!data||!data.post||data.post.id!==postId)throw Error();
          var post=current.post=data.post,d=options.draft;
          findPost(postId,function(copy){
            if(copy===post)return;
            copy.comments=post.comments;copy.commentState=post.commentState;copy.reactions=post.reactions;
          });
          if(d&&!d.edit){
            state.commentDrafts[postId]=d.value;
            if(d.parent)state.replyTargets[postId]={id:d.parent,name:d.name,quote:d.quote};
            else delete state.replyTargets[postId];
          }
          state.openComments[postId]=true;
          var card=postCard(post);
          card.querySelector('.post-actions').remove();
          var photos=card.querySelector('.photos');if(photos)photos.replaceWith(photoStrip(post.images));
          card.querySelector('.comments-panel').id='discussionPanel';card.querySelector('.comment-toggle').setAttribute('aria-controls','discussionPanel');
          root.replaceChildren(card);
          markPostsSeen([postId]);
          reconcileThread(post);
          if(commentId&&!options.reply)showLinkedComment(post,commentId);
          if(options.reply){
            var target=(post.comments||[]).find(function(c){return c.id===commentId&&!c.deleted;});
            if(target)selectReply(postId,target,card.querySelector('.comment-form textarea'));
            else discussionNotice('이 댓글은 삭제됐어. 쓰던 내용은 미전송 보관함에서 확인해 줘.');
          }
          if(options.source)checkTaskOrigin(options.source,post,commentId);
          paintNewsSummary();
          if(options.write||d&&!d.edit){var entry=card.querySelector('.comment-form textarea');(entry.editor||entry).focus();}
          if(d&&d.edit){
            var item=card.querySelector('[data-comment-id="'+cssEscape(d.parent)+'"]');
            if(item&&item.querySelector('.comment-edit-input')){var edit=item.querySelector('.comment-edit-input');(edit.editor||edit).focus();}
            else{var saved=document.createElement('p');text(saved,'기기에 남은 수정본 · '+d.value);root.prepend(saved);}
          }
        }).catch(function(error){
          if(state.discussion!==current)return;
          if(error&&error.code==='NOT_FOUND'&&current.back==='newsSheet'&&!options.draft){
            closeDiscussion();
            toast('원글을 더 이상 볼 수 없어. 소식으로 돌아왔어.');
            return;
          }
          if(options.source)discussionNotice('원래 기록을 확인할 수 없어. 할 일은 그대로야.');
          text(root,'기록을 불러올 수 없어. 연결 상태나 삭제 여부를 확인해 줘.');
          if(options.draft){var backup=document.createElement('textarea');backup.readOnly=true;backup.value=options.draft.value;backup.setAttribute('aria-label','보관된 문장');root.appendChild(backup);}
          current.post=null;
          current.retry=function(){
            if(state.discussion!==current)return;
            state.discussion=null;
            openDiscussion(postId,commentId,options);
            state.discussion.focus=current.focus;
          };
          root.appendChild(reactionButton('secondary','다시 시도',current.retry));
        });
      }
      function resetConversations(){
        resetDuo();resetNewPosts();state.tripBaseline=null;state.notifyJob=null;state.pendingConversation='';
        discussionNotice('');
        ['tripName','tripFrom','tripTo','prepSearch'].forEach(function(id){el(id).value='';});
        el('prepWho').replaceChildren();hide(el('retryNotify'));
        el('answerContext').replaceChildren();hide(el('answerContext'));
        state.pairContext=null;state.pairQuestion='';state.pins=[];state.pinning=null;state.pinsVersion={};state.pairJob=null;
        ['threadPhotos','chooseMoment'].forEach(function(id){if(el(id).open)el(id).close();});
        ['threadImage','momentPhotos','pairBody'].forEach(function(id){el(id).replaceChildren();});
        hide(el('pairSheet'));
        state.news=null;state.newsAt=0;state.newsJob=null;state.threadStore=null;state.discussion=null;
        state.newsPages=null;state.newsOwner=null;state.newsFilter='all';state.lastMark631='';
        text(el('newsLater'),'나중에 답하기');text(el('newsKeep'),'보관');
        state.newsSummary=null;state.visibleMarks=null;state.markRequest=null;state.featuredNews=[];state.newsCursor=null;state.newsPageFilter='';state.newsDepth=0;state.newsPaging=false;
        ['newsSheet','discussion','homeHandover'].forEach(function(id){hide(el(id));});
        ['discussionBody','newsList','homeHandover','newsState'].forEach(function(id){el(id).replaceChildren();});
        text(el('newsLabel'),'소식');
      }
      function bindConversations(){
        window.ilkongOpen=function(postId,commentId){
          if(!postId||![postId,commentId||'none'].every(function(id){return typeof id==='string'&&!Object.prototype.hasOwnProperty.call(Object.prototype,id)&&/^[A-Za-z0-9._:-]{1,128}$/.test(id);}))return;
          var link='#conversation='+encodeURIComponent(postId)+'&comment='+encodeURIComponent(commentId||'');
          if(state.discussion&&!state.discussion.loading&&state.discussion.id===postId&&!state.commentComposing&&!isTextEntry(document.activeElement)&&!document.querySelector('dialog[open]')&&!state.engagementBusy[postId]){
            refreshDiscussion(true,commentId);return;
          }
          // Closing an editor restores the previous history entry. Keep the notification independently.
          state.pendingConversation=link;
          if(!state.session)try{history.replaceState(history.state,'',link);}catch(e){location.hash=link;}
          if(state.session&&(overlayOpen()||feedInputIsActive()))toast('지금 화면을 닫으면 알림의 대화로 이동할게.');
          followReactionLink();
        };
        bindTogether();
        el('openNews').onclick=function(){openNews();};
        el('homeHandover').onclick=function(){openNews('handover');};
        el('closeNews').onclick=function(){closeOverlaySheet('newsSheet');};
        el('refreshNews').onclick=function(){refreshNews(true,false,true);loadSharedChanges();};
        el('newsFilter').onchange=function(){chooseNews(this.value);};
        el('newsAll').onclick=function(){chooseNews('all');};
        el('newsComments').onclick=function(){chooseNews('comment');};
        el('newsMarked').onclick=function(){chooseNews('marked');};
        el('newsLater').onclick=function(){chooseNews('later');};
        el('newsKeep').onclick=function(){chooseNews('keep');};
        el('closeDiscussion').onclick=closeDiscussion;
        el('viewerReply').onclick=function(){if(state.viewerPost)openDiscussion(state.viewerPost.id,'',{back:'photoViewer',write:true});};
        el('showHandover').onchange=function(){
          if(!storageSet('ilkong_hide_handover_'+currentUserId(),this.checked?'0':'1')){
            this.checked=!this.checked;toast('기기에 선택을 저장하지 못했어.');return;
          }
          paintNewsSummary();
        };
        if(navigator.serviceWorker&&navigator.serviceWorker.addEventListener)navigator.serviceWorker.addEventListener('message',function(event){
          var data=event.data;
          if(data&&data.kind==='ilkong-shell'&&window.__ilkongScreenUpdated)return window.__ilkongScreenUpdated(data.version);
          if(!data||data.kind!=='ilkong-conversation'||!event.ports[0])return;
          event.ports[0].postMessage('ok');
          window.ilkongOpen(data.postId,data.commentId);
        });
        window.addEventListener('resize',keepReplyVisible);
        if(window.visualViewport){
          window.visualViewport.addEventListener('resize',keepReplyVisible);
          window.visualViewport.addEventListener('scroll',keepReplyVisible);
        }
        window.setInterval(function(){
          if(!document.hidden&&state.session&&!state.logoutBusy){
            watchNewPosts();
            if((state.pendingConversation||location.hash)&&!overlayOpen())followReactionLink();
          }
        },500);
        window.ilkongBack=function(){
          var dialog=document.querySelector('dialog[open]');
          if(dialog){if(!state.composerClosing)dialog.close();return true;}
          if(state.saving)return true;
          return closeTopDialogFromKeyboard();
        };
      }
