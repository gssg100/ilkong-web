      function paintPhotoReactions(){
        var post=state.viewerPost,busy=!!(post&&state.engagementBusy[post.id]);
        el('photoActions').querySelectorAll('[data-mood]').forEach(function(button){
          var index=reactionOptions.findIndex(function(option){return option[0]===button.dataset.mood;});
          var selected=!!(post&&post.reactions&&post.reactions.my===button.dataset.mood);
          if(index>=0){
            button.replaceChildren(beanIcon(beanSlot(),index));
            button.title=reactionActionLabel(button.dataset.mood,selected);
            button.setAttribute('aria-label',button.title);
          }
          button.disabled=busy;
          button.setAttribute('aria-pressed',String(selected));
        });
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
      function togglePhotoWriting(on){
        var input=el('photoMessage'),box=el('photoViewer'),post=state.viewerPost;
        box.classList.toggle('writing',on);
        el('photoComment').classList.toggle('hidden',!on);
        el('photoWrite').setAttribute('aria-expanded',on?'true':'false');
        text(el('photoWrite'),on?'접기':'한마디');
        if(!on){
          input.pendingComment=null;
          input.replyParent=null;
          input.value='';delete input.dataset.postId;
          var quote=el('photoReplyTarget');
          quote.replaceChildren();quote.classList.add('hidden');
          if(input.stickerBox){input.stickerBox.replaceChildren();input.stickerBox.raw='';}
          text(el('photoComment').querySelector('.reply-status'),'');
          box.classList.remove('short-view');
          return;
        }
        restoreThread(post);
        input.dataset.postId=post.id;
        input.value=state.commentDrafts[post.id]||'';
        renderReplyTarget(post.id,el('photoReplyTarget'),input);
        fitPhotoReply();input.focus({preventScroll:true});
      }
      function bindPhotoReply(){
        el('photoActions').querySelectorAll('[data-mood]').forEach(function(button){
          button.onclick=function(){if(state.viewerPost&&photoTargetReady())toggleReactionAction(state.viewerPost.id,button.dataset.mood);};
        });
        el('photoWrite').onclick=function(){
          if(state.viewerPost&&photoTargetReady())togglePhotoWriting(el('photoComment').classList.contains('hidden'));
        };
        var input=el('photoMessage'),form=input.closest('.comment-form');
        form.prepend(insertButton(null,input));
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
