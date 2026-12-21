      var reactionOptions=[
        ['🫶','고마워'],['😂','웃겨'],['🥹','감동이야'],
        ['❤️','사랑해'],['🤗','안아줄게'],['💪','힘내']
      ];
      function reactionButton(className,label,handler){
        var button=document.createElement('button');
        button.type='button';button.className=className;button.textContent=label;
        button.addEventListener('click',handler);
        return button;
      }
      function reactionPeople(reactions){
        if(!reactions) return [];
        if(Array.isArray(reactions.people)) return reactions.people;
        // Cached pages from older releases include only counts and my choice.
        var people=[];
        reactionOptions.forEach(function(option){
          var emoji=option[0],mine=reactions.my===emoji;
          if(mine) people.push({mine:true,emoji:emoji});
          if(Number((reactions.counts||{})[emoji])>(mine?1:0)) people.push({name:'상대',emoji:emoji});
        });
        return people;
      }
      function paintPeople(root,reactions){
        root.replaceChildren();
        reactionPeople(reactions).forEach(function(person){
          var label=document.createElement('span');
          label.className='reaction-person'+(person.mine?' mine':'');
          label.textContent=person.emoji+' '+(person.mine?'나':person.name||'상대');
          root.appendChild(label);
        });
      }
      function insertReplyEmoji(input,emoji){
        if(!input.isConnected)return;
        if(isImeComposing(input)){
          // Some mobile IMEs emit the final input after compositionend.
          var owner=state.session&&state.session.token,serial=state.compositionSerial;
          var postId=input.dataset.postId,target=postId&&state.replyTargets[postId];
          setTimeout(function(){
            if(!input.isConnected||!state.session||owner!==state.session.token||!input.getClientRects().length)return;
            if(isImeComposing(input)||state.compositionSerial!==serial||postId&&(state.replyTargets[postId]!==target||state.engagementBusy[postId])){
              toast('한글 입력을 마치고 이모티콘을 다시 골라 줘.');return;
            }
            insertReplyEmoji(input,emoji);
          },190);
          return;
        }
        var start=input.selectionStart,end=input.selectionEnd;
        if(input.value.length-(end-start)+emoji.length>input.maxLength){
          toast('글자 수가 꽉 찼어. 조금만 줄여 줘.');return;
        }
        input.setRangeText(emoji,start,end,'end');
        input.dispatchEvent(new Event('input',{bubbles:true}));
        input.focus();
      }
      function openReactionPicker(post,comment,input){
        if(!state.session||state.engagementBusy[post.id]) return;
        var dialog=el('reactionPicker'),grid=el('reactionChoices');
        var id=comment?String(comment.id):'',target=comment||post;
        var mine=!input&&target.reactions&&target.reactions.my;
        var kind=comment?(comment.parentId?'답글':'댓글'):'기록';
        text(el('reactionTitle'),input?'이모티콘 넣기':kind+'에 공감하기');
        text(el('reactionContext'),input?'쓰던 글에 넣고 등록할 때 보낼 수 있어.':
          (target.authorName||'')+' · '+(comment?comment.content:post.title||post.body||'사진 기록'));
        text(el('reactionHelp'),input?'':mine?'같은 반응을 누르면 취소되고 다른 반응을 누르면 바뀌어.':'하나를 고르면 바로 반응을 남겨.');
        grid.replaceChildren();
        reactionOptions.forEach(function(option){
          var emoji=option[0],button=reactionButton('reaction-choice',emoji,function(){
            dialog.close();
            if(input) insertReplyEmoji(input,emoji);
            else toggleReactionAction(post.id,emoji,id);
          });
          var caption=document.createElement('span');caption.textContent=option[1];button.appendChild(caption);
          button.setAttribute('aria-label',option[1]+(input?' 넣기':mine===emoji?' 반응 취소':' 반응'));
          if(!input) button.setAttribute('aria-pressed',String(mine===emoji));
          grid.appendChild(button);
        });
        dialog.showModal();
      }
      function insertButton(post,input){
        var button=reactionButton('insert-emoji','😊',function(){openReactionPicker(post,null,input);});
        button.setAttribute('aria-label','이모티콘 넣기');
        button.setAttribute('aria-haspopup','dialog');
        return button;
      }
      function renderQuickReactions(engagement,post){
        var root=engagement.querySelector('.reaction-row'),reactions=post.reactions||{};
        root.replaceChildren();
        reactionOptions.slice(0,3).forEach(function(option){
          var emoji=option[0],mine=reactions.my===emoji;
          var button=reactionButton('reaction-btn'+(mine?' active':''),emoji,function(){toggleReactionAction(post.id,emoji);});
          button.dataset.emoji=emoji;
          button.setAttribute('aria-label',option[1]+(mine?' 반응 취소':' 반응'));
          button.setAttribute('aria-pressed',String(mine));
          root.appendChild(button);
        });
        var more=reactionButton('reaction-btn reaction-more','＋',function(){openReactionPicker(post);});
        more.setAttribute('aria-label','기록 반응 더 보기');
        more.setAttribute('aria-haspopup','dialog');
        more.setAttribute('aria-pressed',String(!!reactions.my&&!root.querySelector('.active')));
        root.appendChild(more);
        paintPeople(engagement.querySelector('.post-people'),reactions);
        var summary=engagement.querySelector('.thread-reactions');
        summary.replaceChildren();
        var received=[];
        (post.comments||[]).forEach(function(comment){
          if(!comment.mine||comment.deleted) return;
          reactionPeople(comment.reactions).forEach(function(person){
            if(!person.mine) received.push({comment:comment,person:person});
          });
        });
        if(received.length){
          var first=received[0];
          var kind=first.comment.parentId?'답글':'댓글';
          var label=first.person.emoji+' '+(first.person.name||'상대')+' · 내 '+kind+'에 공감'+(received.length>1?' 외 '+(received.length-1)+'개':'');
          summary.appendChild(reactionButton('reaction-jump',label+'  ›',function(){
            revealConversation(post.id,first.comment.id);
          }));
          if(received.length>1){
            var more=document.createElement('details'),labelAll=document.createElement('summary');
            labelAll.textContent='공감 '+received.length+'개 모두 보기';more.appendChild(labelAll);
            received.forEach(function(pair){
              more.appendChild(reactionButton('reaction-jump',pair.person.emoji+' '+pair.comment.content.slice(0,55)+' ›',function(){revealConversation(post.id,pair.comment.id);}));
            });
            summary.appendChild(more);
          }
        }
        summary.hidden=!!state.openComments[post.id]||!received.length;
      }
      function revealConversation(postId,id){
        var card=(state.discussion?el('discussionBody'):el('feed')).querySelector('.post[data-post-id="'+cssEscape(postId)+'"]');
        if(!card) return false;
        var toggle=card.querySelector('.comment-toggle');
        if(toggle.getAttribute('aria-expanded')!=='true') toggle.click();
        var row=card.querySelector('[data-comment-id="'+cssEscape(id)+'"]');
        if(!row){toast('이 댓글은 더 이상 볼 수 없어.');return true;}
        row.tabIndex=-1;row.focus({preventScroll:true});
        row.scrollIntoView({block:'center'});
        return true;
      }
      function followReactionLink(){
        if(!state.session||!state.home||state.homeFromSnapshot||overlayOpen()||feedInputIsActive())return;
        var h=state.pendingConversation||location.hash,args=new URLSearchParams(h.slice(1));
        var postId=h.startsWith('#post-')?h.slice(6):args.get('conversation'),id=args.get('comment')||'';
        if(!postId||![postId,id||'none'].every(function(v){return !Object.prototype.hasOwnProperty.call(Object.prototype,v)&&/^[A-Za-z0-9._:-]{1,128}$/.test(v);}))return;
        state.pendingConversation='';
        if(location.hash)try{history.replaceState(history.state,'',location.pathname+location.search);}catch(e){location.hash='';}
        openDiscussion(postId,id);
      }
      function toggleReactionAction(postId,emoji,commentId){
        if(!state.session||state.engagementBusy[postId]) return;
        var post=findPost(postId),token=state.session.token;
        if(!post) return;
        var target=commentId?(post.comments||[]).find(function(c){return c.id===commentId;}):post;
        if(!target||target.deleted){toast('이 댓글은 더 이상 볼 수 없어.');return;}
        var current=target.reactions&&target.reactions.my;
        var desired=current===emoji?'':emoji;
        var args=[token,postId,desired,uuid()];
        if(commentId) args.push(commentId);
        var card=(state.discussion?el('discussionBody'):el('feed')).querySelector('.post[data-post-id="'+cssEscape(postId)+'"]');
        if(card&&card.querySelector('.comment-edit-input')){toast('댓글 수정을 마치고 공감해 줘.');return;}
        setEngagementBusy(postId,true);
        callApi(commentId?'apiSetCommentReactionV620':'apiSetReactionV280',args,18000)
          .then(unwrap)
          .then(function(data){
            if(!state.session||state.session.token!==token) return;
            setEngagementBusy(postId,false);
            var focused=card&&card.contains(document.activeElement);
            updateEngagement(postId,data);
            if(focused&&card.isConnected){
              var selector=commentId?'[data-comment-id="'+cssEscape(commentId)+'"] .comment-react':'.reaction-btn[data-emoji="'+emoji+'"]';
              var button=card.querySelector(selector)||card.querySelector('.reaction-more');
              if(button) button.focus({preventScroll:true});
            }
            toast(desired?desired+(current?' 반응을 바꿨어.':' 공감을 남겼어.'):'내 반응을 취소했어.');
          })
          .catch(function(error){
            if(!state.session||state.session.token!==token) return;
            setEngagementBusy(postId,false);
            toast('반응을 확인하지 못했어. '+errorMessage(error));
            refreshHome({source:'reaction-recheck',silent:true,force:true});
          });
      }
