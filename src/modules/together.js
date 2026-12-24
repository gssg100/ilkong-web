      // Filter the complete result before grouping it into pages. A group keeps every target.
      function newsGroups(){
        var filter=state.newsFilter,groups=new Map(),rows=[];
        var privateList=filter==='keep'||filter==='later';
        var list=privateList?(state.pins||[]).filter(function(p){return p.kind===filter;}).sort(function(a,b){return b.createdAt-a.createdAt;}):state.news||[];
        list.forEach(function(n){
          if(privateList)n=Object.assign({title:filter==='later'?'나중에 답하기':'보관한 댓글'},n);
          else if(filter==='fresh'?!n.isNew:filter==='unread'?n.type!=='comment'||!n.unread:filter!=='all'&&n.type!==filter)return;
          var key=filter==='unread'||n.type==='reaction'?n.type+':'+n.postId:filter==='all'&&n.type==='care'?'care':'';
          if(key&&groups.has(key)){groups.get(key).push(n);return;}
          var group=[n];rows.push(group);
          if(key)groups.set(key,group);
        });
        return rows;
      }
      function appendNewsActions(row,n,group,expanded){
        if(n.question)row.appendChild(reactionButton('home-text-button','둘의 답 보기 · 나도 답하기 ›',function(){openPair(n.question,'newsSheet');}));
        if(n.kind==='later')row.appendChild(reactionButton('home-text-button reply-later','바로 답하기 ›',function(){
          openDiscussion(n.postId,n.commentId,{back:'newsSheet',reply:true});
        }));
        if(n.kind)row.appendChild(markButton(n));
        if(group.length<2)return;
        var details=document.createElement('details'),label=document.createElement('summary');
        details.dataset.key=n.type+':'+(n.type==='care'?'':n.postId);
        details.open=expanded.includes(details.dataset.key);
        label.textContent=(n.type==='care'?'돌봄 기록':n.type==='reaction'?'같은 글의 공감':'같은 글의 새 댓글')+' '+(group.length-1)+'개 더 보기';
        details.appendChild(label);
        group.slice(1).forEach(function(item){
          details.appendChild(reactionButton('news-jump',item.title+' · '+String(item.preview||'').slice(0,70)+' ›',function(){
            openDiscussion(item.postId,item.commentId,{back:'newsSheet'});
          }));
        });
        row.appendChild(details);
      }
      function nextUnread(){
        var d=state.discussion;
        if(!d||!d.post||d.back!=='newsSheet')return;
        var items=state.news||[],start=items.findIndex(function(n){
          return n.type==='comment'&&n.postId===d.id&&n.commentId===d.target;
        });
        for(var offset=1;offset<=items.length;offset++){
          var n=items[(start+offset)%items.length];
          if(n.type==='comment'&&n.unread&&(n.postId!==d.id||n.commentId!==d.target))return n;
        }
      }
      function paintShortcuts(unread){
        var count=(state.pins||[]).filter(function(p){return p.kind==='later';}).length;
        var kept=(state.pins||[]).filter(function(p){return p.kind==='keep';}).length;
        if(state.newsSummary){count=state.newsSummary.later;kept=state.newsSummary.keep;}
        el('newsShortcuts').classList.toggle('hidden',!unread&&!count&&!kept);
        el('keptNews').classList.toggle('hidden',!kept);text(el('keptNews'),'보관한 댓글 '+kept+'개 ›');
        el('unreadNews').classList.toggle('hidden',!unread);
        el('laterNews').classList.toggle('hidden',!count);
        text(el('unreadNews'),'안 본 댓글 '+unread+'개 ›');text(el('laterNews'),'나중에 답하기 '+count+'개 ›');
        el('nextNews').classList.toggle('hidden',!nextUnread());
        document.querySelectorAll('[data-mark]').forEach(paintMark);
      }
      function sameMark(a,b){
        return a.postId===b.postId&&a.commentId===b.commentId&&a.kind===b.kind;
      }
      function lookupVisibleMarks(){
        if(!state.session||state.markRequest||!state.visibleMarks||state.pinning)return;
        var owner=state.session.token,cache=state.visibleMarks,request=state.markRequest={};
        setTimeout(function read(){
          if(!state.session||owner!==state.session.token||state.markRequest!==request)return;
          var targets=Array.from(document.querySelectorAll('[data-mark]')).filter(function(button){
            return button.pinTarget&&!button.closest('.comments-panel.hidden')&&!cache.has(button.pinTarget.commentId);
          });
          var ids=Array.from(new Set(targets.map(function(button){return button.pinTarget.commentId;}))).slice(0,100);
          if(!ids.length){state.markRequest=null;return;}
          callApi('apiVisibleMarksV681',[owner,ids],12000).then(unwrap).then(function(data){
            if(!state.session||owner!==state.session.token||state.markRequest!==request)return;
            if(!Array.isArray(data.marks))throw Error();
            ids.forEach(function(id){cache.set(id,[]);});
            data.marks.forEach(function(mark){if(cache.has(mark.commentId))cache.get(mark.commentId).push(mark.kind);});
            targets.forEach(paintMark);read();
          }).catch(function(){if(state.markRequest===request)state.markRequest=null;});
        },0);
      }
      function paintMark(button){
        var mark=button.pinTarget,saved=(state.pins||[]).some(function(p){return sameMark(mark,p);});
        var summary=state.newsSummary;
        var partial=summary&&summary.later+summary.keep>(state.pins||[]).length;
        var known=state.visibleMarks&&state.visibleMarks.get(mark.commentId);
        if(partial&&known)saved=known.includes(mark.kind);
        if(partial&&!known&&!saved)lookupVisibleMarks();
        button.disabled=!!state.pinning||!!(partial&&!known&&!saved);
        button.setAttribute('aria-pressed',String(saved));
        text(button,mark.kind==='later'?(saved?'나중에 해제':'나중에'):(saved?'보관 해제':'이 댓글 보관'));
        button.title='나만 볼 수 있어';
        button.setAttribute('aria-label',(mark.kind==='later'?(saved?'나중에 답하기 해제':'나중에 답하기'):button.textContent)+' · 나만 보기');
      }
      function forgetLater(postId,commentId){
        state.pinsVersion={};
        var kinds=state.visibleMarks&&state.visibleMarks.get(commentId);
        var removed=kinds?kinds.includes('later'):(state.pins||[]).some(function(p){return sameMark(p,{postId:postId,commentId:commentId,kind:'later'});});
        if(removed&&state.newsSummary)state.newsSummary.later=Math.max(0,state.newsSummary.later-1);
        if(kinds)state.visibleMarks.set(commentId,kinds.filter(function(kind){return kind!=='later';}));
        state.pins=(state.pins||[]).filter(function(p){return !sameMark(p,{postId:postId,commentId:commentId,kind:'later'});});
        paintNewsSummary();
      }
      function markButton(mark){
        var button=reactionButton('comment-action pin-button','',function(){
          if(!state.session||state.pinning||state.engagementBusy[mark.postId])return;
          var owner=state.session.token,enabled=button.getAttribute('aria-pressed')!=='true';
          state.pinning=mark;paintNewsSummary();
          callApi('apiCommentPinV660',[owner,mark.postId,mark.commentId,mark.kind,enabled],15000).then(unwrap).then(function(data){
            if(!state.session||state.session.token!==owner)return;
            if(!data||data.enabled!==enabled)throw Error();
            if(state.newsSummary)state.newsSummary[mark.kind]=Math.max(0,state.newsSummary[mark.kind]+(enabled?1:-1));
            if(state.visibleMarks)state.visibleMarks.delete(mark.commentId);
            state.pins=(state.pins||[]).filter(function(p){return !sameMark(mark,p);});
            if(enabled)state.pins.unshift(Object.assign({},mark,{createdAt:Date.now()}));
            toast(enabled?'나만 볼 수 있게 표시했어.':'표시를 해제했어.');
            if(!el('newsSheet').classList.contains('hidden'))renderNews();
          }).catch(function(){if(state.session&&state.session.token===owner)toast('표시를 확인하지 못했어. 연결 후 다시 확인해 줘.');})
          .finally(function(){
            if(state.pinning!==mark)return;
            state.pinsVersion={};state.pinning=null;paintNewsSummary();refreshNews(true);
          });
        });
        button.dataset.mark=mark.kind;button.pinTarget=mark;
        paintMark(button);return button;
      }
      function commentTools(actions,post,comment){
        var mark={postId:post.id,commentId:comment.id,preview:comment.content,authorName:comment.authorName,context:post.title};
        if(!comment.mine)actions.appendChild(markButton(Object.assign({kind:'later'},mark)));
        var menu=document.createElement('div');menu.className='together-row hidden';
        var more=reactionButton('comment-action more-comment','더보기',function(){
          more.setAttribute('aria-expanded',String(!menu.classList.toggle('hidden')));
        });
        more.setAttribute('aria-expanded','false');
        menu.append(markButton(Object.assign({kind:'keep'},mark)),reactionButton('comment-action','할 일로 옮기기',function(){taskFromComment(post,comment);}));
        actions.append(more,menu);
      }
      function quoteComment(item,post,comment,readOnly){
        var id=comment.replyToId||comment.parentId,target=(post.comments||[]).find(function(c){return c.id===id&&!c.deleted;});
        var label=target?(target.authorName||'상대')+' · '+String(target.content||'').slice(0,80):'삭제된 댓글';
        var quote=document.createElement('div');quote.className='reply-quote';text(quote,label);
        if(!readOnly&&target)quote=reactionButton('reply-quote',label,function(){
          var card=item.closest('.post'),original=card.querySelector('.comment-item[data-comment-id="'+cssEscape(id)+'"]');
          if(!original)return;
          var old=card.querySelector('.back-quote');if(old)old.remove();
          var back=reactionButton('comment-action back-quote','답글로 돌아가기 ↓',function(){back.remove();revealConversation(post.id,comment.id);});
          original.querySelector('.comment-actions').appendChild(back);
          revealConversation(post.id,id);
        });
        item.querySelector('.comment-text').before(quote);
      }
      function checkinLock(busy){
        el('quickLine').disabled=busy;
        el('checkin').querySelectorAll('.mood-btn,textarea').forEach(function(b){b.disabled=busy;});
      }
      function suggestReplies(post,panel){
        var wish=String(post.body||'').match(/^지금 내 마음 · (.*)$/m);
        var phrases={
          '들어줬으면 해':['응, 내가 들을게.','편하게 얘기해 줘.'],
          '같이 정하고 싶어':['우리 같이 생각해 보자.','언제 같이 이야기할까?'],
          '도움이 필요해':['뭐부터 같이 할까?','내가 맡을게.'],
          '안아 줘':['꼭 안아 줄게 🤗','오늘도 고생했어.']
        };
        if(!wish||!Array.isArray(phrases[wish[1]]))return;
        var box=document.createElement('details'),label=document.createElement('summary');
        box.className='suggestions';label.textContent='마음 전하기 · 답글 예시';box.appendChild(label);
        phrases[wish[1]].forEach(function(phrase){
          box.appendChild(reactionButton('secondary',phrase,function(){
            var field=panel.querySelector('.comment-form textarea');
            if(field.disabled||state.commentComposing)return;
            var value=field.value+(field.value?' ':'')+phrase;
            if(value.length>field.maxLength){toast('입력할 수 있는 글자 수를 넘었어.');return;}
            field.value=value;field.dispatchEvent(new Event('input',{bubbles:true}));field.focus();keepReplyVisible();
          }));
        });
        panel.appendChild(box);
      }
      function taskFromComment(post,comment){
        if(!state.session||state.engagementBusy[post.id]||state.commentComposing)return;
        var token=state.session.token,d=state.discussion;
        var source='#conversation='+encodeURIComponent(post.id)+'&comment='+encodeURIComponent(comment.id)+'&version='+encodeURIComponent(comment.version||'');
        if(d){
          closeDiscussion();
          if(state.discussion)return;
          if(d.back==='monthSheet'){if(!monthCanLeave())return;state.monthJob=null;hide(el(d.back));}
          if(['pairSheet','nursery','shiftSheet'].includes(d.back)){hide(el(d.back));delete state.sheetReturn[d.back];}
          if(!el('newsSheet').classList.contains('hidden'))closeOverlaySheet('newsSheet');
          if(d.back==='photoViewer')closePhotoViewer();
        }
        var ready=d&&d.back==='checklist'?Promise.resolve(true):openChecklist('tasks');
        ready.then(function(ok){
          if(!state.session||state.session.token!==token||el('checklist').classList.contains('hidden')||preparationState.tab!=='tasks')return;
          if(ok===false||!preparationState.plan||preparationState.saving){toast('할 일을 불러온 뒤 다시 시도해 줘.');return;}
          var origin=source.split('&version=')[0]+'&version=';
          var draft=preparationState.taskDraft;
          var existing=[draft].concat(preparationState.plan.data.tasks||[]).find(function(task){
            return task&&String(task.sourceUrl||'').startsWith(origin);
          });
          if(existing){
            if(existing===draft){
              var title=el('prepTaskEditor').querySelector('input[name=title]');
              if(title){title.focus();title.scrollIntoView({block:'center'});}
              toast('이 댓글로 쓰고 있던 할 일을 열었어.');return;
            }
            filterTasks('all',false);
            var row=Array.from(el('prepTasks').children).find(function(n){return n.dataset.taskId===String(existing.id);});
            if(row){row.focus({preventScroll:true});row.scrollIntoView({block:'center'});}
            toast(existing.done?'이 댓글로 만든 할 일은 이미 완료했어.':'이 댓글로 만든 할 일이 있어. 필요하면 내용을 수정해 줘.');return;
          }
          var content=String(comment.content||''),id=uuid();
          editPreparationTask({id:id,title:content.slice(0,200).replace(/[\uD800-\uDBFF]$/,'').replace(/\s+/g,' '),note:content.length>200?content:'',sourceUrl:source});
          if(!preparationState.taskDraft||preparationState.taskDraft.id!==id)return;
          var input=el('prepTaskEditor').querySelector('input[name=title]');
          input.dispatchEvent(new Event('input'));input.focus();input.scrollIntoView({block:'center'});
          toast('담당과 날짜를 정한 뒤 저장하면 함께 볼 수 있어.');
        });
      }
      function addTaskOrigin(node,task){
        var match=String(task.sourceUrl).match(/^#conversation=([^&]+)&comment=([^&]+)&version=([^&]*)$/);
        if(!match)return;
        var link=new URLSearchParams(task.sourceUrl.slice(1)),post=link.get('conversation'),id=link.get('comment');
        if(![post,id].every(function(v){return /^[a-zA-Z0-9._:-]{1,128}$/.test(v)&&!Object.prototype.hasOwnProperty.call(Object.prototype,v);}))return;
        var button=reactionButton('home-text-button','원래 댓글 보기 ›',function(){
          openDiscussion(post,id,{back:'checklist',source:{version:link.get('version'),button:button}});
        });
        node.appendChild(button);
      }
      function checkTaskOrigin(source,post,id){
        var comment=(post.comments||[]).find(function(c){return c.id===id&&!c.deleted;});
        var note=!comment?'원래 댓글이 삭제됐어.':comment.version!==source.version?'옮긴 뒤 댓글이 수정됐어.':'';
        var info=el('discussionBody').querySelector('.task-origin-status');
        if(!info){
          info=document.createElement('p');info.className='upload-note task-origin-status';info.setAttribute('role','status');
          var item=el('discussionBody').querySelector('.comment-item[data-comment-id="'+cssEscape(id)+'"]');
          if(item)item.querySelector('.comment-meta').after(info);else el('discussionBody').prepend(info);
        }
        text(info,note?note+' 할 일은 그대로야.':'이 댓글에서 할 일을 만들었어.');
        if(note){discussionNotice(note+' 할 일은 그대로야.');text(source.button,note+' 다시 확인 ›');}
      }

      function photoStrip(images){
        var strip=reactionButton('photo-strip','',function(){showThreadPhoto(images,0);});
        var cover=document.createElement('span');cover.className='photo';strip.append(cover,'사진 '+images.length+'장 보기 ›');
        observeImage(images[0].id,cover,'thumbnail');return strip;
      }
      function showThreadPhoto(images,index){
        var dialog=el('threadPhotos'),root=el('threadImage'),img=new Image(),id=images[index].id;
        if(!dialog.open)dialog.showModal();
        text(el('photoPosition'),(index+1)+' / '+images.length);
        el('prevThreadPhoto').disabled=index===0;el('nextThreadPhoto').disabled=index===images.length-1;
        el('prevThreadPhoto').onclick=function(){showThreadPhoto(images,index-1);};
        el('nextThreadPhoto').onclick=function(){showThreadPhoto(images,index+1);};
        img.alt='사진을 불러오는 중…';root.replaceChildren(img);
        function failed(){
          if(!img.isConnected)return;
          root.replaceChildren(reactionButton('secondary','사진 다시 불러오기',function(){showThreadPhoto(images,index);}));
        }
        img.onload=function(){img.alt='기록 사진 '+(index+1);};
        img.onerror=function(){img.onerror=failed;fetchImageUrl(id,'original',true).then(function(url){if(img.isConnected)img.src=url;}).catch(failed);};
        fetchImageUrl(id,'original').then(function(url){if(img.isConnected)img.src=url;}).catch(failed);
      }
      function renderMomentChoices(box){
        var weekday=calendarDay(today()),monday=weekday-((weekday+3)%7);
        var week=new Date(monday*86400000).toISOString().slice(0,10);
        var choice=document.createElement('section');choice.className='moment-choices';
        var heading=document.createElement('strong');text(heading,'이번 주, 우리의 한 장면');
        var note=document.createElement('p');note.textContent='사진 한 장에 각자 한 줄씩. 혼자 남겨도 좋아.';
        choice.append(heading,note);
        ['일콩이 이야기','서로에게 고마웠던 순간'].forEach(function(theme){
          var q='우리의 한 장면 · '+theme+' ('+week+')';
          choice.appendChild(reactionButton('secondary',theme+' ›',function(){openPair(q);}));
        });
        choice.appendChild(reactionButton('home-text-button','우리의 한 달 · 사진과 한마디 ›',function(){openMonth();}));
        box.appendChild(choice);
      }
      function openPair(q,back){
        if(!state.session)return;
        var token=state.session.token,job=state.pairJob={},root=el('pairBody');
        function active(){return state.session&&state.session.token===token&&state.pairJob===job&&!el('pairSheet').classList.contains('hidden');}
        state.pairQuestion=q;
        if(back)hide(el(back));
        text(root,'답변을 확인하는 중…');openOverlaySheet('pairSheet',back);
        root.closest('.sheet').scrollTop=0;
        pagedRequest('question_groups',{questionKey:questionKey(q),offset:0,limit:1}).then(function(page){
          if(!active())return;
          var group=(page.groups||[])[0],mine=answerFor(group,currentUserId()),title=document.createElement('h3');
          var partner=(group&&group.authors||[]).find(function(a){return a.authorId!==currentUserId()&&a.post;});
          state.pairContext=partner?{question:q,post:partner.post}:null;
          var week=q.match(/ \(20(\d\d)-(\d\d)-(\d\d)\)$/);
          text(title,week?q.slice(0,week.index):q);root.replaceChildren(title);
          if(week){
            var date=document.createElement('div');date.className='moment-week';
            text(date,'20'+week[1]+'년 '+Number(week[2])+'월 '+Number(week[3])+'일 주간');root.prepend(date);
          }
          var seen=new Set();
          (group&&group.authors||[]).forEach(function(a){
            var images=(a.post&&a.post.images||[]).filter(function(i){if(seen.has(i.id))return false;seen.add(i.id);return true;});
            if(images.length)root.appendChild(photoStrip(images));
          });
          if(!group){
            var empty=document.createElement('p');empty.className='upload-note';
            text(empty,q.includes('우리의 한 장면')?'첫 사진과 한 줄을 남겨 봐. 이전 기록에서 고를 수도 있어.':'아직 답변이 없어. 먼저 한 줄 남겨 봐.');root.appendChild(empty);
          }
          questionPartners(page).forEach(function(person){
            var a=answerFor(group,person.id);if(!a||!a.post)return;
            var panel=document.createElement('article'),by=document.createElement('strong'),body=document.createElement('p');
            panel.className='moment-answer';text(by,person.emoji+' '+person.name);
            text(body,String(a.post.body||'').replace(/^Q\.[^\r\n]*\r?\nA\.\s*/,'')||'사진으로 남긴 답변');
            panel.append(by,body,reactionButton('home-text-button','이 답에 댓글 달기 ›',function(){openDiscussion(a.post.id,'',{back:'pairSheet',write:true});}));
            root.appendChild(panel);
          });
          root.appendChild(reactionButton('save',mine?'내 답변 수정':group?'나도 답하기':'첫 한 줄 남기기',function(){
            if(!active())return;
            closeOverlaySheet('pairSheet');if(back)closeOverlaySheet(back);
            if(mine&&mine.post)openEditComposer(mine.post);
            else openWeeklyAnswer(q,null,true);
          }));
        }).catch(function(){
          if(active())root.replaceChildren(reactionButton('secondary','답변 다시 불러오기',function(){openPair(q,back);}));
        });
      }
      function showAnswerContext(){
        var root=el('answerContext'),q=state.answerPrompt,context=state.pairContext;
        root.replaceChildren();hide(root);
        if(!q||!state.session||!context||context.question!==q||context.post.authorId===currentUserId())return;
        var post=context.post,caption=document.createElement('strong'),body=document.createElement('p');
        text(caption,(post.authorName||'상대')+'의 답');
        text(body,String(post.body||'').replace(/^Q\.[^\r\n]*\r?\nA\.\s*/,'').slice(0,180));
        root.append(caption,body);
        if(post.images&&post.images.length){
          root.appendChild(photoStrip(post.images));
          var hint=document.createElement('div');hint.className='upload-note';text(hint,'같은 사진에 한 줄만 더해도 돼. 사진을 다시 올릴 필요는 없어.');root.appendChild(hint);
        }
        show(root);
      }
      function chooseMoment(){
        var dialog=el('chooseMoment'),root=el('momentPhotos'),token=state.session.token,prompt=state.answerPrompt;
        var grid=document.createElement('div'),more=reactionButton('secondary','사진 더 보기',load);
        var offset=0,busy=false;
        function active(){return state.session&&state.session.token===token&&dialog.open&&grid.isConnected&&prompt===state.answerPrompt;}
        function attach(id){
          if(busy||!active())return;
          busy=true;text(more,'사진 준비 중…');show(more);more.disabled=true;
          grid.setAttribute('aria-busy','true');
          grid.querySelectorAll('button').forEach(function(button){button.disabled=true;});
          more.scrollIntoView({block:'nearest'});
          fetchOriginalPhotoBlob(id,0).then(function(blob){
            if(!active())return;
            var file=new File([blob],'우리의 한 장면.jpg',{type:blob.type||'image/jpeg'});
            dialog.close();addFiles([file]);
          }).catch(function(){if(active()){
              busy=false;more.disabled=false;grid.removeAttribute('aria-busy');
              grid.querySelectorAll('button').forEach(function(button){button.disabled=false;});
              text(more,'목록 다시 불러오기');offset=0;
              var info=document.createElement('p');info.className='upload-note';info.setAttribute('role','status');
              text(info,'사진을 가져오지 못했어. 사진을 다시 고르거나 목록을 새로 불러와 줘.');
              root.querySelector('.upload-note')?.remove();more.before(info);
            }});
        }
        function load(){
          if(busy||!active())return;
          more.disabled=true;text(more,'사진을 불러오는 중…');
          pagedRequest('search_posts',{filters:{photo:true},offset:offset,limit:12}).then(function(page){
            if(!active()||busy)return;
            root.querySelector('.upload-note')?.remove();
            if(!offset)grid.replaceChildren();
            (page.posts||[]).forEach(function(post){
              (post.images||[]).forEach(function(image,i){
                var box=reactionButton('photo','',function(){attach(image.id);});
                box.setAttribute('aria-label',(post.recordDate||'')+' '+(post.title||'기록')+' 사진 '+(i+1)+' 사본 첨부');
                grid.appendChild(box);observeImage(image.id,box,'thumbnail');
              });
            });
            offset=page.nextOffset;more.disabled=false;text(more,'사진 더 보기');
            if(!page.hasMore){hide(more);if(!grid.children.length)text(grid,'사진이 있는 기록이 없어.');}
          }).catch(function(){if(active()&&!busy){more.disabled=false;text(more,'사진 다시 불러오기');}});
        }
        grid.className='moment-grid';root.replaceChildren(grid,more);dialog.showModal();load();
      }
      // Match private bookmarks and read markers against the latest published comments.
      function reconcileThread(post){
        if(!Array.isArray(post.comments))return;
        var live=new Map(post.comments.filter(function(c){return !c.deleted;}).map(function(c){return [c.id,c];}));
        (state.news||[]).forEach(function(n){
          if(n.type!=='comment'||n.postId!==post.id)return;
          var c=live.get(n.commentId);
          if(!c||c.unread===false)n.unread=false;
          if(c)n.preview=String(c.content||'').slice(0,140);
        });
        state.pins=(state.pins||[]).filter(function(p){
          if(p.postId!==post.id)return true;
          var c=live.get(p.commentId);
          if(!c)return false;
          p.preview=String(c.content||'').slice(0,160);return true;
        });
      }
      function threadHeaderKey(post){
        return JSON.stringify([post.title,post.body,post.category,post.mood,post.edited,post.recordDate,post.images]);
      }
      function updateThreadHeader(card,post){
        var fresh=postCard(post,true);
        fresh.querySelector('.post-actions').remove();
        var jump=fresh.querySelector('.search-comment-jump');
        if(jump)jump.onclick=function(){revealSearchComments(card);};
        card.querySelector('.post-head').replaceWith(fresh.querySelector('.post-head'));
        card.querySelector('.post-body').replaceWith(fresh.querySelector('.post-body'));
        var strip=card.querySelector('.photo-strip');
        if(strip)strip.remove();
        if(post.images&&post.images.length)card.querySelector('.post-body').after(photoStrip(post.images));
        var panel=card.querySelector('.comments-panel'),old=panel.querySelector('.suggestions'),open=old&&old.open;
        if(old)old.remove();
        if(post.title==='오늘 한 줄 체크인'&&post.authorId!==currentUserId()){
          suggestReplies(post,panel);
          var examples=panel.querySelector('.suggestions');
          if(examples){examples.open=!!open;panel.querySelector('.reply-target').after(examples);}
        }
      }
      function bindPhotoNavigation(){
        var area=el('threadImage'),dialog=el('threadPhotos'),start;
        function move(dir){
          var button=el(dir>0?'nextThreadPhoto':'prevThreadPhoto');
          if(!button.disabled)button.click();
        }
        dialog.addEventListener('keydown',function(e){
          if(e.altKey||e.metaKey||e.ctrlKey||e.isComposing)return;
          if(e.key==='ArrowLeft'||e.key==='ArrowRight'){e.preventDefault();move(e.key==='ArrowRight'?1:-1);}
        });
        area.addEventListener('touchstart',function(e){
          start=e.touches.length===1?e.touches[0]:null;
        },{passive:true});
        area.addEventListener('touchcancel',function(){start=null;});
        area.addEventListener('touchend',function(e){
          var from=start;start=null;
          if(!from||!e.changedTouches.length||e.touches.length||window.visualViewport&&window.visualViewport.scale>1.05)return;
          var end=e.changedTouches[0],dx=end.clientX-from.clientX,dy=end.clientY-from.clientY;
          if(Math.abs(dx)>48&&Math.abs(dx)>Math.abs(dy)*1.6)move(dx<0?1:-1);
        },{passive:true});
      }
      function bindTogether(){
        el('unreadNews').onclick=function(){openNews('unread');};
        bindPhotoNavigation();
        el('keptNews').onclick=function(){openNews('keep');};
        el('laterNews').onclick=function(){openNews('later');};
        el('nextNews').onclick=function(){
          var d=state.discussion,n=nextUnread();
          if(!n||state.engagementBusy[d.id]||state.commentComposing)return;
          if(n.postId===d.id){d.target=n.commentId;revealConversation(d.id,d.target);paintNewsSummary();return;}
          closeDiscussion();openDiscussion(n.postId,n.commentId,{back:'newsSheet'});
        };
        el('quickLine').onclick=function(){openCheckin();};
        el('wishChoices').querySelectorAll('button').forEach(function(b){
          b.onclick=function(){state.checkinWish=state.checkinWish===b.textContent?'':b.textContent;renderCheckinChoices();persistCheckinDraft();};
        });
        el('refreshPair').onclick=function(){if(state.pairQuestion)openPair(state.pairQuestion,state.sheetReturn.pairSheet);};
        el('closePair').onclick=function(){closeOverlaySheet('pairSheet');};
        el('pairSheet').onclick=function(e){if(e.target===this)closeOverlaySheet('pairSheet');};
        el('closeThreadPhotos').onclick=function(){el('threadPhotos').close();};
        el('threadPhotos').onclose=function(){
          if(this.open)return;
          el('threadImage').replaceChildren();el('prevThreadPhoto').onclick=el('nextThreadPhoto').onclick=null;
        };
        el('pickSavedMoment').onclick=chooseMoment;
        el('closeMoment').onclick=function(){el('chooseMoment').close();};
        el('chooseMoment').onclose=function(){if(!this.open)el('momentPhotos').replaceChildren();};
      }
