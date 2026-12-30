      // The visible, version-independent label travels through normal comment drafts and retries.
      var stickerLabels=['내가 할게','푹 자','고생했어','토닥토닥','출동할게','안아 줘',
        '콩닥콩닥','쑥쑥 자라','기다릴게','만나서 반가워','냠냠','새근새근',
        '백일 축하해','방긋방긋','데굴데굴','첫돌 축하해','짝짝짝','한 걸음씩'];
      // 첫돌은 달력 기준. 평년에 없는 2월 29일과 날짜 없는 구버전은 기존 365일을 유지한다.
      function firstBirthdayDays636(p){
        var date=String(p.birthDate||'');
        if(!date)return 365;
        return calendarDay((Number(date.slice(0,4))+1)+date.slice(4))-calendarDay(date)||365;
      }
      function stickerStage(p){
        if(!p||p.valid===false||p.phase!=='BORN'||p.ageDays==null||p.ageDays===''||!isFinite(p.ageDays)||p.ageDays<0)return 0;
        return p.ageDays>=firstBirthdayDays636(p)?3:p.ageDays>=100?2:1;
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
      // The server stores a token or a literal bracketed name. Both contain the label.
      function stickerCandidate635(query){
        if(!query||!query.includes('['))return '';
        return stickerLabels.find(function(name){return query.includes('['+name+']');})||'';
      }
      // Clip display strings only. Both edges exclude a partial sticker or grapheme.
      var previewSegmenter;
      function previewText(value,end,start){
        var s=String(value||'');
        start=start||0;
        if(!start&&end>=s.length)return s;
        function edge(n,right){
          if(n<=0||n>=s.length)return n;
          var a=s.lastIndexOf('[',n-1),b;
          if(a>=0&&n-a<18&&(b=s.indexOf(']',n))>=0&&b-a<18&&stickerLabels.includes(s.slice(a+1,b)))n=right?b+1:a;
          if(n<=0||n>=s.length)return n;
          if(typeof Intl!=='undefined'&&Intl.Segmenter){
            if(!previewSegmenter)previewSegmenter=new Intl.Segmenter('ko');
            var part=previewSegmenter.segment(s).containing(n);
            return part.index===n?n:part.index+(right?part.segment.length:0);
          }
          // Older WebViews still keep paired flags, skin tones and joined families together.
          var re=/(?:\p{Regional_Indicator}{2}|.)(?:[\p{M}\p{Emoji_Modifier}]|\u200d.)*/gsu,m;
          while((m=re.exec(s))&&re.lastIndex<n){}
          return !m||re.lastIndex===n?n:right?re.lastIndex:m.index;
        }
        var a=edge(start,true),b=edge(end,false);
        return (a?'…':'')+s.slice(a,b)+(b<s.length?'…':'');
      }
      // Activity pages can end in the middle of a known sticker. Keep typed text literal elsewhere.
      function stickerPreview(value,limit){
        var s=String(value||''),i=s.lastIndexOf('〔');
        if(i>=0&&(Array.from(s).length===limit||s.length===limit)){
          var tail=s.slice(i);
          if(stickerLabels.some(function(label,n){return stickerToken(n)!==tail&&stickerToken(n).startsWith(tail);}))s=s.slice(0,i)+'…';
        }
        return previewText(stickerText(s),limit);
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
        // Match on the same display string as search results, even across a sticker boundary.
        var spans=query?searchSpans(stickerText(content),query):[],offset=0;
        function paint(s,icon){
          var start=offset;
          offset+=s.length+(icon?2:0);
          return searchHighlightedHtml(s,query,spans,start,icon);
        }
        stickerMatches(content).forEach(function(row){
          result+=paint(content.slice(pos,row.start));
          result+='<span class="reply-sticker"><i aria-hidden="true" class="'+stickerClass(row.i,comment.authorId==='HAKONG')+'"></i><span>'+paint(stickerLabels[row.i],true)+'</span></span>';
          pos=row.end;
        });
        return result+paint(content.slice(pos));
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
        var editing=input.classList.contains('comment-edit-input');
        var reply=editing?input.closest('.comment-item').classList.contains('reply'):!!target;
        text(el('reactionTitle'),(reply?'답글':'댓글')+'에 그림 넣기');
        text(el('reactionContext'),'');
        text(el('reactionHelp'),editing?'저장할 때 반영돼요.':'입력칸에 담고 등록할 때 보내요.');
        stage.replaceChildren();
        var tabs=document.createElement('div'),groups=document.createElement('div');
        tabs.id='stickerTabs';groups.id='stickerStages';
        stage.append(tabs,groups);
        function choose(token){
          if(!d.open||!stage.contains(tabs)||!state.session||state.session.token!==owner)return;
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
            var names=['두 손 하트','웃는 얼굴','울먹이는 얼굴','하트','포옹','힘'];
            reactionOptions.forEach(function(o,i){
              var b=reactionButton('emoji-choice',o[0],function(){choose(o[0]);});
              b.setAttribute('aria-label',names[i]+' 넣기');grid.appendChild(b);
            });
          }else{
            var start=chosen?6+3*page:0;
            stickerLabels.slice(start,start+(chosen?3:6)).forEach(function(label,n){
              var i=n+start,b=reactionButton('sticker-choice','',function(){choose(stickerToken(i));});
              b.setAttribute('aria-label',label+' 넣기');
              b.append(stickerIcon(i),label);grid.appendChild(b);
            });
          }
          d.scrollTop=0;
        }
        ['그림','성장','이모지'].forEach(function(label,i){
          var b=reactionButton('',label,function(){chosen=i;paint();});
          b.id=['stickerTab','growthTab','emojiTab'][i];tabs.appendChild(b);
        });
        ['임신','출생','백일','첫돌'].forEach(function(label,i){
          var b=reactionButton('',label,function(){page=i;paint();});
          b.dataset.stage=String(i);groups.appendChild(b);
        });
        paint();d.showModal();d.scrollTop=0;
      }
