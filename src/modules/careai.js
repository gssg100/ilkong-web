      // 신청한 항목의 두 시점만 보여 주고, 화면에 표시한 숫자로만 동의를 받는다.
      var careRequest624=null;
      function careExplain624(body,index,data){
        var c=state.nursery,job=c&&c.comparison;
        if(!job||!careCurrent(c))return;
        var token=c.owner,growth=job.mode==='growth',revision=job.revision,birth=job.birth,asOf=job.end,node=duoNode;
        var metrics=growth?['weight','length','height','unknown','head']:['milk','food','sleep','diaper'];
        var names=growth?['몸무게','누운 키','선 키','','머리둘레']:['수유','이유식','수면','기저귀'];
        var metric,values,choices={},picker=node('select'),preview=node('p'),out=node('div'),status=node('p','','upload-note');
        var box=node('details'),label=node('label'),agree=node('input'),send=duoButton('이 수치만 보내고 해설 보기',generate,'save');
        var retry=duoButton('연결 상태 확인',check,'home-text-button'),cancel=duoButton('기다리기 취소',stop,'home-text-button');
        var checking=null,pending=null,left=0,limit=0,enabled=false,answered=false,context=context638(),key;
        function fresh(){
          return context===context638()&&careCurrent(c)&&c.owner===token&&!state.logoutBusy&&c.comparison===job&&
            job.end===asOf&&today()===asOf&&job.revision===revision&&job.birth===birth&&careBirth623()===birth;
        }
        function note(s){return node('p',s,'upload-note');}
        function skip(s){var reason=note(s);reason.id='careReason624';body.prepend(reason);}
        if(!revision)return skip('새로고침으로 기록을 다시 확인하면 AI 해설을 볼 수 있어.');
        if(growth){
          metric=metrics[index];
          if(metric==='unknown')return skip('키는 누워서 쟀는지 서서 쟀는지 확인해야 AI 해설을 볼 수 있어.');
          if(data.length<2)return skip('다른 날에 같은 항목을 한 번 더 기록하면 AI 해설을 볼 수 있어.');
          if(data[0].duplicate||data[1].duplicate)return skip('최근 두 시점에 겹친 측정이 있어 AI 해설을 보류했어.');
          if(data[0].day===data[1].day)return skip('최근 두 측정이 같은 날이라 AI 해설을 보류했어.');
          values=data.slice(0,2).reverse().map(function(r){return [r.age,r.value,r.place];});
        }else{
          metrics.forEach(function(key,i){
            var pair=data.map(function(group){
              var t=lifeTotal623(group,key);
              return [t.size,t.days,t.count,t.amount,t.measured,t.missing];
            });
            var opt=node('option',names[i]);opt.value=key;opt.disabled=!pair[0][1]||!pair[1][1];
            if(!opt.disabled){choices[key]=pair;if(!metric)metric=key;}
            picker.append(opt);
          });
          if(!metric)return skip('두 기간에 모두 기록한 항목이 있어야 AI 해설을 볼 수 있어.');
          picker.value=metric;picker.id='careMetric624';picker.setAttribute('aria-label','AI 해설을 볼 생활 항목');
          picker.onchange=function(){
            if(pending||!Object.hasOwn(choices,picker.value)){picker.value=metric;return;}
            metric=picker.value;showValues();agree.checked=false;
            if(answered||revisit638(key)){reset();check();}else sync();
          };
        }
        function showValues(){
          var i=metrics.indexOf(metric);
          if(!growth)values=choices[metric];
          var lines=[names[i]+' · '+(growth?'최근 두 측정':index<0?'주간 비교':'같은 요일 비교')];
          values.forEach(function(v,n){
            if(growth){lines.push('생후 '+v[0]+'일 · '+v[1]+(i?' cm':' kg')+' · '+v[2]);return;}
            var prefix=index<0?(n?'최근':'이전'):(n?'선택일':'일주일 전');
            lines.push(prefix+' · '+v[0]+'일 중 '+v[1]+'일 기록 · '+v[2]+(metric==='sleep'?'분':'회'));
            if(i<2)lines.push((v[4]?v[3]+(i?' g':' mL'):'양 미입력')+' · 양 기록 '+v[4]+'일 · 양 누락 '+v[5]+'회');
          });
          preview.textContent=lines.join('\n');
          key=JSON.stringify([revision,job.birth,job.mode,index,metric,values]);
          cue();
        }
        function cue(){
          var cached=fresh()&&revisit638(key);
          summary.textContent=cached?'이번 해설 다시 보기 · 추가 차감 없음':'AI로 변화 이해하기';
          jump.textContent=cached?'이번 해설 다시 보기 ↓':'비교 기준과 AI 해설 보기 ↓';
        }
        box.id='careAI624';status.id='careStatus624';preview.id='carePreview624';out.id='careOutput624';
        agree.type='checkbox';agree.id='careConfirm624';agree.autocomplete='off';agree.checked=false;
        send.id='careSend624';cancel.id='careCancel624';retry.id='careRetry624';
        status.setAttribute('role','status');out.setAttribute('aria-live','polite');
        label.append(agree,node('span','위 건강 정보를 OpenAI에 보내는 데 동의해.'));
        var summary=node('summary','AI로 변화 이해하기');
        var jump=duoButton('비교 기준과 AI 해설 보기 ↓',function(){
          if(!box.isConnected||!careCurrent(c)||c.comparison!==job)return;
          box.open=true;
          summary.focus({preventScroll:true});
          box.scrollIntoView({block:'start'});
        },'ai-entry');
        jump.id='careJump637';jump.setAttribute('aria-controls','careAI624');
        body.prepend(jump);
        box.append(summary,note(growth?'서로 다른 날에 잰 최근 두 값을 비교해. 키는 잰 방법도 같아야 해.':
          index<0?'기록일 평균은 기록한 날만 세. 보낼 수치는 두 기간의 기록일 수와 합계야.':'선택한 날과 일주일 전 같은 요일에 적은 합계를 비교해.'),
          note('여기까지는 횟수가 줄지 않아. 동의 후 직접 요청하면 1회를 써서 해설과 진료 질문 두 가지를 볼 수 있어. 건강 상태는 진료 때 확인해 줘.'));
        if(!growth)box.append(picker);
        box.append(preview,note('날짜·이름·메모·사진은 보내지 않아. 보낸 정보와 답변은 안전 점검 기록에 통상 최대 30일 남을 수 있어.'),
          note('검진·성장·생활 해설은 한 사람의 월 횟수를 함께 써. 전송 후 취소·실패해도 차감될 수 있고, 크레딧 소진 후에는 요금이 발생할 수 있어.'),
          status,retry,label,send,cancel,out);
        body.append(box);
        function current(){
          return box.isConnected&&box.open&&fresh()&&!el('nursery').classList.contains('hidden');
        }
        job.validate638=function(){
          if(!fresh()&&box.isConnected){
            reset('자료가 바뀌었어. 새로고침해 줘.');cue();retry.hidden=true;
          }
        };
        function waiting(){return careRequest624&&careRequest624.token===token;}
        function valid(n,max){return Number.isSafeInteger(max)&&max>0&&Number.isSafeInteger(n)&&n>=0&&n<=max;}
        function balance(){return left?'이번 달 앱에서 '+limit+'회 중 '+left+'회 남았어.':'이번 달 0회 남음 · '+limit+'회를 모두 썼어. 다음 달에 다시 쓸 수 있어.';}
        function sync(){
          var ready=enabled&&left&&!pending&&!answered&&!checking;
          if(!ready)agree.checked=false;
          agree.disabled=!ready;picker.disabled=!!pending;
          label.hidden=send.hidden=!ready;send.disabled=!ready||!agree.checked;
          retry.hidden=!!(pending||checking||answered||ready);cancel.hidden=!pending;out.hidden=!answered;
        }
        function reset(message){
          pending=checking=null;enabled=answered=false;left=0;
          out.replaceChildren();status.textContent=message||'';sync();
        }
        function check(){
          if(!current()||checking||pending||answered)return;
          var cached=revisit638(key);
          if(cached)return present(cached,true);
          if(waiting())return reset('이전 요청이 끝난 뒤 다시 확인해 줘.');
          if(navigator.onLine===false)return reset('인터넷에 연결한 뒤 연결 상태를 확인해 줘.');
          reset('남은 횟수를 확인하고 있어.');
          var tag=checking={};sync();
          callApi('apiCareAIStatusV626',[token],9000).then(unwrap).then(function(r){
            if(!current()||tag!==checking)return;
            if(!r||!valid(r.remaining,r.limit)||typeof r.enabled!=='boolean')throw Error();
            checking=null;enabled=r.enabled;left=r.remaining;limit=r.limit;
            status.textContent=enabled?balance():'지금은 AI에 연결할 수 없어. 기록은 계속 볼 수 있어.';sync();
          }).catch(function(){if(current()&&checking===tag)reset('연결 상태를 확인하지 못했어.');});
        }
        function stop(){
          if(pending)reset('기다리기를 취소했어. 잠시 뒤 남은 횟수를 확인해 줘.');
        }
        function generate(){
          if(!current()||!enabled||!left||checking||pending||answered||!agree.checked||waiting()||!growth&&metric!==picker.value)return;
          if(navigator.onLine===false){status.textContent='오프라인이라 전송하지 않았어. 연결 후 다시 눌러 줘.';return;}
          var tag=pending=careRequest624={token:token};
          var payload={id:uuid(),confirmed:true,revision:revision,asOf:asOf,metric:metric,period:growth?-1:index,values:values};
          status.textContent='해설을 준비하고 있어.';sync();
          callApi('apiCareExplainV626',[token,payload],30000).then(unwrap).then(function(r){
            if(!current()||pending!==tag)return;
            if(!r||r.limit!==limit||!valid(r.remaining,limit))throw Error();
            left=r.remaining;
            if(r.unavailable){
              var messages={stale:'기록이 달라졌어. 새로고침 후 다시 확인해 줘.',limit:'이번 달 횟수를 모두 썼어.',busy:'마지막 요청에서 20초가 지난 뒤 다시 확인해 줘.',duplicate:'이미 보낸 요청이야.',budget:'일콩 전용 키의 월 예산을 모두 썼어.',billing:'OpenAI 결제 한도나 크레딧을 확인해 줘.',capacity:'지금은 요청이 제한돼 있어. 잠시 뒤 다시 확인해 줘.',setup:'연결 설정과 모델 권한을 확인해 줘.',timeout:'응답 시간이 초과됐어.'};
              return reset((messages[r.reason]||'해설을 받을 수 없어. 기록은 그대로야.')+(['stale','disabled','limit'].includes(r.reason)?'':' '+balance()));
            }
            if(typeof r.explanation!=='string'||!r.explanation.trim()||r.explanation.length>360||!Array.isArray(r.questions)||
              r.questions.length!==2||r.questions.some(function(q){return typeof q!=='string'||!q.trim()||q.length>160||/[\r\n]/.test(q);})||
              r.questions[0].trim()===r.questions[1].trim())throw Error();
            pending=null;revisit638(key,r);present(r,false);
          }).catch(function(){
            if(current()&&pending===tag)reset('해설을 확인하지 못했어. 자동으로 다시 보내지 않아.');
          }).finally(function(){if(careRequest624===tag)careRequest624=null;});
        }
        function present(r,again){
          answered=true;checking=null;cue();
          status.textContent=again?'이번 해설 · 추가 차감 없음':balance();
          var pick=visitPick643(),list=node('ul'),idx=metrics.indexOf(metric),title=names[idx],source=key;
          var why=growth?values.map(function(v){return v[1]+(idx?' cm':' kg');}).join(' → '):
            values.map(function(v){return v[1]+'/'+v[0]+'일 · '+v[2]+(metric==='sleep'?'분':'회');}).join(' → ');
          r.questions.forEach(function(q){
            var basis=why;
            if(growth&&/집에서|측정 조건/.test(q))basis=values.map(function(v){return v[2];}).join(' → ');
            else if(growth&&q.includes('언제'))basis='측정 간격 '+(values[1][0]-values[0][0])+'일';
            else if(!growth&&idx<2&&/양|수유량/.test(q)){
              var missing=values[0][5]+values[1][5];
              basis=missing?'두 기간에 양 미입력 '+missing+'회':values.map(function(v){return v[3]+(idx?' g':' mL');}).join(' → ');
            }
            var row=node('li'),button=duoButton('검진노트 초안에 추가',function(){
              if(!current()||!answered||source!==key||!button.isConnected||state.expiring||!isFinite(calendarDay(pick.field.value))||!noteReady638(token))return;
              c.noteBack638={source:button,focus:state.dialogReturnFocus};
              hide(el('nursery'));
              prepare638(token,q,function(){return fresh()&&answered&&source===key&&button.isConnected;},pick.field.value);
              state.sheetReturn.checkupNotes='nursery';
            },'secondary');
            row.append(node('span',q,'ask638'),node('small',title+' · '+basis,'why638'),pick.add(button));
            list.append(row);
          });
          var tip=growth?'다음에도 측정 방법과 장소를 함께 남겨 봐.':idx<2?'양을 아는 경우에만 함께 적어 줘.':
            metric==='sleep'?'깬 시각과 잔 시간을 함께 적어 줘.':'교체할 때 종류도 함께 골라 줘.';
          var next=node('div',tip,'visit638');
          next.append(duoButton('다음 기록 · '+title,function(){
            if(current()&&answered&&key===source&&next.isConnected)record638(metric);
          },'secondary'));
          out.append(node('strong',title+' 해설'),node('p',r.explanation),node('strong','진료 때 물어볼 질문'),pick.root,list,next);
          sync();
        }
        agree.onchange=sync;
        box.ontoggle=function(){if(box.open)check();else reset();};
        showValues();sync();
      }
