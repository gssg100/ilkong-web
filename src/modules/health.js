      var SUPPLEMENT_OPTIONS=['엽산','철분','비타민D','칼슘','오메가3','유산균'];
      var healthState={logs:[],startWeight:0,heightCm:0,bmi:0,gainRange:null,picked:[],loaded:false,owner:'',date:'',drafts:{},baseline:'',savedDates:{},loading:false,saving:false,loadSeq:0,loadError:'',saveError:''};

      function resetHealthContext(){
        var owner=String(state.session&&state.session.token||'');
        if(healthState.owner===owner) return;
        if(typeof resetPlanEditor==='function') resetPlanEditor();
        healthState.profileEdited=false;healthState.profileSaving=false;healthState.profileBase=null;healthState.profileLatest=null;
        healthState.owner=owner;healthState.logs=[];healthState.picked=[];healthState.drafts={};healthState.savedDates={};
        healthState.date='';healthState.baseline='';healthState.loaded=false;healthState.loading=false;healthState.saving=false;
        healthState.startWeight=0;healthState.heightCm=0;healthState.bmi=0;healthState.gainRange=null;healthState.birthPlan='';
        healthState.loadError='';healthState.saveError='';healthState.loadSeq++;
        if(owner&&typeof storageGet==='function'){
          try{healthState.drafts=JSON.parse(storageGet('ilkong_health_drafts_'+currentUserId())||'{}')||{};}catch(e){}
        }
        ['healthDate','healthWeight','healthSys','healthDia','healthMemo','healthStartWeight','healthHeight'].forEach(function(id){ if(el(id)) el(id).value=''; });
        setHealthSaving(false);
      }

      function openHealthSheet(){
        resetHealthContext();
        openOverlaySheet('healthSheet');
        var dateInput=el('healthDate');
        if(dateInput&&!dateInput.value) dateInput.value=today();
        fillHealthFormForDate();
        return loadHealthLogs();
      }

      function loadHealthLogs(){
        if(!state.session) return Promise.resolve(false);
        resetHealthContext();
        if(healthState.saving) return Promise.resolve(false);
        var token=state.session.token, sequence=++healthState.loadSeq;
        healthState.loading=true;healthState.loadError='';renderHealthFormState();
        return callApi('apiGetHealthLogsV470',[token],20000).then(unwrap).then(function(data){
          if(!state.session||state.session.token!==token||healthState.owner!==token||sequence!==healthState.loadSeq) return false;
          if(!data||!Array.isArray(data.logs))throw new Error('기록 응답을 확인할 수 없어.');
          if(healthState.loaded&&healthState.baseline) rememberHealthDraft();
          healthState.logs=(data&&data.logs)||[];
          healthState.startWeight=Number(data&&data.startWeight)||0;
          healthState.heightCm=Number(data&&data.heightCm)||0;
          healthState.bmi=Number(data&&data.bmi)||0;
          healthState.gainRange=(data&&data.gainRange)||null;
          healthState.loaded=true;
          healthState.profileLatest=data.profileBase;
          if(!healthState.profileEdited||!healthState.profileBase){
            healthState.profileBase=data.profileBase||{startWeight:String(data.startWeight||''),heightCm:String(data.heightCm||'')};
            el('healthStartWeight').value=healthState.profileBase.startWeight;
            el('healthHeight').value=healthState.profileBase.heightCm;
          }
          fillHealthFormForDate();
          renderHealthCharts();
          return true;
        }).catch(function(error){
          if(!state.session||state.session.token!==token||sequence!==healthState.loadSeq) return false;
          healthState.loadError=errorMessage(error);return false;
        }).then(function(result){
          if(state.session&&state.session.token===token&&sequence===healthState.loadSeq){healthState.loading=false;renderHealthFormState();}
          return result;
        });
      }

      function healthFormSnapshot(){
        return {weight:String(el('healthWeight').value||''),systolic:String(el('healthSys').value||''),diastolic:String(el('healthDia').value||''),memo:String(el('healthMemo').value||''),supplements:healthState.picked.slice()};
      }
      function healthLogSnapshot(log){
        return {weight:log&&log.weight!=null?String(log.weight):'',systolic:log&&log.systolic!=null?String(log.systolic):'',diastolic:log&&log.diastolic!=null?String(log.diastolic):'',memo:log&&log.memo||'',supplements:log&&Array.isArray(log.supplements)?log.supplements.slice():[]};
      }
      function healthFormSignature(value){
        return JSON.stringify([value.weight,value.systolic,value.diastolic,value.memo,value.supplements.slice().sort()]);
      }
      function rememberHealthDraft(){
        var date=healthState.date;
        if(!date) return;
        var snapshot=healthFormSnapshot();
        if(healthFormSignature(snapshot)!==healthState.baseline){
          var baseline=healthState.baseline?JSON.parse(healthState.baseline):['','','','',[]];
          snapshot.changedFields=['weight','systolic','diastolic','memo','supplements'].filter(function(key,index){
            var current=key==='supplements'?snapshot[key].slice().sort():snapshot[key];
            return JSON.stringify(current)!==JSON.stringify(baseline[index]);
          });
          var prior=healthState.drafts[date];
          snapshot.base=prior&&prior.base||healthState.baseline;
          snapshot.confirmedBase=prior?prior.confirmedBase:healthState.loaded;
          healthState.drafts[date]=snapshot;
        }
        else delete healthState.drafts[date];
        if(typeof persistHealthDrafts==='function')persistHealthDrafts();
      }
      function persistHealthDrafts(){
        if(!state.session||healthState.owner!==state.session.token)return;
        var key='ilkong_health_drafts_'+currentUserId();
        if(!Object.keys(healthState.drafts).length){storageRemove(key);return;}
        if(!storageSet(key,JSON.stringify(healthState.drafts)))toast('기기에 건강 초안을 보관하지 못했어. 닫기 전에 저장해 줘.');
      }
      function healthInputChanged(){
        healthState.saveError='';rememberHealthDraft();renderHealthFormState();renderHealthAlert();
      }
      function changeHealthDate(){
        if(healthState.saving){el('healthDate').value=healthState.date;return;}
        rememberHealthDraft();healthState.saveError='';fillHealthFormForDate();renderHealthAlert();
      }
      function shiftHealthDate(amount){
        if(healthState.saving) return;
        var value=String(el('healthDate').value||today());
        var date=new Date(value+'T12:00:00Z');
        if(!isFinite(date.getTime())) return;
        date.setUTCDate(date.getUTCDate()+amount);
        var next=date.toISOString().slice(0,10);
        if(amount>0&&next>today()) return;
        el('healthDate').value=next;changeHealthDate();
      }
      function healthToday(){
        if(healthState.saving) return;
        el('healthDate').value=today();changeHealthDate();
      }
      function setHealthSaving(busy){
        healthState.saving=busy;
        ['saveHealth','saveHealthBottom'].forEach(function(id){var button=el(id);if(button){button.disabled=busy;text(button,busy?'저장 중…':id==='saveHealth'?'저장':'이 날짜 기록 저장');}});
        document.querySelectorAll('#healthSheet input, #healthDateNav button, #healthSupplements button, #saveHealthProfile').forEach(function(node){node.disabled=busy;});
        renderHealthFormState();
      }
      function renderHealthFormState(){
        var summary=el('healthEntrySummary'), status=el('healthSaveStatus');
        if(!summary||!status) return;
        if(el('saveHealthProfile')){
          var locked=!!(healthState.profileSaving||healthState.saving||healthState.loading||!healthState.loaded||healthState.loadError||!healthState.profileBase);
          ['healthStartWeight','healthHeight','saveHealthProfile'].forEach(function(id){el(id).disabled=locked;});
          el('profileReload').disabled=!!(healthState.loading||healthState.profileSaving||healthState.saving);
          text(el('profileStatus'),healthState.loadError?'기준을 확인하지 못했어. 다시 불러와 줘.':healthState.profileSaving?'기준 저장 중…':healthState.loading?'기준 확인 중…':'변경한 항목만 저장해.');
        }
        var value=healthFormSnapshot(),date=String(el('healthDate').value||today());
        var dirty=!!healthState.baseline&&healthFormSignature(value)!==healthState.baseline;
        var dateLabel=date===today()?'오늘':date;
        text(summary,dateLabel+' 입력 · 몸무게 '+(value.weight?'입력함':'미입력')+' · 혈압 '+(value.systolic&&value.diastolic?'입력함':value.systolic||value.diastolic?'한쪽만 입력':'미입력')+' · 영양제 '+value.supplements.length+'개 선택');
        var message=healthState.saving?'서버에 저장 중…':healthState.saveError?'저장하지 못했어. 입력은 그대로야. '+healthState.saveError:
          dirty?'수정한 내용이 있어 · 아직 저장하지 않았어':healthState.loading?'저장된 기록을 확인하는 중…':
          healthState.loadError?'기존 기록을 확인하지 못했어. 다시 불러와 줘.':
          healthState.savedDates[date]?'저장됨 ✓':healthState.loaded&&(healthState.logs||[]).some(function(log){return log.date===date;})?'저장된 기록이야':'이 날짜에 저장된 기록이 없어';
        text(status,message);status.classList.toggle('health-unsaved',dirty||!!healthState.saveError||!!healthState.loadError);
        if(el('discardHealth'))el('discardHealth').classList.toggle('hidden',healthState.saving||healthState.loading||!healthState.drafts[date]);
        if(el('healthNextDay')) el('healthNextDay').disabled=healthState.saving||date>=today();
        if(el('healthRetry')) el('healthRetry').classList.toggle('hidden',!healthState.loadError||healthState.loading);
      }

      // 이미 그 날짜에 적어둔 값이 있으면 폼에 채워서 이어 쓰게 한다.
      function fillHealthFormForDate(){
        var target=String((el('healthDate')&&el('healthDate').value)||today());
        var found=null;
        healthState.logs.forEach(function(log){ if(log.date===target) found=log; });
        // 날짜별 폼은 그 날짜의 값만 표시한다. 기록이 없으면 이전 날짜 값까지 비운다.
        var baseline=healthLogSnapshot(found),draft=healthState.drafts&&healthState.drafts[target],value=Object.assign({},baseline);
        if(draft) (draft.changedFields||['weight','systolic','diastolic','memo','supplements']).forEach(function(key){value[key]=draft[key];});
        healthState.date=target;healthState.baseline=(!healthState.loaded&&draft&&draft.confirmedBase&&draft.base)||healthFormSignature(baseline);
        if(draft&&!draft.confirmedBase&&healthState.loaded){
          draft.base=healthState.baseline;draft.confirmedBase=true;
        }
        if(el('healthWeight')) el('healthWeight').value=value.weight;
        if(el('healthSys')) el('healthSys').value=value.systolic;
        if(el('healthDia')) el('healthDia').value=value.diastolic;
        if(el('healthMemo')) el('healthMemo').value=value.memo;
        healthState.picked=value.supplements.slice();
        renderSupplementPills();
        renderHealthFormState();
      }

      function renderSupplementPills(){
        var box=el('healthSupplements');
        if(!box) return;
        box.innerHTML='';
        SUPPLEMENT_OPTIONS.forEach(function(name){
          var on=healthState.picked.indexOf(name)>=0;
          var pill=document.createElement('button');
          pill.type='button'; pill.className='hl-pill'+(on?' on':'');
          pill.disabled=!!healthState.saving;
          pill.textContent=(on?'✓ ':'')+name;
          pill.setAttribute('aria-pressed',on?'true':'false');
          pill.addEventListener('click',function(){
            if(healthState.saving) return;
            var idx=healthState.picked.indexOf(name);
            if(idx>=0) healthState.picked.splice(idx,1); else healthState.picked.push(name);
            renderSupplementPills();
            healthInputChanged();
          });
          box.appendChild(pill);
        });
      }

      // 임신 후반 전자간증 신호를 놓치지 않도록 140/90 기준으로 알린다.
      function bloodPressureLevel(sys,dia){
        if(!sys&&!dia) return '';
        if(sys>=160||dia>=110) return 'severe';
        if(sys>=140||dia>=90) return 'high';
        if(sys>=130||dia>=85) return 'watch';
        return 'ok';
      }

      function renderHealthAlert(){
        var box=el('healthAlert');
        if(!box) return;
        if(!/^\d*$/.test(el('healthSys').value.trim())||!/^\d*$/.test(el('healthDia').value.trim())){
          box.className='labor-signal warn';text(box,'혈압은 각 칸에 정수로 입력해 줘.');return;
        }
        var sys=Number(String((el('healthSys')&&el('healthSys').value)||'').replace(/[^0-9]/g,''))||0;
        var dia=Number(String((el('healthDia')&&el('healthDia').value)||'').replace(/[^0-9]/g,''))||0;
        var level=bloodPressureLevel(sys,dia);
        if(level==='severe'){
          box.className='labor-signal on';
          box.innerHTML='🚨 <strong>혈압이 많이 높아요 ('+sys+'/'+dia+')</strong><br>지금 바로 의료진에게 연락하세요';
        } else if(level==='high'){
          box.className='labor-signal on';
          box.innerHTML='⚠️ <strong>혈압이 높아요 ('+sys+'/'+dia+')</strong><br>140/90 이상이에요. 검진 때 꼭 이야기하고, 두통·시야 번쩍임·윗배 통증·갑작스러운 부종이 있으면 바로 연락하세요';
        } else if(level==='watch'){
          box.className='labor-signal warn';
          box.innerHTML='혈압이 조금 올라가 있어요 ('+sys+'/'+dia+') · 며칠 더 지켜봐요';
        } else {
          box.className='labor-signal hidden'; box.innerHTML='';
        }
      }

      function saveHealthLog(){
        if(!state.session||healthState.saving||healthState.profileSaving) return Promise.resolve(false);
        var token=state.session.token;
        var invalid=['healthWeight','healthSys','healthDia'].find(function(id){
          var raw=el(id).value;
          return raw!==''&&!(id==='healthWeight'?/^\d+(?:\.\d+)?$/:/^\d+$/).test(raw.trim());
        });
        if(invalid){
          healthState.saveError=invalid==='healthWeight'?'몸무게는 숫자와 소수점으로 입력해 줘.':'혈압은 정수로 입력해 줘.';
          renderHealthFormState();el(invalid).focus();return Promise.resolve(false);
        }
        var payload={
          date:String((el('healthDate')&&el('healthDate').value)||today()),
          weight:String((el('healthWeight')&&el('healthWeight').value)||'').trim(),
          systolic:String((el('healthSys')&&el('healthSys').value)||'').trim(),
          diastolic:String((el('healthDia')&&el('healthDia').value)||'').trim(),
          supplements:healthState.picked.slice(),
          memo:String((el('healthMemo')&&el('healthMemo').value)||'').trim()
        };
        if(!el('healthDate').value){ toast('먼저 기록 날짜를 골라 줘.');return; }
        var keys=['weight','systolic','diastolic','memo','supplements'];
        var savedDraft=healthState.drafts[payload.date];
        var original=JSON.parse(savedDraft&&savedDraft.base||healthState.baseline||'["","","","",[]]');
        var baseline=JSON.parse(healthState.baseline||'["","","","",[]]');
        var labels=['몸무게','수축기','이완기','메모','영양제'];
        payload.changedFields=[];payload.base={};
        keys.forEach(function(key,i){
          var current=key==='supplements'?payload[key].slice().sort():payload[key];
          if(JSON.stringify(current)!==JSON.stringify(baseline[i])){
            payload.changedFields.push(key);
            payload.base[key]=original[i];
          }
        });
        if(!payload.changedFields.length){
          toast('변경한 내용이 없어.'); return;
        }
        if(!healthState.loaded||healthState.loading||healthState.loadError){
          toast('기존 기록을 먼저 확인해 줘. 입력한 내용은 유지할게.');return Promise.resolve(false);
        }
        var removed=payload.changedFields.filter(function(key){return payload[key]===''&&baseline[keys.indexOf(key)]!=='';});
        if(removed.length&&!confirm(removed.map(function(k){return labels[keys.indexOf(k)];}).join(' · ')+' 값을 지울까?'))return Promise.resolve(false);
        var overlaps=payload.changedFields.filter(function(key){
          var i=keys.indexOf(key);return JSON.stringify(original[i])!==JSON.stringify(baseline[i]);
        });
        if(overlaps.length){
          var msg=overlaps.map(function(key){
            var i=keys.indexOf(key);return labels[i]+' · 최신 '+(String(baseline[i])||'비어 있음')+' / 내 입력 '+(String(payload[key])||'비어 있음');
          }).join('\n');
          if(!confirm(msg+'\n내 입력으로 저장할까? 취소하면 초안을 유지해.'))return;
          overlaps.forEach(function(key){payload.base[key]=baseline[keys.indexOf(key)];});
        }
        healthState.saveError='';setHealthSaving(true);
        return callApi('apiSaveHealthLogV470',[token,payload],20000).then(unwrap).then(function(result){
          if(!state.session||state.session.token!==token||healthState.owner!==token) return false;
          var existing=healthState.logs.filter(function(log){return log.date===payload.date;})[0]||{};
          var saved=Object.assign({},existing,{date:payload.date,weight:payload.weight?Number(payload.weight):null,systolic:payload.systolic?Number(payload.systolic):null,diastolic:payload.diastolic?Number(payload.diastolic):null,memo:payload.memo,supplements:payload.supplements});
          if(result&&result.log) saved=result.log;
          healthState.logs=healthState.logs.filter(function(log){return log.date!==payload.date;}).concat([saved]).sort(function(a,b){return a.date<b.date?-1:a.date>b.date?1:0;});
          delete healthState.drafts[payload.date];if(typeof persistHealthDrafts==='function')persistHealthDrafts();healthState.savedDates[payload.date]=Date.now();
          fillHealthFormForDate();renderHealthCharts();
          toast('건강 기록을 저장했어 🩺');
          return true;
        }).catch(function(error){
          if(state.session&&state.session.token===token&&healthState.owner===token){healthState.saveError=errorMessage(error);rememberHealthDraft();
            if(error.code==='CONFLICT'){setHealthSaving(false);return loadHealthLogs().then(function(){return false;});}
            toast('저장하지 못했어: '+healthState.saveError);}
          return false;
        }).then(function(result){if(state.session&&state.session.token===token&&healthState.owner===token) setHealthSaving(false);return result;});
      }

      function saveHealthProfile(){
        var base=healthState.profileBase;
        if(!state.session||!base||!healthState.loaded||healthState.loadError||healthState.loading||healthState.saving||healthState.profileSaving)return;
        var token=state.session.token, payload={startWeight:el('healthStartWeight').value,heightCm:el('healthHeight').value,base:base};
        var fields=['startWeight','heightCm'];
        if(healthState.profileLatest&&fields.some(function(key){return healthState.profileLatest[key]!==base[key]&&payload[key]!==base[key];})){
          text(el('profileStatus'),'다른 기기의 최신 기준과 달라. 최신 기준을 다시 불러와 줘.');return;
        }
        payload.changedFields=fields.filter(function(key){return payload[key]!==base[key];});
        if(!payload.changedFields.length){toast('변경한 기준이 없어.');return;}
        if(fields.some(function(key){return payload[key]!==''&&!/^\d+(?:\.\d+)?$/.test(payload[key]);})){
          toast('몸무게와 키는 숫자로 입력해 줘.');return;
        }
        if(payload.changedFields.some(function(key){return !payload[key];})&&!confirm('비운 기준값을 삭제할까?'))return;
        function current(){return state.session&&state.session.token===token&&healthState.owner===token;}
        healthState.profileSaving=true;renderHealthFormState();
        return callApi('apiSaveHealthProfileV470',[token,payload],20000).then(unwrap).then(function(){
          if(!current())return;
          healthState.profileEdited=false;healthState.profileSaving=false;toast('변경한 기준을 저장했어.');
          return loadHealthLogs();
        }).catch(function(error){
          if(!current())return;
          healthState.profileSaving=false;renderHealthFormState();
          var message='저장하지 못했어. '+errorMessage(error);
          if(error.code==='CONFLICT'){
            message+=' 내 입력은 유지했어. 최신 기준을 다시 불러온 뒤 수정해 줘.';
            healthState.loadError=message;renderHealthFormState();
          }
          text(el('profileStatus'),message);toast(message);
        });
      }

      // 임신 중 권장 증가 범위는 아기가 태어난 뒤에는 맞지 않는 기준이다.
      function pregnancyWeightGuide(){
        var p=state.home&&state.home.app&&state.home.app.pregnancy;
        return !(p&&p.phase==='BORN');
      }
      function renderHealthCharts(){
        renderHealthAlert();
        var points=healthState.logs.filter(function(log){ return log.weight!=null; })
          .map(function(log){ return {date:log.date,value:Number(log.weight)}; });
        var box=el('healthWeightBox');
        el('healthProfileHint').classList.toggle('hidden',!pregnancyWeightGuide());
        var note=el('healthGainNote');
        if(note){
          if(!pregnancyWeightGuide()) note.textContent='';
          else if(healthState.gainRange&&healthState.gainRange.label&&healthState.startWeight){
            var gained=points.length?(points[points.length-1].value-healthState.startWeight):0;
            note.textContent='· 임신 전 '+healthState.startWeight+'kg('+healthState.gainRange.label+') · 권장 +'+healthState.gainRange.low+'~'+healthState.gainRange.high+'kg'
              +(points.length?(' · 지금 '+(gained>=0?'+':'')+gained.toFixed(1)+'kg'):'');
          } else { note.textContent='· 임신 전 몸무게·키를 넣으면 권장 범위도 같이 보여줘'; }
        }
        if(box){
          if(points.length<2){ box.classList.add('hidden'); }
          else { box.classList.remove('hidden'); drawHealthWeightChart(points); }
        }

        var bpBox=el('healthBpBox'), bpList=el('healthBpList');
        var bps=healthState.logs.filter(function(log){ return log.systolic!=null||log.diastolic!=null; }).slice(-10).reverse();
        if(bpBox&&bpList){
          if(!bps.length){ bpBox.classList.add('hidden'); bpList.innerHTML=''; }
          else {
            bpBox.classList.remove('hidden');
            bpList.innerHTML=bps.map(function(log){
              var level=bloodPressureLevel(Number(log.systolic||0),Number(log.diastolic||0));
              var cls=(level==='high'||level==='severe')?' high':'';
              return '<div class="bp-row'+cls+'"><span>'+escapeHtml(log.date)+'</span><span>'+escapeHtml(String(log.systolic||'-'))+' / '+escapeHtml(String(log.diastolic||'-'))+'</span><span>'+(level==='severe'?'매우 높음':level==='high'?'높음':level==='watch'?'주의':'정상')+'</span></div>';
            }).join('');
          }
        }
      }

      // 체중 선 + 권장 증가 범위 밴드를 함께 그린다.
      function drawHealthWeightChart(points){
        var canvas=el('healthWeightChart');
        if(!canvas) return;
        var ratio=window.devicePixelRatio||1;
        var w=canvas.clientWidth||300, h=170;
        canvas.width=Math.max(1,Math.round(w*ratio)); canvas.height=Math.round(h*ratio);
        var ctx=canvas.getContext('2d'); if(!ctx) return;
        ctx.setTransform(1,0,0,1,0,0); ctx.scale(ratio,ratio); ctx.clearRect(0,0,w,h);
        var styles=getComputedStyle(document.documentElement);
        var accent=(styles.getPropertyValue('--accent')||'#71806b').trim()||'#71806b';
        var muted=(styles.getPropertyValue('--muted')||'#7d746b').trim()||'#7d746b';

        var values=points.map(function(pt){ return pt.value; });
        var min=Math.min.apply(null,values), max=Math.max.apply(null,values);
        var band=null;
        if(pregnancyWeightGuide()&&healthState.startWeight&&healthState.gainRange&&healthState.gainRange.high){
          band={low:healthState.startWeight+Number(healthState.gainRange.low),high:healthState.startWeight+Number(healthState.gainRange.high)};
          min=Math.min(min,healthState.startWeight); max=Math.max(max,band.high);
        }
        var pad=(max-min)*0.15||1; min-=pad; max+=pad;
        var left=38,right=10,top=12,bottom=22;
        var plotW=w-left-right, plotH=h-top-bottom;
        function yOf(v){ return top+plotH-(v-min)/(max-min)*plotH; }
        function xOf(i){ return left+(points.length<2?plotW/2:plotW*i/(points.length-1)); }

        if(band){
          ctx.fillStyle='rgba(113,128,107,0.14)';
          var yHigh=yOf(band.high), yLow=yOf(band.low);
          ctx.fillRect(left,yHigh,plotW,Math.max(1,yLow-yHigh));
          ctx.strokeStyle='rgba(113,128,107,0.45)'; ctx.setLineDash([4,3]); ctx.lineWidth=1;
          ctx.beginPath(); ctx.moveTo(left,yHigh); ctx.lineTo(w-right,yHigh); ctx.stroke();
          ctx.beginPath(); ctx.moveTo(left,yLow); ctx.lineTo(w-right,yLow); ctx.stroke();
          ctx.setLineDash([]);
        }

        ctx.font='10px sans-serif'; ctx.fillStyle=muted; ctx.strokeStyle=muted; ctx.lineWidth=0.5;
        for(var g=0;g<3;g++){
          var gv=min+(max-min)*g/2, gy=yOf(gv);
          ctx.globalAlpha=0.35; ctx.beginPath(); ctx.moveTo(left,gy); ctx.lineTo(w-right,gy); ctx.stroke(); ctx.globalAlpha=1;
          ctx.fillText(gv.toFixed(1),4,gy+3);
        }

        ctx.strokeStyle=accent; ctx.lineWidth=2; ctx.beginPath();
        points.forEach(function(pt,i){ var x=xOf(i), y=yOf(pt.value); if(i===0) ctx.moveTo(x,y); else ctx.lineTo(x,y); });
        ctx.stroke();
        ctx.fillStyle=accent;
        points.forEach(function(pt,i){ ctx.beginPath(); ctx.arc(xOf(i),yOf(pt.value),2.5,0,Math.PI*2); ctx.fill(); });

        ctx.fillStyle=muted;
        if(points.length){
          ctx.fillText(points[0].date.slice(5),left,h-6);
          if(points.length>1){
            var lastLabel=points[points.length-1].date.slice(5);
            ctx.fillText(lastLabel,w-right-ctx.measureText(lastLabel).width,h-6);
          }
        }
      }

      // ===== 출산 계획서 =====
      var BIRTH_PLAN_QUESTIONS=[
        {key:'pain',q:'진통 완화',opts:['무통 주사 원해요','되도록 자연스럽게','상황 보고 결정']},
        {key:'partner',q:'분만실 동반',opts:['남편 함께','상황에 따라','혼자가 편해요']},
        {key:'delivery',q:'분만 방식 선호',opts:['자연분만 희망','제왕절개 예정','의료진 판단 따름']},
        {key:'cord',q:'탯줄 자르기',opts:['아빠가 자르기','의료진에게','정하지 않음']},
        {key:'skin',q:'태어난 직후',opts:['바로 캥거루케어','닦고 나서','의료진 판단']},
        {key:'feed',q:'수유 계획',opts:['모유 먼저','분유 병행','정하지 않음']}
      ];

      var planEditor={seq:0};
      function resetPlanEditor(){
        planEditor={seq:planEditor.seq+1};
        el('birthPlanFree').value='';el('birthPlanChoices').replaceChildren();
        text(el('birthPlanStatus'),'');text(el('planDraftHint'),'변경한 내용은 이 기기에 임시 보관해. 저장하면 둘이 함께 볼 수 있어.');
      }
      function openBirthPlan(){
        if(!state.session)return;
        resetHealthContext();
        openOverlaySheet('birthPlanSheet','moreSheet');
        if(planEditor.busy){renderBirthPlan();return;}
        if(!planEditor.dirty)recoverPlan();
        if(planEditor.dirty)text(el('planDraftHint'),'이 기기의 초안과 최신 계획을 비교하고 있어.');
        loadBirthPlan();
      }
      function loadBirthPlan(){
        if(!state.session||planEditor.busy)return;
        var token=state.session.token, seq=++planEditor.seq;
        planEditor.ready=false;planEditor.busy=true;planEditor.message='기존 계획을 확인하는 중…';renderBirthPlan();
        return callApi('apiGetHealthLogsV470',[token],20000).then(unwrap).then(function(data){
          if(!state.session||state.session.token!==token||planEditor.seq!==seq)return;
          if(!data||typeof data.birthPlan!=='string')throw new Error('기존 계획을 확인하지 못했어.');
          var latest=JSON.parse(data.birthPlan||'{}');
          if(!latest||typeof latest!=='object'||Array.isArray(latest))throw new Error('기존 계획의 형식을 확인해 줘.');
          var old=planEditor.base||{}, draft=planEditor.draft||{}, merged=Object.assign({},latest);
          var fields=BIRTH_PLAN_QUESTIONS.concat([{key:'free',q:'그 밖에 남길 말'}]);
          var conflicts=[];
          if(planEditor.dirty)fields.forEach(function(item){
            var key=item.key, mine=draft[key]||'', original=old[key]||'', other=latest[key]||'';
            if(mine===original)return;
            if(mine!==other&&(original!==other||(planEditor.conflicts||[]).some(function(f){return f.key===key;})))conflicts.push(item);
            merged[key]=mine;
          });
          planEditor.raw=data.birthPlan;planEditor.base=latest;planEditor.draft=merged;
          planEditor.conflicts=conflicts;planEditor.ready=true;planEditor.busy=false;
          planEditor.message=conflicts.length?'같은 칸을 수정했어. 남길 내용을 선택해 줘.':planEditor.dirty?'최신 계획과 합쳤어. 확인한 뒤 저장해 줘.':'함께 저장한 계획을 확인했어.';
          renderBirthPlan();
        }).catch(function(error){
          if(!state.session||state.session.token!==token||planEditor.seq!==seq)return;
          planEditor.busy=false;planEditor.ready=false;planEditor.message='기존 계획 확인 실패 · '+errorMessage(error);renderBirthPlan();
        });
      }
      function updatePlanState(){
        if(planEditor.dirty&&!planEditor.busy)rememberPlan();
        var blocked=!planEditor.ready||planEditor.busy||(planEditor.conflicts||[]).length>0;
        el('birthPlanFree').disabled=blocked;
        el('saveBirthPlan').disabled=blocked||!planEditor.dirty;
        text(el('birthPlanStatus'),planEditor.message||'변경한 내용이 있어. 저장하면 두 사람이 볼 수 있어.');
        el('birthPlanRetry').classList.toggle('hidden',!!(planEditor.busy||planEditor.ready));
      }
      function renderBirthPlan(){
        var box=el('birthPlanChoices'), saved=planEditor.draft||{};
        box.replaceChildren(); updatePlanState();
        el('birthPlanFree').value=saved.free||'';
        (planEditor.conflicts||[]).forEach(function(item){
          var title=document.createElement('strong');title.textContent=item.q;box.appendChild(title);
          ['최신 내용','내 입력'].forEach(function(label,index){
            var b=document.createElement('button');b.type='button';b.className='secondary family-option';
            var v=(index?saved:planEditor.base)[item.key]||'';
            b.textContent=label+' · '+(v||'비어 있음');b.disabled=planEditor.busy;
            b.onclick=function(){
              saved[item.key]=v;planEditor.conflicts=planEditor.conflicts.filter(function(f){return f!==item;});
              if(!planEditor.conflicts.length)planEditor.message='선택한 내용을 확인한 뒤 저장해 줘.';
              renderBirthPlan();
            };box.appendChild(b);
          });
        });
        if(!planEditor.ready&&!planEditor.draft)return;
        BIRTH_PLAN_QUESTIONS.forEach(function(item){
          var wrap=document.createElement('div');wrap.className='plan-q';
          var title=document.createElement('strong');title.textContent=item.q;
          var opts=document.createElement('div');opts.className='plan-opts';
          item.opts.forEach(function(opt){
            var pill=document.createElement('button');pill.type='button';pill.disabled=el('birthPlanFree').disabled;
            pill.className='hl-pill'+(saved[item.key]===opt?' on':'');pill.textContent=opt;
            pill.setAttribute('aria-pressed',String(saved[item.key]===opt));
            pill.onclick=function(){
              saved[item.key]=saved[item.key]===opt?'':opt;planEditor.dirty=true;planEditor.message='';renderBirthPlan();
            };
            opts.appendChild(pill);
          });
          wrap.append(title,opts);box.appendChild(wrap);
        });
      }
      function saveBirthPlanNow(){
        if(!state.session||!planEditor.ready||planEditor.busy||!planEditor.dirty||planEditor.conflicts.length)return;
        var token=state.session.token,seq=++planEditor.seq;
        var raw=JSON.stringify(Object.assign({},planEditor.draft,{free:el('birthPlanFree').value.trim()}));
        planEditor.busy=true;planEditor.message='저장 중…';renderBirthPlan();
        return callApi('apiSaveBirthPlanV470',[token,raw,planEditor.raw],20000).then(unwrap).then(function(){
          if(!state.session||state.session.token!==token||planEditor.seq!==seq)return;
          planEditor.base=JSON.parse(raw);planEditor.draft=JSON.parse(raw);planEditor.raw=raw;
          var cleared=removeDeviceDraft(familyDraftKey('plan'))||storageSet(familyDraftKey('plan'),'');
          text(el('planDraftHint'),cleared?'두 사람이 함께 보는 최신 계획이야.':'이 기기에서 초안을 지우지 못했어. 로그아웃할 때 삭제해 줘.');
          planEditor.busy=false;planEditor.dirty=false;planEditor.message='저장됨 ✓';renderBirthPlan();
        }).catch(function(error){
          if(!state.session||state.session.token!==token||planEditor.seq!==seq)return;
          planEditor.busy=false;
          if(error.code==='CONFLICT')return loadBirthPlan();
          planEditor.message='저장 실패 · 입력은 그대로 있어. '+errorMessage(error);renderBirthPlan();
        });
      }

      // --- 화면 테마 ---
