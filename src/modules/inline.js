      function bindPostStickers(){
        var input=el('postBody'),button=insertButton({id:''},input),head=input.previousElementSibling;
        button.id='postDraw';
        head.append(button);
        head.firstElementChild.onclick=function(e){if(input.editor){e.preventDefault();input.editor.focus();}};
        attachStickerDraft(input,head);
        document.addEventListener('selectionchange',function(){
          var box=document.activeElement;
          if(box&&box.stickerSource)box.remember();
        });
      }
      // Offsets in the plain draft are UTF-16. A drawing is always a single DOM child.
      // Some mobile input methods leave a styled span or a block for the next line.
      function inlineBreak(node){return node.previousSibling&&/^(DIV|P)$/.test(node.tagName)?'\n':'';}
      function inlineValue(node){
        if(node.stickerRaw||node.nodeType===3)return node.stickerRaw||node.textContent;
        if(node.tagName==='BR')return node.nextSibling?'\n':'';
        return inlineBreak(node)+Array.from(node.childNodes,inlineValue).join('');
      }
      function inlineOffset(box,node,offset){
        var count=0;
        for(var child=box.firstChild;child;child=child.nextSibling){
          if(node===box&&offset--===0)break;
          if(child===node||child.contains(node)){
            if(child.stickerRaw)return count;
            if(child.nodeType===3)return count+offset;
            return count+inlineBreak(child).length+inlineOffset(child,node,offset);
          }
          count+=inlineValue(child).length;
        }
        return count;
      }
      function inlinePoint(box,pos){
        var n=0;
        for(var child=box.firstChild;child;child=child.nextSibling){
          var size=inlineValue(child).length;
          if(pos<=size&&child.nodeType===3)return [child,pos];
          if(pos<size)return [box,n];
          pos-=size;n++;
        }
        return [box,n];
      }
      function stickerDraft(input){
        if(!isImeComposing(input)&&input.stickerBox.raw!==input.value)input.stickerBox.paint();
      }
      function attachStickerDraft(input,tools,submit){
        var body=input.id==='postBody',matches=body?postStickerMatches:stickerMatches;
        var box=document.createElement('div'),history=[],changing=false,marked=false;
        box.className='sticker-editor sticker-preview';
        box.contentEditable='true';
        box.setAttribute('role','textbox');
        box.setAttribute('aria-multiline','true');
        box.setAttribute('aria-label',input.getAttribute('aria-label')||'오늘의 기록');
        box.stickerSource=input;
        input.stickerBox=box;
        input.before(box);
        var undo=reactionButton('sticker-undo','↶',restore);
        undo.title='되돌리기';
        undo.setAttribute('aria-label','되돌리기');
        (tools===input?input.nextElementSibling:tools).querySelector('.insert-emoji').after(undo);
        function locked(){return input.disabled||input.readOnly||!input.isConnected||!state.session||state.logoutBusy||state.expiring;}
        function reset(){history=[];marked=false;nativeBefore=null;undo.hidden=true;input.stickerScope={};}
        function save(previous){
          history.push(previous||[input.value,input.selectionStart,input.selectionEnd]);
          if(history.length>32)history.shift();
          undo.hidden=false;
        }
        // A native textarea takes over when the last drawing is removed.
        var nativeBefore;
        function rememberTyping(){
          if(input.editor||!history.length||box.raw===input.value)return;
          save(nativeBefore||[box.raw,box.raw.length,box.raw.length]);nativeBefore=null;
        }
        input.addEventListener('beforeinput',function(e){
          if(input.editor||changing||!history.length)return;
          if(e.inputType==='historyUndo'&&!isImeComposing(input)){e.preventDefault();restore();return;}
          if(box.raw===input.value)nativeBefore=[input.value,input.selectionStart,input.selectionEnd];
        });
        // External assignments (new draft, switched reply, saved or signed out) end the undo scope.
        var value=Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype,'value');
        Object.defineProperty(input,'value',{configurable:true,get:value.get,set:function(s){
          value.set.call(input,s);
          reset();paint();
        }});
        function focus(){
          (input.editor||input).focus();
          if(!input.editor)return;
          var a=inlinePoint(box,input.selectionStart),b=inlinePoint(box,input.selectionEnd);
          document.getSelection().setBaseAndExtent(a[0],a[1],b[0],b[1]);
          var rect=document.getSelection().getRangeAt(0).getBoundingClientRect(),bounds=box.getBoundingClientRect();
          if(rect.height)box.scrollTop+=Math.min(0,rect.top-bounds.top-6)+Math.max(0,rect.bottom-bounds.bottom+6);
          else if(input.selectionEnd===input.value.length)box.scrollTop=box.scrollHeight;
        }
        function paint(){
          var raw=input.value,rows=matches(raw),at=0;
          box.raw=raw;
          // Native typing and IME commits normally change only the text beside the chips.
          if(rows.length&&input.editor){
            var nodes=Array.from(box.childNodes),n=0;
            if(nodes.every(function(node){
              if(node.nodeType===3)return true;
              var r=rows[n++];
              return r&&node.stickerRaw===raw.slice(r.start,r.end);
            })&&n===rows.length&&nodes.map(inlineValue).join('')===raw)return;
          }
          input.editor=null;box.replaceChildren();
          box.hidden=!rows.length;input.hidden=!box.hidden;
          input.editor=box.hidden?null:box;
          if(box.hidden)return;
          rows.forEach(function(row){
            if(row.start>at)box.append(raw.slice(at,row.start));
            var title=stickerLabels[row.i],chip=reactionButton('sticker-remove','',function(){
              if(!box.contains(chip))return;
              var i=Array.from(box.querySelectorAll('.sticker-remove')).indexOf(chip);
              function remove(){
                var current=matches(input.value)[i];
                if(current&&input.value.slice(current.start,current.end)===chip.stickerRaw)replace('',current.start,current.end);
              }
              if(!defer(remove))remove();
            });
            chip.contentEditable='false';
            chip.stickerRaw=raw.slice(row.start,row.end);
            chip.setAttribute('aria-label',title+' 스티커 빼기');
            chip.append(stickerIcon(row.i),title+' ×');
            box.append(chip);
            at=row.end;
          });
          if(at<raw.length)box.append(raw.slice(at));
        }
        box.paint=paint;
        function notify(){
          changing=true;
          try{input.dispatchEvent(new Event('input',{bubbles:true}));}finally{changing=false;}
        }
        function apply(raw,a,b){
          value.set.call(input,raw);paint();
          input.setSelectionRange(a,b);notify();focus();
        }
        function restore(){
          if(locked()||isImeComposing(input)||!history.length)return;
          var last=history.pop();
          undo.hidden=!history.length;
          apply(last[0],last[1],last[2]);
        }
        function defer(fn){
          if(!isImeComposing(input))return false;
          var scope=input.stickerScope;
          afterInput643(input,'pendingDraw',function(){
            if(input.stickerScope===scope&&!locked())fn();
          });
          return true;
        }
        function replace(s,a,b){
          if(locked()||defer(function(){replace(s,a,b);}))return;
          if(a==null){a=input.selectionStart;b=input.selectionEnd;}
          var raw=input.value.slice(0,a)+s+input.value.slice(b);
          if(raw.length>input.maxLength){toast('글자 수가 꽉 찼어. 조금만 줄여 줘.');return;}
          if(raw!==input.value)save();
          apply(raw,a+s.length,a+s.length);
        }
        input.drawText=replace;
        function remember(){
          var sel=document.getSelection();
          if(box.hidden||!input.editor||!sel.rangeCount||!box.contains(sel.anchorNode)||!box.contains(sel.focusNode))return;
          var r=sel.getRangeAt(0);
          input.setSelectionRange(inlineOffset(box,r.startContainer,r.startOffset),inlineOffset(box,r.endContainer,r.endOffset));
        }
        box.remember=remember;
        function key(e){
          if(isImeComposing(input)||e.isComposing||e.keyCode===229)return;
          if((e.ctrlKey||e.metaKey)&&!e.shiftKey&&e.key.toLowerCase()==='z'&&history.length){e.preventDefault();restore();}
          if(e.target===box&&submit&&hasFinePointer()&&e.key==='Enter'&&!e.shiftKey){e.preventDefault();submit();}
        }
        input.addEventListener('keydown',key);
        box.addEventListener('keydown',key);
        box.addEventListener('blur',remember);
        box.addEventListener('focus',function(){if(!body)keepReplyVisible();});
        box.addEventListener('mousedown',function(e){if(e.target.closest('.sticker-remove'))e.preventDefault();});
        box.addEventListener('drop',function(e){e.preventDefault();});
        box.addEventListener('dragstart',function(e){e.preventDefault();});
        var clipType='application/x-ilkong-drawing';
        function paste(e){
          var data=e.clipboardData,s=data&&data.getData('text/plain'),raw=data&&data.getData(clipType);
          if(!s)return;
          var converted='';
          if(raw&&raw.length<30000){
            var post=raw.charAt(0)==='p',part=raw.slice(1),start=0;
            var rows=(post?postStickerMatches:stickerMatches)(part);
            if(rows.length&&stickerText(part,post)===s){
              rows.forEach(function(row){
                converted+=part.slice(start,row.start)+(body?postStickerToken:stickerToken)(row.i);
                start=row.end;
              });
              converted+=part.slice(start);
            }
          }
          if(e.target===input&&!converted)return;
          e.preventDefault();remember();
          replace((converted||s).replace(/\r\n?/g,'\n'));
        }
        box.addEventListener('paste',paste);
        input.addEventListener('paste',paste);
        function copy(e){
          e.preventDefault();remember();
          if(!e.clipboardData||input.selectionStart===input.selectionEnd)return;
          var selected=input.value.slice(input.selectionStart,input.selectionEnd);
          e.clipboardData.setData('text/plain',stickerText(selected,body));
          if(matches(selected).length){
            try{e.clipboardData.setData(clipType,(body?'p':'c')+selected);}catch(error){}
          }
          if(e.type==='cut')replace('');
        }
        box.addEventListener('cut',copy);
        box.addEventListener('copy',copy);
        box.addEventListener('beforeinput',function(e){
          if(locked()){e.preventDefault();return;}
          if(e.isComposing||isImeComposing(input))return;
          remember();
          var type=e.inputType,a=input.selectionStart,b=input.selectionEnd;
          if(type==='insertText'&&e.data==null||type==='insertReplacementText')return;
          if(type.startsWith('delete')&&a===b){
            var row=matches(input.value).find(function(r){return type.endsWith('Backward')?r.end===a:r.start===a;});
            if(!row&&/^(deleteContentBackward|deleteContentForward)$/.test(type))return;
            if(row){a=row.start;b=row.end;}
            else return;
          }
          e.preventDefault();
          if(type==='insertText')replace(e.data);
          else if(type==='insertParagraph'||type==='insertLineBreak')replace('\n');
          else if(type.startsWith('delete'))replace('',a,b);
          else if(type==='historyUndo')restore();
        });
        // Let the platform own marked text until its final input. Never serialize HTML.
        function sync(){
          if(!input.editor)return;
          var s=Array.from(box.childNodes,inlineValue).join('');
          if(s===input.value)return;
          if(locked()||s.length>input.maxLength){
            if(!isImeComposing(input)){var active=document.activeElement===box;paint();if(active)focus();toast('내용을 확인해 줘. 글자 수를 넘기면 더 넣을 수 없어.');}
            return;
          }
          if(!marked)save();
          marked=isImeComposing(input);
          value.set.call(input,s);remember();
          if(!isImeComposing(input)){
            var start=input.selectionStart,end=input.selectionEnd;
            paint();input.setSelectionRange(start,end);focus();
          }
          notify();
        }
        input.finishSticker=function(){
          marked=false;
          if(!input.editor){
            var typing=document.activeElement===input;
            rememberTyping();stickerDraft(input);
            if(typing&&input.editor)focus();
            return;
          }
          sync();
          if(box.raw!==input.value){var active=document.activeElement===box;paint();if(active)focus();}
        };
        box.addEventListener('input',function(e){e.stopPropagation();sync();});
        input.addEventListener('input',function(){
          if(changing||isImeComposing(input))return;
          var active=document.activeElement===input;
          rememberTyping();stickerDraft(input);
          if(active&&input.editor)focus();
        });
        reset();paint();
      }
