      // Compare saved observations by metric. Never infer a measurement from the free-text note.
      var fetalReportJob=null;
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
        fetalReportJob=null;root.innerHTML='';root.hidden=true;
        if(!notes||!state.session||state.session.token!==noteState.owner)return;
        var token=state.session.token,metric=previous&&previous.token===token?previous.metric:'';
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
        var job=fetalReportJob={token:token,metric:chosen.key};
        head.append(duoNode('h3','일콩이 검진 변화'),picker);
        root.append(head,body);root.hidden=false;
        function draw(){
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
        }
        picker.onchange=draw;draw();
      }
