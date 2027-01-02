      // 홈에서 두 번 눌러 남기는 돌봄. 저장과 재전송은 육아 기록의 전송 대기열을 그대로 쓴다.
      var CARE652=['수유','기저귀','수면'];
      function careMinutes652(day,clock){
        return Math.floor((Date.parse(today()+'T'+careNow()+':00+09:00')-Date.parse(day+'T'+clock+':00+09:00'))/60000);
      }
      function careAgo652(day,clock){
        var n=careMinutes652(day,clock);
        if(!(n>=0))return clock;
        return n<1?'방금':n<60?n+'분 전':n<1440?Math.floor(n/60)+'시간 전':Math.floor(n/1440)+'일 전';
      }
      function careInfoText652(type,info){
        if(type!=='수면')return info.replace(' · ',' ');
        var n=parseInt(info,10);
        return n>0?sleepDuration644(n)+' 잤어':'';
      }
      function sleepKey652(){return 'ilkong_sleep652_'+currentUserId();}
      function sleepStart652(){
        var at=Number(storageGet(sleepKey652()));
        return at>0&&at<=Date.now()&&Date.now()-at<=86400000?at:0;
      }
      // 아직 보내지 않은 기록도 같은 자리에서 가장 최근 시각과 비교한다.
      function careLatest652(type,i){
        var model=state.careHome,seen=model&&model.rows?model.rows[i]:undefined;
        var mine=readCareQueue().filter(function(row){return row.type===type&&/^\d\d:\d\d/.test(row.payload.body);}).map(function(row){
          return {body:row.payload.body.slice(0,5),info:careInfo652(row.payload.body),recordDate:row.payload.recordDate,authorId:currentUserId(),waiting:true,error:row.error};
        });
        return mine.reduce(function(best,row){
          return !best||row.recordDate+row.body>=best.recordDate+best.body?row:best;
        },seen||null)||(seen===false?false:seen===undefined?undefined:null);
      }
      function renderCareHome652(){
        var root=el('careLastRows');
        if(!root||!state.session||el('homeCareLast').classList.contains('hidden'))return;
        var model=state.careHome;
        CARE652.forEach(function(type,i){
          var button=root.children[i];
          if(!button){
            button=document.createElement('button');button.type='button';
            ['span','strong','small','small'].forEach(function(tag){button.appendChild(document.createElement(tag));});
            button.onclick=function(){openCareQuick(type);};
            root.appendChild(button);
          }
          var p=careLatest652(type,i),sleeping=type==='수면'&&sleepStart652(),parts=button.children;
          text(parts[0],type);
          if(sleeping){
            text(parts[1],'자는 중');text(parts[2],sleepDuration644(Math.max(1,Math.floor((Date.now()-sleeping)/60000)))+'째');text(parts[3],'이 휴대폰');
          }else{
            text(parts[1],p?careAgo652(p.recordDate,p.body):p===false?'확인 실패':p===undefined?'확인 중':'아직 없어');
            text(parts[2],p?careInfoText652(type,p.info||''):p===null?'눌러서 기록':'');
            text(parts[3],p?p.error?'확인 필요':p.waiting?'보내는 중':p.body+' · '+(p.authorId===currentUserId()?'나':p.authorName||'가족'):'');
          }
          button.setAttribute('aria-label',type+' 남기기 · '+Array.from(parts).slice(1).map(function(n){return n.textContent;}).filter(Boolean).join(' · '));
        });
        var failed=!!(model&&model.failed);
        text(el('careLastStatus'),failed?'일부 기록을 확인하지 못했어.':'');
        root.parentNode.querySelector('.care-last-head').classList.toggle('hidden',!failed);
      }
      function lastMilk652(){
        var p=careLatest652('수유',0),seen=p&&/^분유 · (\d+)mL$/.exec(p.info||'');
        var n=seen?Number(seen[1]):Number(storageGet('ilkong_milk652_'+currentUserId()));
        return n>0&&n<=500?n:0;
      }
      function careQuickCurrent652(q){return !!(q&&state.careQuick===q&&state.session&&state.session.token===q.owner&&!state.logoutBusy);}
      function openCareQuick(type){
        if(!state.session||state.logoutBusy||state.expiring)return;
        var saved=readNursery(),drafts=saved?drafts643(saved):{};
        // 쓰다 만 입력이 있으면 덮어쓰지 않고 그 화면으로 간다.
        if(drafts[type]||type==='수유'&&drafts['이유식']||careQueueDamaged()){openNursery(type);return;}
        state.careQuick={owner:state.session.token,type:type,ago:0,view:'pick',choice:'분유',amount:lastMilk652()||90};
        renderCareQuick652();
        openOverlaySheet('careQuick');
      }
      function closeCareQuick(){state.careQuick=null;closeOverlaySheet('careQuick');}
      function renderCareQuick652(focus){
        var q=state.careQuick,root=el('careQuickBody');
        if(!careQuickCurrent652(q))return;
        root.replaceChildren();
        function line(cls){var box=document.createElement('div');box.className=cls;root.appendChild(box);return box;}
        function add(box,label,run,cls){
          var b=reactionButton(cls||'',label,run);box.appendChild(b);
          if(focus===label)setTimeout(function(){if(b.isConnected)b.focus({preventScroll:true});},0);
          return b;
        }
        function draw(label){renderCareQuick652(label);}
        var sleeping=q.type==='수면'?sleepStart652():0;
        text(el('careQuickTitle'),q.type+' 남기기');
        if(!sleeping){
          var times=line('care-times652');times.setAttribute('role','group');times.setAttribute('aria-label',q.type==='수면'?'깬 시각':'언제');
          [[0,q.type==='수면'?'방금 깼어':'지금'],[10,'10분 전'],[30,'30분 전']].forEach(function(t){
            add(times,t[1],function(){q.ago=t[0];draw(t[1]);}).setAttribute('aria-pressed',String(q.ago===t[0]));
          });
        }
        if(q.view==='amount'){
          var unit=q.choice==='이유식'?'g':'mL';
          var kinds=line('care-kinds652');kinds.setAttribute('role','group');kinds.setAttribute('aria-label','종류');
          ['분유','이유식'].forEach(function(k){
            add(kinds,k,function(){if(q.choice===k)return;q.choice=k;q.amount=k==='이유식'?30:lastMilk652()||90;draw(k);}).setAttribute('aria-pressed',String(q.choice===k));
          });
          var step=line('care-step652');
          add(step,'−10',function(){q.amount=Math.max(10,q.amount-10);draw('−10');}).setAttribute('aria-label','10 줄이기');
          var out=document.createElement('output');out.setAttribute('aria-live','polite');text(out,q.amount+' '+unit);step.appendChild(out);
          add(step,'+10',function(){q.amount=Math.min(500,q.amount+10);draw('+10');}).setAttribute('aria-label','10 늘리기');
          add(root,q.choice+' '+q.amount+unit+' 남기기',function(){saveCareQuick(q.choice,q.amount);},'save');
        }else{
          var box=line('care-picks652');
          if(q.type==='수유'){
            var milk=lastMilk652();
            if(milk)add(box,'분유 '+milk+'mL',function(){saveCareQuick('분유',milk);});
            add(box,'모유',function(){saveCareQuick('모유','');});
            add(box,milk?'양 바꾸기':'분유 양 고르기',function(){q.view='amount';draw('분유');});
          }else if(q.type==='기저귀'){
            ['소변','대변','둘 다'].forEach(function(k){add(box,k,function(){saveCareQuick(k,'');});});
          }else if(sleeping){
            var minutes=Math.max(1,Math.round((Date.now()-sleeping)/60000));
            add(box,'방금 깼어 · '+sleepDuration644(minutes),function(){saveCareQuick('',minutes);});
            add(box,'재던 시간 지우기',function(){storageRemove(sleepKey652());closeCareQuick();renderCareHome652();});
          }else{
            add(box,'지금 잠들었어',function(){
              if(!storageSet(sleepKey652(),String(Date.now()))){toast('이 기기에 시작 시각을 보관하지 못했어.');return;}
              closeCareQuick();renderCareHome652();toast('자는 시간을 재고 있어. 깨면 이 휴대폰에서 수면을 눌러 줘.');
            });
            add(box,'30분 잤어',function(){saveCareQuick('',30);});
            add(box,'1시간 잤어',function(){saveCareQuick('',60);});
            add(box,'2시간 잤어',function(){saveCareQuick('',120);});
          }
        }
        add(root,'시각이나 메모까지 자세히 적기 ›',function(){var type=q.type;closeCareQuick();openNursery(type);},'home-text-button');
      }
      function saveCareQuick(choice,amount){
        var q=state.careQuick;
        if(!careQuickCurrent652(q)||q.saved)return;
        var at=toKst(new Date(Date.now()-(q.type==='수면'&&sleepStart652()?0:q.ago)*60000)).toISOString();
        var draft={type:q.type,date:at.slice(0,10),time:at.slice(11,16),choice:choice,amount:String(amount||''),length:'',memo:'',pending:null};
        var payload,slept=q.type==='수면'?storageGet(sleepKey652()):null;
        try{payload=carePayload(draft);}catch(error){toast(errorMessage(error));return;}
        if(!queueCare(payload,draft,Date.now()+HOLD652)){toast('이 기기에 보관할 수 없어서 남기지 않았어. 저장 공간을 확인해 줘.');return;}
        q.saved=true;
        if(choice==='분유'&&amount)storageSet('ilkong_milk652_'+currentUserId(),String(amount));
        if(slept)storageRemove(sleepKey652());
        var owner=q.owner,key=careQueueKey(),id=payload.requestId;
        closeCareQuick();renderCareQueue();scheduleCareFlush(HOLD652+100);
        toast([q.type,choice,amount?q.type==='수면'?sleepDuration644(Number(amount)):amount+careUnit(q.type,choice):''].filter(Boolean).join(' ')+' 남겼어','되돌리기',function(){
          if(!state.session||state.session.token!==owner)return;
          var row=readCareQueue(key).find(function(item){return item.id===id;});
          if(!row||!careHeld652(row)||!patchCareRow(key,id,null)){toast('이미 공유됐어. 기록에서 지울 수 있어.');return;}
          if(slept)storageSet(sleepKey652(),slept);
          renderCareQueue();toast('되돌렸어. 공유하지 않았어.');
        },5000);
      }
      function bindCareQuick(){
        el('closeCareQuick').onclick=closeCareQuick;
        el('careQuick').onclick=function(e){if(e.target===this)closeCareQuick();};
        // 지난 시간만 다시 쓰고 서버에는 묻지 않는다.
        setInterval(function(){if(!document.hidden&&state.activeTab==='home')renderCareHome652();},60000);
        document.addEventListener('visibilitychange',function(){if(!document.hidden)renderCareHome652();});
      }
