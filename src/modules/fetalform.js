      // 한 검진에서 측정한 값만 한 묶음으로 저장한다. 병원 기준 주수와 백분위는 직접 입력한 값이다.
      var fetalFormFields=[
        ['efw','추정 체중','g'],['crl','머리엉덩길이','mm'],['bpd','머리 가로폭','mm'],
        ['hc','머리둘레','mm'],['ac','배둘레','mm'],['fl','허벅지뼈 길이','mm'],['fhr','심박수','회/분']
      ];
      var fetalFormKeys=['week','day','ref'];
      fetalFormFields.forEach(function(field){
        fetalFormKeys.push(field[0]);if(field[0]!=='fhr')fetalFormKeys.push(field[0]+'P');
      });
      function fetalFormParse(raw){
        if(!raw)return {};
        try{
          var value=JSON.parse(raw);
          if(value&&typeof value==='object'&&!Array.isArray(value)&&Object.keys(value).every(function(k){
            return fetalFormKeys.indexOf(k)!==-1&&typeof value[k]==='string';
          }))return value;
        }catch(e){}
        return null;
      }
      function fetalFormText(raw){
        var v=fetalFormParse(raw),parts=[];
        if(!v)return '수치 형식을 확인해 줘.';
        if(v.week||v.day)parts.push((v.week||'?')+'주 '+(v.day||'?')+'일');
        fetalFormFields.forEach(function(field){
          var k=field[0],p=v[k+'P'];
          if(v[k]||p)parts.push(field[1]+' '+(v[k]||'?')+' '+field[2]+(p?' ('+p+'백분위)':''));
        });
        if(v.ref)parts.push(v.ref);
        return parts.join(' · ');
      }
      function fetalFormId(k){return 'fetal'+k.charAt(0).toUpperCase()+k.slice(1);}
      function mountFetalForm(){
        var root=el('fetalForm');
        if(!root||root.dataset.bound)return;
        root.dataset.bound='yes';
        root.addEventListener('input',function(event){
          if(noteState.busy||noteState.loading||!state.session||state.session.token!==noteState.owner)return;
          text(el('fetalFormMessage'),'');
          if(event.target!==el('fetalConfirmed')){
            if(noteState.merge)clearNoteMerge();
            noteState.error='';storeNoteDraft();renderNoteFormState();
          }
        });
      }
      function readFetalForm(){
        if(noteState.unreadableFetal)return noteState.unreadableFetal;
        var data={};
        fetalFormKeys.forEach(function(k){
          var raw=el(fetalFormId(k)).value.trim();
          if(raw)data[k]=raw;
        });
        return Object.keys(data).length?JSON.stringify(data):'';
      }
      function fillFetalForm(raw,saved){
        mountFetalForm();
        var v=fetalFormParse(raw);
        noteState.unreadableFetal=!v||v.ref&&['Hadlock','INTERGROWTH','WHO'].indexOf(v.ref)===-1?raw:'';
        fetalFormKeys.forEach(function(k){el(fetalFormId(k)).value=v&&v[k]||'';});
        el('fetalMore').open=!!v&&fetalFormFields.slice(1).some(function(f){return !!(v[f[0]]||v[f[0]+'P']);});
        el('fetalConfirmed').checked=!!(raw&&saved);
        text(el('fetalFormMessage'),noteState.unreadableFetal?'이 기기에서 읽을 수 없는 측정값이 있어. 업데이트 후 다시 열어 줘.':'');
        var date=el('noteDate').value;
        text(el('fetalDateLabel'),!date?'위에서 실제 검사일을 먼저 골라 줘.':date>today()?'예정일에는 수치를 저장할 수 없어. 위에서 검사일을 골라 줘.':date+'에 실제로 검사한 수치야.');
      }
      function checkFetalFields(v){
        if(!v)return ['efw','측정값 형식을 확인해 줘.'];
        if(!!v.week!==!!v.day)return [v.week?'day':'week','주와 일을 함께 적어 줘. 추가 일수가 없으면 0일이야.'];
        if(v.week&&(!/^\d{1,2}$/.test(v.week)||Number(v.week)>45))return ['week','주수는 0~45 사이 정수로 적어 줘.'];
        if(v.day&&!/^[0-6]$/.test(v.day))return ['day','추가 일수는 0~6 사이로 적어 줘.'];
        var count=0;
        for(var i=0;i<fetalFormFields.length;i++){
          var f=fetalFormFields[i],k=f[0],n=v[k],p=v[k+'P'],max=k==='efw'?9999:k==='fhr'?399:999;
          if(n){
            var pattern=f[2]==='mm'?/^\d{1,3}(\.\d{1,2})?$/:/^\d{1,4}$/;
            if(!pattern.test(n)||Number(n)<=0||Number(n)>max)return [k,f[1]+'은 '+f[2]+' 단위로 0보다 크고 '+max+' 이하인 '+(f[2]==='mm'?'숫자(소수 둘째 자리까지)':'정수')+'를 적어 줘.'];
            count++;
          }
          if(p){
            if(!n)return [k,f[1]+'의 백분위와 함께 측정값도 적어 줘.'];
            var rank=Number(p.replace(/^[<>]/,''));
            if(!/^[<>]?\d{1,3}(\.\d{1,2})?$/.test(p)||rank>100||p[0]==='<'&&rank===0||p[0]==='>'&&rank===100){
              return [k+'P',f[1]+' 백분위를 다시 확인해 줘. 0~100 사이로 적고, 미만 또는 초과일 때만 앞에 < 또는 >를 붙여 줘.'];
            }
          }
        }
        if(!count)return ['efw','측정값을 하나 이상 적거나 검진 수치 칸을 비워 줘.'];
        return null;
      }
      function checkFetalForm(data){
        var saved=JSON.parse(noteState.baseline||'{}').fetal||'';
        if(noteState.unreadableFetal){toast('측정값을 읽지 못했어. 업데이트 후 다시 열어 줘.');return false;}
        if(!data.fetal){
          if(!saved)return true;
          if(!confirm('이 검진의 일콩이 측정값을 모두 지울까?'))return false;
          data.fetal='';return true;
        }
        var error=data.checkupDate>today()?['confirmed','미래 날짜에는 수치를 넣을 수 없어. 실제 검사일을 선택해 줘.']:checkFetalFields(fetalFormParse(data.fetal));
        if(!error&&!el('fetalConfirmed').checked)error=['confirmed','위의 검진 날짜가 실제 검사일인지 확인해 줘.'];
        if(!error)return true;
        var input=el(fetalFormId(error[0]));
        el('noteResultDetails').open=true;
        if(el('fetalMore').contains(input))el('fetalMore').open=true;
        text(el('fetalFormMessage'),error[1]);toast(error[1]);input.focus();
        return false;
      }
