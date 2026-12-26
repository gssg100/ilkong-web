      function monthAIEditor(panel,key,fields,body,job,active,insert){
        var token=state.session.token,letter=false,stamp='',allowed=false,left=0,checking=null,pending=null,draft='';
        var box=duoNode('details'),status=duoNode('p','','upload-note'),options=duoNode('div'),output=duoNode('div');
        box.id='monthAI';status.id='monthAIStatus';status.setAttribute('role','status');
        function current(){return active()&&!state.logoutBusy&&state.session.token===token;}
        function ready(){return current()&&!job.busy&&box.open&&panel.open;}
        function label(id,title){
          var row=duoNode('label'),input=duoNode('input'),name=duoNode('span',title);
          input.type='checkbox';input.id=id;input.autocomplete='off';input.checked=false;
          row.append(input,name);
          return {row:row,input:input,name:name};
        }
        var retry=duoButton('연결 상태 다시 확인',check,'home-text-button');
        retry.id='monthAIRefresh';
        box.append(duoNode('summary','AI로 문장 다듬기 · 선택'),status,retry,options,output);
        panel.appendChild(box);
        options.appendChild(duoNode('strong','보낼 장면 고르기'));
        var choices=fields.map(function(f,i){
          var item=label('monthAIChoose'+(i+1),'');
          item.input.onchange=function(){reset(false);render();};
          options.appendChild(item.row);return item;
        });
        var preview=duoNode('p'),consent=label('monthAIConfirm','보낼 내용을 확인했어. OpenAI에 전송할게.');
        var send=duoButton('선택한 장면 보내고 다듬기',generate,'save');
        var cancel=duoButton('결과 기다리기 취소',function(){
          if(!pending||!current())return;
          reset(false);render();
        },'home-text-button');
        preview.id='monthAIPreview';send.id='monthAISend';cancel.id='monthAICancel';
        consent.input.onchange=render;
        options.append(preview,duoNode('p','이름과 건강 정보, 상대의 사적인 이야기는 빼 줘. 위 내용만 OpenAI에 보내며, 악용 방지 기록에 통상 최대 30일간 남을 수 있어.','upload-note'),
          duoNode('p','한국 시간 기준 한 사람당 월 3회야. 전송 후 실패하거나 결과를 취소해도 횟수가 차감될 수 있어. API 크레딧을 다 쓰면 요금이 나올 수 있어.','upload-note'),
          consent.row,send,cancel);
        var result=duoNode('p'),note=duoNode('p','','upload-note');
        var apply=duoButton('한마디에 넣기',function(){
          if(!ready()||pending||!draft||stamp!==source())return;
          insert(draft,choices.map(function(c){return c.input.checked;}));
        },'save');
        apply.id='monthAIApply';result.id='monthAIResult';
        output.append(duoNode('strong','AI가 다듬은 초안'),result,note,apply);
        function source(){return JSON.stringify([letter,fields.map(function(f){return f.value;})]);}
        function reset(clear){
          if(pending){
            allowed=false;
            text(status,'결과를 더 기다리지 않을게. 남은 횟수는 다시 확인해 줘.');
          }
          pending=null;draft='';text(result,'');consent.input.checked=false;
          if(clear)choices.forEach(function(c){c.input.checked=false;});
        }
        function picked(){
          return fields.map(function(f,i){return choices[i].input.checked?f.value.trim():'';}).filter(Boolean);
        }
        function valid(lines){
          return lines.length>0&&lines.every(function(s){return s.length<=200;})&&lines.join('').length<=450;
        }
        function render(){
          choices.forEach(function(c,i){
            var value=fields[i].value.trim();
            c.row.hidden=!value;
            if(!value)c.input.checked=false;
            text(c.name,value);c.input.disabled=!!pending;
          });
          var lines=picked(),ok=valid(lines);
          text(preview,!lines.length?'위에 장면을 적고 보낼 문장을 골라 줘.':!ok?'장면마다 200자, 합쳐서 450자 이내로 줄여 줘.':
            key.slice(0,4)+'년 '+Number(key.slice(5))+'월 · '+(letter?'일콩이에게':'우리의 일기')+'\n'+lines.join('\n'));
          retry.hidden=!!checking||!!pending||!!draft||allowed&&left>0;
          options.hidden=!allowed||!left||!!draft;
          consent.input.disabled=!ok||!!pending;
          send.disabled=!ok||!consent.input.checked||!!pending;
          cancel.hidden=!pending;
          output.hidden=!draft;
          var size=body.value.length+(body.value?2:0)+draft.length;
          text(note,size>300?'기존 한마디와 합쳐 '+size+'자야. '+(size-300)+'자 줄이면 넣을 수 있어.':
            '사실과 맞는지 확인해 줘. 넣은 뒤 '+size+' / 300자 · 직접 공유해야 상대에게 보여.');
          text(apply,body.value?'AI 초안을 뒤에 덧붙이기':'AI 초안을 한마디에 넣기');
          apply.disabled=!draft||size>300;
        }
        function remaining(n){return Number.isInteger(n)&&n>=0&&n<=3;}
        function balance(){return left?'이번 달 '+left+'회 남았어.':'이번 달 3회를 모두 썼어. 기본 초안은 계속 만들 수 있어.';}
        function disabled(){return 'AI 연결을 기다리고 있어. 위에서 기본 초안을 만들 수 있어.';}
        function check(){
          if(!ready()||checking||pending||draft)return;
          var tag=checking={};
          reset(true);allowed=false;
          text(status,'연결 상태와 남은 횟수를 확인하고 있어.');render();
          callApi('apiMonthAIStatusV619',[token],9000).then(unwrap).then(function(r){
            if(!current()||checking!==tag)return;
            if(!r||typeof r.enabled!=='boolean'||!remaining(r.remaining))throw Error();
            checking=null;allowed=r.enabled;left=r.remaining;
            text(status,allowed?balance():disabled());render();
          }).catch(function(){
            if(!current()||checking!==tag)return;
            checking=null;text(status,'연결 상태를 확인하지 못했어. 기본 초안은 계속 만들 수 있어.');render();
          });
        }
        function generate(){
          if(!ready()||!allowed||!left||pending||checking||draft||!consent.input.checked||stamp!==source())return;
          var lines=picked();
          if(!valid(lines))return;
          var tag=pending={};
          consent.input.checked=false;
          text(status,'선택한 장면을 다듬고 있어.');render();
          callApi('apiPolishMonthV619',[token,{id:uuid(),month:key,letter:letter,lines:lines,confirmed:true}],27000).then(unwrap).then(function(r){
            if(!current()||pending!==tag)return;
            if(!r||!remaining(r.remaining))throw Error();
            if(r.unavailable===true){
              pending=null;left=r.remaining;allowed=['invalid','provider','timeout','limit'].includes(r.reason);
              text(status,r.reason==='disabled'?disabled():r.reason==='limit'?balance():
                r.reason==='setup'?'OpenAI 키와 모델 권한을 확인해 줘. '+balance():
                r.reason==='capacity'?'OpenAI 사용 한도나 결제 상태를 확인한 뒤 다시 시도해 줘. '+balance():
                r.reason==='busy'?'한 번 보낸 뒤에는 20초를 기다려 줘. '+balance():
                (allowed?'다듬지 못했어. ':'이미 보낸 요청이 있어. 잠시 후 다시 확인해 줘. ')+balance());
            }else{
              if(typeof r.draft!=='string'||!r.draft.trim()||r.draft.length>300||source()!==stamp)throw Error();
              draft=r.draft.trim();pending=null;left=r.remaining;
              text(result,draft);text(status,'초안이 준비됐어. '+balance());
            }
            render();
          }).catch(function(){
            if(!current()||pending!==tag)return;
            pending=null;allowed=false;
            text(status,'결과를 확인하지 못했어. 입력은 그대로 있어. 남은 횟수를 다시 확인해 줘.');render();
          });
        }
        box.ontoggle=function(){
          if(!current())return;
          if(box.open)check();
          else {checking=null;reset(true);allowed=false;render();}
        };
        panel.ontoggle=function(){if(!panel.open)box.open=false;};
        return function(tone){
          letter=tone;
          if(stamp!==source()){stamp=source();reset(true);}
          if(!panel.open)box.open=false;
          render();
        };
      }
