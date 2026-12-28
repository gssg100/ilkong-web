      var reactionOptions=[
        ['🫶','고마워'],['😂','웃겨'],['🥹','감동이야'],
        ['❤️','사랑해'],['🤗','안아줄게'],['💪','힘내']
      ];
      function reactionOwner(person){
        return person.mine?'내 반응':(String(person.name||'').trim()||'상대')+'의 반응';
      }
      function reactionQuote(emoji){
        var option=reactionOptions.find(function(o){return o[0]===emoji;});
        return option?'“'+option[1]+'”':emoji;
      }
      function reactionActionLabel(emoji,selected){
        return reactionQuote(emoji)+(selected?' 공감 취소하기':'로 공감하기');
      }
      function newsReactionTitle(item){
        if(item.type!=='reaction')return item.title;
        var match=/^([^ ]+) 내 (기록|댓글|답글)에 공감$/.exec(item.title);
        if(!match||!reactionOptions.some(function(o){return o[0]===match[1];}))return item.title;
        return '내 '+match[2]+'에 남긴 반응 '+reactionQuote(match[1]);
      }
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
      // Slot 0 always belongs to the sprout, even when the flower opens the same post.
      var beanTitles=[
        ['두 손 모아 고마워','덕분에 웃었어','고마워서 뭉클','고맙고 사랑해','고마워, 꼬옥','함께라서 든든해'],
        ['둘이 빵 터졌어','웃다가 눈물이 쏙','웃는 모습도 사랑해','방긋, 와락','웃으며 으쌰'],
        ['둘 다 뭉클','마음이 몽글몽글','울컥할 땐 꼬옥','토닥토닥, 힘내'],
        ['둘이 만든 하트','사랑을 담아 꼬옥','사랑으로 충전'],
        ['서로 꼬옥','안아 주면 힘이 나'],
        ['같이 힘내자']
      ];
      function beanSlot(){return currentUserId()==='HAKONG'?1:0;}
      function beanIcon(slot,index){
        var icon=document.createElement('i');
        icon.className='bean '+(slot?'flower':'sprout')+index;
        icon.setAttribute('aria-hidden','true');
        return icon;
      }
      function beanScene(reactions){
        var people=reactionPeople(reactions),mine=beanSlot(),slots=[null,null];
        for(var person of people){
          var slot=person.mine?mine:1-mine;
          var index=reactionOptions.findIndex(function(o){return o[0]===person.emoji;});
          if(index<0||slots[slot])return null;
          slots[slot]={slot:slot,index:index,owner:reactionOwner(person),quote:reactionQuote(person.emoji)};
        }
        var beans=slots.filter(Boolean);
        if(!beans.length)return null;
        if(beans.length===1)return {beans:beans,kind:'solo',title:''};
        var x=Math.min(slots[0].index,slots[1].index),y=Math.max(slots[0].index,slots[1].index);
        var kind=x===3&&y===3?'love whole':x===4||y===4?'love hug':x===3||y===3?'love':'shine';
        return {beans:beans,kind:kind+(slots[0].index===4?' left-hug':'')+(slots[1].index===4?' right-hug':''),title:beanTitles[x][y-x]};
      }
      function drawBeans(root,scene){
        var art=document.createElement('span'),words=document.createElement('span');
        art.className='bean-pair '+scene.kind;
        words.className='bean-words';
        scene.beans.forEach(function(b){art.appendChild(beanIcon(b.slot,b.index));});
        if(scene.title){
          var title=document.createElement('b');
          title.textContent=scene.title;
          words.appendChild(title);
        }
        scene.beans.forEach(function(b){
          var line=document.createElement('span'),owner=document.createElement('span'),quote=document.createElement('strong');
          line.className='bean-line';
          owner.textContent=b.owner+' ';
          quote.textContent=b.quote;
          line.append(owner,quote);
          words.appendChild(line);
        });
        root.append(art,words);
      }
      function paintPeople(root,reactions,post,comment){
        root.replaceChildren();
        var scene=beanScene(reactions);
        if(scene){
          var badge=post?reactionButton('bean-scene','',function(){openReactionPicker(post,comment);}):document.createElement('span');
          badge.className='bean-scene';
          drawBeans(badge,scene);
          if(post){
            badge.setAttribute('aria-haspopup','dialog');
            badge.setAttribute('aria-label',(scene.title?scene.title+' · ':'')+scene.beans.map(function(b){return b.owner+' '+b.quote;}).join(', ')+' · 공감 크게 보기');
          }
          root.appendChild(badge);
          return;
        }
        // Unknown icons from another version retain the original text presentation.
        reactionPeople(reactions).forEach(function(person){
          var label=document.createElement('span');
          label.className='reaction-person'+(person.mine?' mine':'');
          label.textContent=reactionOwner(person)+' '+reactionQuote(person.emoji);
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
        if(input)return openStickerPicker(post,input);
        var dialog=el('reactionPicker'),grid=el('reactionChoices');
        var id=comment?String(comment.id):'',target=comment||post;
        var mine=target.reactions&&target.reactions.my;
        var owner=state.session.token,slot=beanSlot(),stage=el('beanStage');
        stage.replaceChildren();
        var scene=beanScene(target.reactions);
        if(scene)drawBeans(stage,scene);
        var kind=comment?(comment.parentId?'답글':'댓글'):'기록';
        text(el('reactionTitle'),scene&&scene.title?'짝꿍 공감':kind+'에 공감하기');
        text(el('reactionContext'),(target.authorName?target.authorName+' · ':'')+(comment?stickerText(comment.content):post.title||post.body||'사진 기록'));
        text(el('reactionHelp'),mine?'다른 표정을 누르면 바뀌고, 같은 표정을 다시 누르면 내 반응만 취소돼.':'표정을 고르면 바로 공감해. 둘이 공감하면 짝꿍 장면이 완성돼.');
        var tag=document.createElement('div');
        tag.className='bean-tag';
        tag.textContent=(slot?'꽃콩':'새싹콩')+'으로 공감하기';
        stage.appendChild(tag);
        grid.replaceChildren();
        reactionOptions.forEach(function(option,index){
          var emoji=option[0],button=reactionButton('reaction-choice','',function(){
            if(!dialog.open||!state.session||state.session.token!==owner)return;
            dialog.close();
            toggleReactionAction(post.id,emoji,id);
          });
          button.appendChild(beanIcon(slot,index));
          var caption=document.createElement('span');caption.textContent=option[1];button.appendChild(caption);
          button.setAttribute('aria-label',reactionActionLabel(emoji,mine===emoji));
          button.setAttribute('aria-pressed',String(mine===emoji));
          grid.appendChild(button);
        });
        dialog.showModal();dialog.scrollTop=0;
      }
      function insertButton(post,input){
        var button=reactionButton('insert-emoji','스티커',function(){
          var target=post||state.viewerPost;
          if(target&&(post||input.dataset.postId===target.id&&photoTargetReady()))openReactionPicker(target,null,input);
        });
        button.prepend(stickerIcon(3));
        button.setAttribute('aria-label','스티커와 이모티콘 넣기');
        button.setAttribute('aria-haspopup','dialog');
        return button;
      }
      function renderQuickReactions(engagement,post){
        var root=engagement.querySelector('.reaction-row'),reactions=post.reactions||{};
        root.replaceChildren();
        reactionOptions.slice(0,3).forEach(function(option,index){
          var emoji=option[0],mine=reactions.my===emoji;
          var button=reactionButton('reaction-btn'+(mine?' active':''),'',function(){toggleReactionAction(post.id,emoji);});
          button.appendChild(beanIcon(beanSlot(),index));
          button.title=reactionActionLabel(emoji,mine);
          button.dataset.emoji=emoji;
          button.setAttribute('aria-label',button.title);
          button.setAttribute('aria-pressed',String(mine));
          root.appendChild(button);
        });
        var more=reactionButton('reaction-btn reaction-more','더보기',function(){openReactionPicker(post);});
        more.setAttribute('aria-label','공감할 표정 더 보기');
        more.setAttribute('aria-haspopup','dialog');
        more.setAttribute('aria-pressed',String(!!reactions.my&&!root.querySelector('.active')));
        root.appendChild(more);
        paintPeople(engagement.querySelector('.post-people'),reactions,post);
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
          var label=reactionOwner(first.person)+' '+reactionQuote(first.person.emoji)+' · 내 '+kind+' 보기';
          summary.appendChild(reactionButton('reaction-jump',label+'  ›',function(){
            revealConversation(post.id,first.comment.id);
          }));
          if(received.length>1){
            var more=document.createElement('details'),labelAll=document.createElement('summary');
            labelAll.textContent='받은 공감 '+received.length+'개 모두 보기';more.appendChild(labelAll);
            received.forEach(function(pair){
              more.appendChild(reactionButton('reaction-jump',reactionQuote(pair.person.emoji)+' · '+(pair.comment.parentId?'내 답글':'내 댓글')+' “'+previewText(stickerText(pair.comment.content),55)+'” ›',function(){revealConversation(post.id,pair.comment.id);}));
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
            if(desired&&card&&card.isConnected){
              var targetRow=commentId?card.querySelector('[data-comment-id="'+cssEscape(commentId)+'"]'):card;
              var pair=targetRow&&targetRow.querySelector(commentId?'.bean-pair':'.post-people .bean-pair');
              if(pair)pair.classList.add('bean-join');
            }
            if(focused&&card.isConnected){
              var selector=commentId?'[data-comment-id="'+cssEscape(commentId)+'"] .comment-react':'.reaction-btn[data-emoji="'+emoji+'"]';
              var button=card.querySelector(selector)||card.querySelector('.reaction-more');
              if(button) button.focus({preventScroll:true});
            }
            toast(desired?(current?'내 반응을 '+reactionQuote(desired)+'로 바꿨어.':reactionQuote(desired)+'로 공감했어.'):'내 반응을 취소했어.');
          })
          .catch(function(error){
            if(!state.session||state.session.token!==token) return;
            setEngagementBusy(postId,false);
            toast('반응을 확인하지 못했어. '+errorMessage(error));
            refreshHome({source:'reaction-recheck',silent:true,force:true});
          });
      }
