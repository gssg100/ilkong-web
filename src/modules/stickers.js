      // The visible, version-independent label travels through normal comment drafts and retries.
      var stickerLabels=['내가 할게','푹 자','고생했어','토닥토닥','출동할게','안아 줘',
        '콩닥콩닥','쑥쑥 자라','기다릴게','만나서 반가워','냠냠','새근새근',
        '백일 축하해','방긋방긋','데굴데굴','첫돌 축하해','짝짝짝','한 걸음씩'];
      function stickerStage(p){
        if(!p||p.valid===false||p.phase!=='BORN'||p.ageDays==null||p.ageDays===''||!isFinite(p.ageDays)||p.ageDays<0)return 0;
        return p.ageDays>=365?3:p.ageDays>=100?2:1;
      }
      function stickerToken(index){return '〔일콩·'+stickerLabels[index]+'〕';}
      function stickerMatches(value){
        var rows=[],re=/〔일콩·([^〔〕\r\n]{1,16})〕/g,m;
        while((m=re.exec(value))){
          var i=stickerLabels.indexOf(m[1]);
          if(i>=0)rows.push({start:m.index,end:re.lastIndex,i:i});
        }
        return rows;
      }
      function stickerText(value){
        var s=String(value||'');
        stickerMatches(s).reverse().forEach(function(row){
          s=s.slice(0,row.start)+'['+stickerLabels[row.i]+']'+s.slice(row.end);
        });
        return s;
      }
      // Activity pages can end in the middle of a known sticker. Keep typed text literal elsewhere.
      function stickerPreview(value,limit){
        var s=String(value||''),i=s.lastIndexOf('〔');
        if(i>=0&&(Array.from(s).length===limit||s.length===limit)){
          var tail=s.slice(i);
          if(stickerLabels.some(function(label,n){return stickerToken(n)!==tail&&stickerToken(n).startsWith(tail);}))s=s.slice(0,i)+'…';
        }
        return stickerText(s);
      }
      function newsPreview(item){
        var s=String(item.preview||'');
        if(!item.commentId)return s;
        // Locally reconciled comment previews may still carry the previous 140-unit limit.
        return stickerPreview(s,item.type==='reaction'?80:s.length===140?140:160);
      }
      function stickerClass(i,flower){
        return 'bean sticker'+i+(i>=6?' baby':flower?' flower':' sprout');
      }
      function stickerMarkup(comment,query){
        var content=String(comment.content||''),pos=0,result='';
        stickerMatches(content).forEach(function(row){
          result+=searchHighlightedHtml(content.slice(pos,row.start),query);
          result+='<span class="reply-sticker"><i aria-hidden="true" class="'+stickerClass(row.i,comment.authorId==='HAKONG')+'"></i><span>'+searchHighlightedHtml(stickerLabels[row.i],query)+'</span></span>';
          pos=row.end;
        });
        return result+searchHighlightedHtml(content.slice(pos),query);
      }
      function stickerIcon(i){
        var icon=document.createElement('i');
        icon.className=stickerClass(i,beanSlot());
        icon.setAttribute('aria-hidden','true');
        return icon;
      }
      function stickerDraft(input){
        var box=input.stickerBox;
        if(!box||isImeComposing(input))return;
        var raw=input.value;
        if(box.raw===raw)return;
        box.raw=raw;box.replaceChildren();
        stickerMatches(raw).forEach(function(row){
          var title=stickerLabels[row.i];
          var remove=reactionButton('sticker-remove','',function(){
            if(input.disabled||!input.isConnected||input.value!==raw||isImeComposing(input))return;
            input.setRangeText('',row.start,row.end,'preserve');
            input.dispatchEvent(new Event('input',{bubbles:true}));
            input.focus();
          });
          remove.setAttribute('aria-label',title+' 스티커 빼기');
          remove.append(stickerIcon(row.i),title+' ×');
          box.appendChild(remove);
        });
      }
      function attachStickerDraft(input,before){
        var box=document.createElement('div');
        box.className='sticker-preview';
        box.setAttribute('aria-label','보내기 전 스티커');
        input.stickerBox=box;before.before(box);
        input.addEventListener('input',function(){stickerDraft(input);});
        input.addEventListener('compositionend',function(){setTimeout(function(){stickerDraft(input);},200);});
        stickerDraft(input);
      }
      function openStickerPicker(post,input){
        var d=el('reactionPicker'),stage=el('beanStage'),grid=el('reactionChoices');
        var owner=state.session.token,target=state.replyTargets[post.id],chosen=0;
        var age=stickerStage(state.home&&state.home.app&&state.home.app.pregnancy),page=age;
        text(el('reactionTitle'),'그림과 이모지');
        text(el('reactionContext'),'');
        stage.replaceChildren();
        var tabs=document.createElement('div'),groups=document.createElement('div');
        tabs.id='stickerTabs';groups.id='stickerStages';
        stage.append(tabs,groups);
        function choose(token){
          if(!d.open||!state.session||state.session.token!==owner)return;
          d.close();
          if(!input.isConnected||input.disabled||state.engagementBusy[post.id]||!input.getClientRects().length||
            input.dataset.postId&&(input.dataset.postId!==post.id||target!==state.replyTargets[post.id]))return;
          insertReplyEmoji(input,token);
        }
        function paint(){
          grid.replaceChildren();
          Array.from(tabs.children).forEach(function(b,i){b.setAttribute('aria-pressed',String(i===chosen));});
          groups.hidden=chosen!==1;
          Array.from(groups.children).forEach(function(b,i){b.setAttribute('aria-pressed',String(i===page));});
          if(chosen===2){
            reactionOptions.forEach(function(o){
              var b=reactionButton('reaction-choice',o[0],function(){choose(o[0]);});
              var label=document.createElement('span');label.textContent=o[1];b.appendChild(label);
              b.setAttribute('aria-label',o[1]+' 넣기');grid.appendChild(b);
            });
          }else{
            var start=chosen?6+3*page:0;
            stickerLabels.slice(start,start+(chosen?3:6)).forEach(function(label,n){
              var i=n+start,b=reactionButton('sticker-choice','',function(){choose(stickerToken(i));});
              b.setAttribute('aria-label',label+' 넣기');
              b.append(stickerIcon(i),label);grid.appendChild(b);
            });
          }
          text(el('reactionHelp'),(chosen===1?'다른 시기도 골라 볼 수 있어. ':'')+
            (input.classList.contains('comment-edit-input')?'선택한 뒤 저장을 눌러 줘.':'고르면 입력창에 담겨. 등록할 때 보내.'));
          d.scrollTop=0;
        }
        ['그림 답장','성장','이모지'].forEach(function(label,i){
          var b=reactionButton('',label,function(){chosen=i;paint();});
          b.id=['stickerTab','growthTab','emojiTab'][i];tabs.appendChild(b);
        });
        ['임신','출생','백일','첫돌'].forEach(function(label,i){
          var b=reactionButton('',label,function(){page=i;paint();});
          b.dataset.stage=String(i);groups.appendChild(b);
        });
        paint();d.showModal();d.scrollTop=0;
      }
