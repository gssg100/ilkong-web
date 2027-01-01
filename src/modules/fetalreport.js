      // Compare saved observations by metric. Never infer a measurement from the free-text note.
      var fetalReportJob=null,fetalReportRequest=null;
      function clearFetalAI(){
        if(fetalReportJob)fetalReportJob.close();
      }
      function syncFetalQuestionDate(){
        if(fetalReportJob)fetalReportJob.sync();
      }
      function fetalSeries(notes,metric){
        var rows=[],duplicates={},seen={};
        notes.forEach(function(note){
          var date=note.checkupDate;
          if(!isFinite(calendarDay(date))||date>today())return;
          if(seen[date])duplicates[date]=true;
          seen[date]=true;
          var v=fetalFormParse(note.fetal);
          if(!v||!v[metric]||checkFetalFields(v))return;
          var age=/^\d{1,2}$/.test(v.week)&&Number(v.week)<=45&&/^[0-6]$/.test(v.day)?Number(v.week)*7+Number(v.day):null;
          rows.push({id:note.id,version:note.version,date:date,value:v[metric],age:age,ref:v.ref||'',rank:v[metric+'P']||''});
        });
        rows.sort(function(a,b){return b.date.localeCompare(a.date);});
        var last=rows[0],prior=rows[1],gap=prior?calendarDay(last.date)-calendarDay(prior.date):0;
        var conflict=rows.slice(0,2).some(function(row){return duplicates[row.date];});
        var ranks=!!(prior&&['Hadlock','INTERGROWTH','WHO'].indexOf(last.ref)!==-1&&prior.ref===last.ref&&last.rank&&prior.rank);
        var reason='';
        if(conflict)reason='같은 날의 노트가 여러 개야. 원본을 확인하기 전에는 비교하지 않아.';
        else if(metric==='fhr')reason='심박수는 별도 관찰값이야. 성장 비교에서는 제외해.';
        else if(!prior)reason='이 항목의 첫 기록이야. 다른 날의 같은 측정값이 있어야 비교할 수 있어.';
        else if(prior.age===null||last.age===null)reason='검진 당시 주수가 빠져 있어. 두 검진표의 주수와 일수를 확인해 줘.';
        else if(last.age-prior.age!==gap)reason='주수 차이와 검사 간격이 달라. 날짜와 당시 주수를 확인해 줘.';
        else if(gap<21)reason='검사 간격이 3주 미만이라 이 앱에서는 AI 해설을 보류해.';
        else if(!prior.id||!last.id||prior.id===last.id||!prior.version||!last.version)reason='원본을 확인할 수 없어. 검진노트를 다시 열어 줘.';
        var delta=prior&&!conflict&&metric!=='fhr'?(Math.round(Number(last.value)*100)-Math.round(Number(prior.value)*100))/100:null;
        return {rows:rows,reason:reason,delta:delta,ranks:ranks,gap:gap};
      }
      function fetalAgeText(row){
        return row.age===null?'주수 미기록':Math.floor(row.age/7)+'주 '+row.age%7+'일';
      }
      function fetalOriginal(id){
        var items=el('noteList').children;
        for(var i=0;i<items.length;i++){
          if(items[i].dataset.noteId!==id)continue;
          el('noteHistory').open=true;
          items[i].scrollIntoView({block:'center'});
          var button=items[i].querySelector('button');
          if(button)button.focus({preventScroll:true});
          return;
        }
        toast('검진노트를 다시 열어 원본을 확인해 줘.');
      }
      function renderFetalReport(notes){
        var root=el('fetalReport');
        if(!root)return;
        var previous=fetalReportJob;
        if(previous)previous.close(true);
        fetalReportJob=null;root.innerHTML='';root.hidden=true;
        if(!notes||!state.session||state.session.token!==noteState.owner)return;
        var token=state.session.token,seq=noteState.seq,metric=previous&&previous.token===token?previous.metric:'';
        var fields=fetalFormFields.map(function(f){return {key:f[0],title:f[1],unit:f[2],series:fetalSeries(notes,f[0])};})
          .filter(function(f){return f.series.rows.length;});
        if(!fields.length)return;
        var picker=duoNode('select'),body=duoNode('div'),head=duoNode('div','','fr-head');
        picker.id='fetalMetric';picker.setAttribute('aria-label','비교할 검진 항목');
        var newest=fields.map(function(f){return f.series.rows[0].date;}).sort().pop();
        fields.forEach(function(f){
          var opt=duoNode('option',f.title+(f.series.reason?'':' · 비교 가능'));opt.value=f.key;picker.appendChild(opt);
        });
        var chosen=fields.find(function(f){return f.key===metric;})||fields.find(function(f){return !f.series.reason&&f.series.rows[0].date===newest;})||fields.find(function(f){return !f.series.reason;})||fields.find(function(f){return f.series.rows[0].date===newest;});
        picker.value=chosen.key;
        var job=fetalReportJob={token:token,metric:chosen.key,close:function(){},sync:function(){}};
        head.append(duoNode('h3','일콩이 검진 변화'),picker);
        root.append(head,body);root.hidden=false;
        function draw(){
          job.close(true);job.close=function(){};job.sync=function(){};job.validate638=null;
          body.innerHTML='';job.metric=picker.value;
          var f=fields.find(function(field){return field.key===job.metric;});
          if(!f)return;
          var s=f.series,rows=s.rows,row=rows[0],d=s.delta;
          function line(item){
            var link=duoButton('',function(){fetalOriginal(item.id);},'fr-original');
            var left=duoNode('span',item.date+' ›'),right=duoNode('span',item.value+' '+f.unit);
            left.appendChild(duoNode('small',fetalAgeText(item)));
            if(f.key!=='fhr')right.appendChild(duoNode('small',item.rank?'병원 '+item.rank+'백분위'+(item.ref?' · '+item.ref:''):'백분위 미기록'));
            link.append(left,right);return link;
          }
          var main=duoNode('div','','fr-main');
          main.append(duoNode('strong',row.value+' '+f.unit),duoNode('span',d===null?'저장된 값':s.gap+'일 전보다 '+(d>0?'+':'')+d+' '+f.unit));
          body.appendChild(main);
          rows.slice(0,2).forEach(function(r){body.appendChild(line(r));});
          if(rows.length>2){
            var past=duoNode('details');past.appendChild(duoNode('summary','이전 기록 '+(rows.length-2)+'건'));
            rows.slice(2).forEach(function(r){past.appendChild(line(r));});body.appendChild(past);
          }
          if(f.key!=='fhr'){
            var desc=f.key==='efw'?'초음파 추정치에는 오차가 있어. ':'';
            if(rows.length>1&&!s.ranks&&(row.rank||rows[1].rank))desc+='백분위가 빠졌거나 같은 기준인지 확인되지 않아 백분위 비교는 제외했어. ';
            body.appendChild(duoNode('p',desc+'저장한 수치만으로 성장 상태를 판단할 수 없어. 진료 때 함께 확인해 줘.','upload-note'));
          }
          if(s.reason)body.appendChild(duoNode('p',s.reason,'fr-reason'));
          else fetalExplainPanel(body,job,f,token,seq);
        }
        picker.onchange=draw;draw();
      }
      function fetalExplainPanel(body,job,f,token,seq){
        var s=f.series,pair=s.rows.slice(0,2).reverse(),left=0,limit=0,enabled=false,checking=null,pending=null,alive=true;
        var box=duoNode('details'),status=duoNode('p','','upload-note'),preview=duoNode('p'),out=duoNode('div');
        var retry=duoButton('연결 상태 확인',check,'home-text-button'),confirm=duoNode('input'),label=duoNode('label');
        var send=duoButton('이 수치만 보내고 설명 보기',generate,'save'),cancel=duoButton('기다리기 취소',stop,'home-text-button');
        var target=duoNode('p','','upload-note'),actions=[],answer=false;
        var key=JSON.stringify(['검진',f.key,pair]),context=context638(),summary=duoNode('summary');
        function cue(){
          var cached=context===context638()&&revisit638(key);
          summary.textContent=cached?'이번 해설 다시 보기 · 추가 차감 없음':'AI로 수치 이해하기 · 진료 질문';
        }
        cue();
        var editingHint='수정 중인 수치를 저장하거나 노트 상태를 확인해 줘.';
        box.id='fetalAI';status.id='fetalStatus';preview.id='fetalPreview';out.id='fetalOutput';retry.id='fetalRetry';
        status.setAttribute('role','status');out.setAttribute('aria-live','polite');
        confirm.type='checkbox';confirm.id='fetalConfirm';confirm.autocomplete='off';confirm.checked=false;
        send.id='fetalSend';cancel.id='fetalCancel';
        text(preview,f.title+' · '+s.gap+'일 간격\n'+pair.map(function(r){return fetalAgeText(r)+' · '+r.value+' '+f.unit+(s.ranks?' · '+r.rank+'백분위':'');}).join('\n'));
        label.append(confirm,duoNode('span','위 건강 정보를 OpenAI에 보내는 데 동의해.'));
        box.append(summary,
          duoNode('p','미리 준비한 내용 중에서 AI가 이 수치에 맞는 설명과 진료 질문 두 개를 골라 줘.','upload-note'),preview,
          duoNode('p','날짜·이름·메모·사진은 보내지 않아. 보낸 정보와 답변이 안전 점검 기록에 통상 최대 30일 남을 수 있어.','upload-note'),
          duoNode('p','검진·성장·생활 해설은 한 사람의 월 횟수를 함께 써. 전송 후 실패·취소해도 횟수가 차감될 수 있어. 크레딧 소진 후에는 요금이 발생할 수 있어.','upload-note'),
          status,retry,label,send,cancel,out);
        body.appendChild(box);
        function current(){
          return alive&&context===context638()&&job===fetalReportJob&&job.metric===f.key&&box.open&&state.session&&state.session.token===token&&!state.logoutBusy&&
            noteState.owner===token&&noteState.seq===seq&&!el('checkupNotes').classList.contains('hidden');
        }
        function locked(){return context!==context638()||!noteState.loaded||noteState.merge||noteState.orphan||noteState.busy||noteState.loading||noteState.conflict||state.checkupBusy;}
        function changed(){
          if(!pair.some(function(item){return item.id===noteState.editingId;}))return false;
          try{return (noteFormData().fetal||'')!==(JSON.parse(noteState.baseline).fetal||'');}catch(e){return true;}
        }
        function balance(){return left?'이번 달 앱에서 '+limit+'회 중 '+left+'회 남았어.':'이번 달 0회 남음 · '+limit+'회를 모두 썼어. 다음 달에 다시 쓸 수 있어.';}
        function remaining(n,max){return Number.isSafeInteger(max)&&max>0&&Number.isSafeInteger(n)&&n>=0&&n<=max;}
        function sync(){
          var other=fetalReportRequest&&fetalReportRequest.token===token&&fetalReportRequest!==pending;
          var blocked=locked()||changed();
          if(blocked&&answer){answer=false;actions=[];out.innerHTML='';enabled=false;}
          var ok=enabled&&left&&!answer&&!checking&&!other;
          retry.hidden=!!pending||!!checking||answer||!!ok;
          label.hidden=send.hidden=!ok;cancel.hidden=!pending;out.hidden=!answer;
          if(blocked||!ok)confirm.checked=false;
          confirm.disabled=!!pending||blocked;
          send.disabled=!ok||!!pending||blocked||!confirm.checked;
          if(blocked&&!pending&&!answer)text(status,editingHint);
          else if(status.textContent===editingHint)text(status,enabled?balance():'연결 상태를 다시 확인해 줘.');
          if(answer){
            var date=el('noteDate').value,input=el('noteQuestions');
            text(target,date?date+' 노트에 한 줄씩 추가할 수 있어. 직접 저장해야 반영돼.':'질문을 넣을 노트 날짜를 골라 줘.');
            actions.forEach(function(a){
              var added=exists638(input.value,a.question);
              a.button.disabled=blocked||!date||input.disabled||added;
              text(a.button,added?'추가됨':'질문 추가');
            });
          }
        }
        function reset(){
          confirm.checked=false;answer=false;out.innerHTML='';actions=[];left=0;enabled=false;pending=null;checking=null;
          text(status,'');sync();
        }
        function stop(){
          if(!pending)return;
          reset();text(status,'기다리기를 취소했어. 잠시 뒤 남은 횟수를 확인해 줘.');
        }
        function check(){
          if(!current()||checking||pending||answer)return;
          reset();
          var cached=revisit638(key);
          if(cached&&!locked()&&!changed())return present(cached,true);
          if(fetalReportRequest&&fetalReportRequest.token===token){text(status,'이전 요청이 끝나면 다시 확인해 줘.');return;}
          if(navigator.onLine===false){text(status,'인터넷에 연결한 뒤 연결 상태를 확인해 줘.');return;}
          var tag=checking={};sync();text(status,'남은 횟수를 확인하고 있어.');
          callApi('apiFetalAIStatusV626',[token],9000).then(unwrap).then(function(r){
            if(!current()||checking!==tag)return;
            if(!r||typeof r.enabled!=='boolean'||!remaining(r.remaining,r.limit))throw Error();
            checking=null;enabled=r.enabled;left=r.remaining;limit=r.limit;
            text(status,enabled?balance():'지금은 AI에 연결할 수 없어. 수치는 계속 볼 수 있어.');sync();
          }).catch(function(){if(current()&&checking===tag){reset();text(status,'연결 상태를 확인하지 못했어.');}});
        }
        function appendQuestion(q){
          var input=el('noteQuestions');
          if(!current()||!answer||locked()||changed()||!el('noteDate').value||input.disabled)return;
          if(exists638(input.value,q))return;
          var next=input.value+(input.value&&!/\n$/.test(input.value)?'\n':'')+q;
          if(next.length>3000){toast('질문을 더하면 3,000자를 넘어. 원문은 그대로 뒀어.');return;}
          input.value=next;input.dispatchEvent(new Event('input',{bubbles:true}));sync();
          toast(el('noteDate').value+' 노트에 질문을 넣었어. 확인 후 저장해 줘.');
        }
        function generate(){
          if(!current()||locked()||changed()||!enabled||!left||checking||pending||answer||!confirm.checked||fetalReportRequest&&fetalReportRequest.token===token)return;
          var cached=revisit638(key);
          if(cached)return present(cached,true);
          if(navigator.onLine===false){text(status,'오프라인이라 전송하지 않았어. 연결 후 다시 눌러 줘.');return;}
          var tag=pending=fetalReportRequest={token:token};
          confirm.checked=false;sync();text(status,'선택한 항목의 설명을 준비하고 있어.');
          var payload={id:uuid(),metric:f.key,pair:pair.map(function(r){return {id:r.id,version:r.version};}),confirmed:true};
          callApi('apiFetalExplainV626',[token,payload],27000).then(unwrap).then(function(r){
            if(!current()||pending!==tag)return;
            if(!r||r.limit!==limit||!remaining(r.remaining,limit))throw Error();
            if(r.unavailable||changed()||locked()){
              var reason=r.unavailable?r.reason:'stale';
              reset();left=r.remaining;
              var messages={stale:'검진 기록을 다시 확인해 줘. 노트를 닫았다 열면 최신 내용을 볼 수 있어.',limit:'이번 달 횟수를 모두 썼어.',busy:'마지막 요청에서 20초가 지난 뒤 다시 확인해 줘.',duplicate:'이미 보낸 요청이야.',budget:'일콩 전용 키의 월 예산을 모두 썼어.',billing:'OpenAI 결제 한도나 크레딧을 확인해 줘.',capacity:'지금은 요청이 제한돼 있어. 잠시 뒤 다시 확인해 줘.',setup:'연결 설정과 모델 권한을 확인해 줘.',timeout:'응답을 기다리다 시간이 지났어.'};
              var suffix=reason==='stale'||reason==='disabled'||reason==='limit'?'':' '+balance();
              text(status,(messages[reason]||'설명을 받을 수 없어. 검진 수치는 그대로야.')+suffix);return;
            }
            if(typeof r.explanation!=='string'||!r.explanation.trim()||r.explanation.length>240||!Array.isArray(r.questions)||
              r.questions.length!==2||r.questions[0]===r.questions[1]||r.questions.some(function(q){return typeof q!=='string'||!q.trim()||q.length>120||/[\r\n]/.test(q);}))throw Error();
            pending=null;left=r.remaining;revisit638(key,r);present(r,false);
          }).catch(function(){if(current()&&pending===tag){reset();text(status,'결과를 확인하지 못했어. 자동으로 다시 보내지 않아.');}})
            .finally(function(){if(fetalReportRequest===tag)fetalReportRequest=null;if(fetalReportJob)fetalReportJob.sync();});
        }
        function present(r,again){
          answer=true;cue();text(status,again?'이번 해설 · 추가 차감 없음':balance());
          out.append(duoNode('strong','AI가 골라 준 설명과 질문'),duoNode('p',r.explanation),target);
          r.questions.forEach(function(q){
            var button=duoButton('질문 추가',function(){if(button.isConnected!==false)appendQuestion(q);},'secondary fetal-question'),line=duoNode('div','','fr-question');
            var basis=pair[0].value+' → '+pair[1].value+' '+f.unit;
            if(q.includes('백분위')&&s.ranks)basis=pair[0].rank+' → '+pair[1].rank+'백분위';
            else if(q.includes('주수'))basis=fetalAgeText(pair[0])+' → '+fetalAgeText(pair[1]);
            else if(q.includes('다음 진료'))basis=s.gap+'일 간격';
            actions.push({button:button,question:q});
            line.append(duoNode('span',q),duoNode('small',f.title+' · '+basis,'why638'),button);out.appendChild(line);
          });
          out.appendChild(duoNode('div','다음 검진표의 주수와 일수, 같은 항목의 수치를 함께 적어 봐.','visit638'));
          sync();
        }
        job.validate638=function(){
          if(context!==context638()){reset();cue();text(status,'자료가 바뀌었어. 검진노트를 다시 열어 줘.');}
        };
        job.sync=sync;
        job.close=function(dispose){if(dispose)alive=false;box.open=false;reset();};
        confirm.onchange=sync;
        box.ontoggle=function(){if(!alive)return;if(box.open)check();else reset();};
        sync();
      }
