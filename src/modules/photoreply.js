      function paintPhotoReactions(){
        var post=state.viewerPost,busy=!!(post&&state.engagementBusy[post.id]);
        var button=el('photoReact'),mine=post&&post.reactions&&post.reactions.my;
        var index=reactionOptions.findIndex(function(option){return option[0]===mine;});
        var label=mine?'내 공감 · '+(index<0?mine:reactionOptions[index][1]):'이 글에 공감';
        button.replaceChildren();
        if(index>=0)button.appendChild(beanIcon(beanSlot(),index));
        button.append(label);
        button.setAttribute('aria-label',mine?'이 글에 공감 · '+label+' · 변경 또는 취소':label);
        button.setAttribute('aria-pressed',String(!!mine));
        // Keep keyboard focus on the opener while the selected reaction is saving.
        button.setAttribute('aria-disabled',String(busy));
        el('photoSend').disabled=busy;
      }
      function syncPhotoDraft(postId,value){
        var input=el('photoMessage');
        if(input.dataset.postId===postId&&input.value!==value)input.value=value;
        var field=threadRoot().querySelector('.post[data-post-id="'+cssEscape(postId)+'"] .comment-form textarea');
        [field,input].forEach(function(node){
          if(!node||node.dataset.postId!==postId)return;
          if(node.value!==value){node.value=value;if(node!==input)resizeCommentInput(node);}
          var parent=state.replyTargets[postId];
          if(node.replyParent!==parent)renderReplyTarget(postId,node.closest('.comments-panel').querySelector('.reply-target'),node);
          else replyStatus(node);
        });
      }
      function fitPhotoReply(){
        var viewer=el('photoViewer'),v=window.visualViewport;
        if(!viewer.classList.contains('writing'))return;
        viewer.style.setProperty('--photo-height',(v?v.height:window.innerHeight)+'px');
        viewer.style.setProperty('--photo-top',(v?v.offsetTop:0)+'px');
        viewer.classList.toggle('short-view',(v?v.height:window.innerHeight)<420);
      }
      function waitPhoto643(done){
        var target=state.compositionTarget,post=state.viewerPost,sequence=state.viewerSequence;
        if(!target||target.id!=='photoMessage'||!post||target.dataset.postId!==post.id||state.logoutBusy||state.expiring)return false;
        afterInput643(target,'pendingFinish',function(){
          if(state.viewerPost===post&&state.viewerSequence===sequence&&target.dataset.postId===post.id)done();
        });
        (target.editor||target).blur();
        return true;
      }
      function togglePhotoWriting(on){
        var input=el('photoMessage'),box=el('photoViewer'),post=state.viewerPost;
        box.classList.toggle('writing',on);
        el('photoComment').classList.toggle('hidden',!on);
        el('photoWrite').setAttribute('aria-expanded',on?'true':'false');
        text(el('photoWrite'),on?'접기':'댓글 쓰기');
        if(!on){
          input.pendingComment=null;
          input.replyParent=null;
          input.value='';delete input.dataset.postId;
          var quote=el('photoReplyTarget');
          quote.replaceChildren();quote.classList.add('hidden');
          text(el('photoComment').querySelector('.reply-status'),'');
          box.classList.remove('short-view');
          return;
        }
        restoreThread(post);
        input.dataset.postId=post.id;
        input.value=state.commentDrafts[post.id]||'';
        renderReplyTarget(post.id,el('photoReplyTarget'),input);
        fitPhotoReply();(input.editor||input).focus({preventScroll:true});
      }
      function bindPhotoReply(){
        el('photoReact').onclick=function(){
          if(state.viewerPost&&!state.engagementBusy[state.viewerPost.id]&&photoTargetReady())openReactionPicker(state.viewerPost,null,null,true);
        };
        el('photoWrite').onclick=function(){
          if(state.viewerPost&&photoTargetReady()){
            var open=el('photoComment').classList.contains('hidden');
            if(!open&&state.compositionTarget&&waitPhoto643(function(){togglePhotoWriting(false);}))return;
            togglePhotoWriting(open);
          }
        };
        var input=el('photoMessage'),form=input.closest('.comment-form');
        input.after(insertButton(null,input));
        attachStickerDraft(input,form);
        input.addEventListener('input',function(){
          if(!input.dataset.postId)return;
          rememberCommentDraft(input);syncPhotoDraft(input.dataset.postId,input.value);
        });
        el('photoSend').onclick=function(){
          var post=state.viewerPost;
          if(!post||input.dataset.postId!==post.id)return;
          submitCommentWhenReady(input,post.id,function(){
            if(state.viewerPost===post&&input.dataset.postId===post.id&&photoTargetReady())addCommentAction(post.id,input.value,input);
          });
        };
        window.addEventListener('resize',fitPhotoReply);
        if(window.visualViewport){
          window.visualViewport.addEventListener('resize',fitPhotoReply);
          window.visualViewport.addEventListener('scroll',fitPhotoReply);
        }
      }
