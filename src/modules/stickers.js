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
      // 구버전에서도 이름은 읽히고, 예전에 직접 적은 [이름]은 그림으로 바뀌지 않는다.
      function postStickerToken(i){return '\u2063['+stickerLabels[i]+']\u2063';}
      function postStickerMatches(value){return stickerRows(value,/\u2063\[([^\[\]\r\n]{1,16})\]\u2063/g);}
      function stickerMatches(value){return stickerRows(value,/〔일콩·([^〔〕\r\n]{1,16})〕/g);}
      function stickerRows(value,re){
        var rows=[],m;
        while((m=re.exec(value))){
          var i=stickerLabels.indexOf(m[1]);
          if(i>=0)rows.push({start:m.index,end:re.lastIndex,i:i});
        }
        return rows;
      }
      function stickerText(value,isPost){
        var s=String(value||''),plain='',pos=0;
        (isPost?postStickerMatches:stickerMatches)(s).forEach(function(row){
          plain+=s.slice(pos,row.start)+'['+stickerLabels[row.i]+']';
          pos=row.end;
        });
        return plain+s.slice(pos);
      }
      // The server stores a token or a literal bracketed name. Both contain the label.
      function stickerCandidate635(query){
        if(!query||!/\[|\]/.test(query))return '';
        var label=stickerLabels.find(function(name){return query.includes('['+name+']');});
        if(label)return label;
        // A phrase may start or stop halfway through a label. Recheck the visible phrase on each page.
        var a=query.indexOf(']'),b=query.lastIndexOf('[');
        if(a>=0&&a<query.length-1&&stickerLabels.some(function(name){return name.endsWith(query.slice(0,a));}))return query.slice(0,a)||']';
        if(b>0&&stickerLabels.some(function(name){return name.startsWith(query.slice(b+1));}))return query.slice(b+1)||'[';
        return '';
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
      function stickerPreview(value,limit,isPost){
        var s=String(value||''),i=s.lastIndexOf(isPost?'\u2063[':'〔');
        if(i>=0&&(Array.from(s).length===limit||s.length===limit)){
          var tail=s.slice(i),token=isPost?postStickerToken:stickerToken;
          if(stickerLabels.some(function(label,n){return token(n)!==tail&&token(n).startsWith(tail);}))s=s.slice(0,i)+'…';
        }
        return previewText(stickerText(s,isPost),limit);
      }
      function newsPreview(item){
        var s=String(item.preview||'');
        if(!item.commentId)return (item.type==='post'||item.type==='reaction')&&s.includes('\u2063[')?stickerPreview(s,item.type==='reaction'?80:140,true):s;
        // Locally reconciled comment previews may still carry the previous 140-unit limit.
        return stickerPreview(s,item.type==='reaction'?80:s.length===140?140:160);
      }
      function stickerClass(i,flower){
        return 'bean sticker'+i+(i>=6?' baby':flower?' flower':' sprout');
      }
      function stickerMarkup(item,query,isPost){
        var content=String((isPost?item.body:item.content)||'');
        var rows=(isPost?postStickerMatches:stickerMatches)(content);
        if(!rows.length)return searchHighlightedHtml(content,query);
        // Search and editing keep the original reading order, including each [name].
        var spans=query?searchSpans(stickerText(content,isPost),query):[];
        var parts=[],art='',pos=0,offset=0;
        function addText(end){
          var s=content.slice(pos,end),last=parts[parts.length-1];
          offset+=s.length;
          // Skip the separator left by a leading drawing, a doubled space or a drawing-only line.
          if(!last){
            if(!s.trim())return;
            if(pos)s=s.trimStart();
          }
          else if(/\n[ \t]*$/.test(last.text))s=s.replace(/^[ \t]*(?:\r?\n)?/,'');
          else if(/[ \t]$/.test(last.text))s=s.replace(/^[ \t]+/,'');
          if(s)parts.push({text:s,start:offset-s.length});
        }
        rows.forEach(function(row){
          addText(row.start);
          var label=stickerLabels[row.i];
          art+='<span class="reply-sticker"><i aria-hidden="true" class="'+stickerClass(row.i,item.authorId==='HAKONG')+'"></i><span>'+searchHighlightedHtml(label,query,spans,offset,true)+'</span></span>';
          offset+=label.length+2;
          pos=row.end;
        });
        addText(content.length);
        while(parts.length&&!parts[parts.length-1].text.trim())parts.pop();
        if(parts.length&&!content.slice(pos).trim()){
          var tail=parts[parts.length-1];
          tail.text=tail.text.trimEnd();
        }
        var body=parts.map(function(part){
          return searchHighlightedHtml(part.text,query,spans,part.start);
        }).join('');
        return body+'<span class="sticker-group"'+(rows.length>2?' data-many':'')+'>'+art+'</span>';
      }
      function stickerIcon(i){
        var icon=document.createElement('i');
        icon.className=stickerClass(i,beanSlot());
        icon.setAttribute('aria-hidden','true');
        return icon;
      }
      function openStickerPicker(post,input){
        var d=el('reactionPicker'),stage=el('beanStage'),grid=el('reactionChoices');
        var owner=state.session.token,target=state.replyTargets[post.id],chosen=0;
        var age=stickerStage(state.home&&state.home.app&&state.home.app.pregnancy),page=age;
        var body=input.id==='postBody',editing=input.classList.contains('comment-edit-input'),scope=input.stickerScope;
        var reply=editing?input.closest('.comment-item').classList.contains('reply'):!!target;
        text(el('reactionTitle'),body?'글에 그림 넣기':(reply?'답글':'댓글')+'에 그림 넣기');
        text(el('reactionContext'),'');
        stage.replaceChildren();
        var tabs=document.createElement('div'),groups=document.createElement('div');
        tabs.id='stickerTabs';groups.id='stickerStages';
        stage.append(tabs,groups);
        function choose(token){
          if(!d.open||!stage.contains(tabs)||!state.session||state.session.token!==owner)return;
          d.close();
          if(!input.isConnected||input.disabled||state.engagementBusy[post.id]||!(input.editor||input).getClientRects().length||
          input.stickerScope!==scope||body&&(state.saving||composerDraftLocked())||
            input.dataset.postId&&(input.dataset.postId!==post.id||target!==state.replyTargets[post.id]))return;
          if(state.compositionTarget===input&&input.drawText){input.drawText(token);return;}
          insertReplyEmoji(input,token);
        }
        function paint(){
          var action=body||editing?'저장':'등록';
          text(el('reactionHelp'),chosen===2?action+'하면 이모지는 글 안에 보여요.':action+'하면 스티커는 글 아래에 크게 보여요.');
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
              var i=n+start,b=reactionButton('sticker-choice','',function(){choose(body?postStickerToken(i):stickerToken(i));});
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
