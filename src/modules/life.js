      // 공유한 돌봄 글의 첫 줄만 사용한다. 한국 날짜를 통째로 세고, 오늘 깬 수면은 어제까지 잘라 쓴다.
      function lifeDays623(posts,birthDay,asOf){
        var end=calendarDay(asOf),born=calendarDay(birthDay),base=end-14;
        if(!isFinite(end)||!isFinite(born)||born>end)return null;
        var days=[],sleeps=[],seen=new Set(),skipped=0,overlap=false;
        for(var i=0;i<14;i++)days.push({
          date:new Date((base+i)*86400000).toISOString().slice(0,10),eligible:base+i>=born,
          milk:{count:0,missing:0,amount:0},food:{count:0,missing:0,amount:0},diaper:0,sleep:0
        });
        var clock=asOf===today()?careNow():'23:59';
        posts.forEach(function(p){
          if(!p||!['[육아] 수유','[육아] 수면','[육아] 기저귀'].includes(p.title))return;
          var n=calendarDay(p.recordDate)-base;
          if(!isFinite(n)||n<0||n>14||n+base<born||n===14&&p.title!=='[육아] 수면')return;
          if(p.id&&seen.has(p.id))return;
          if(p.id)seen.add(p.id);
          var first=typeof p.body==='string'?p.body.split(/\r?\n/,1)[0]:'';
          var row=/^(([01]\d|2[0-3]):([0-5]\d)) · (.+)$/.exec(first);
          if(!row||n===14&&row[1]>clock){skipped++;return;}
          var value=row[4];
          if(p.title==='[육아] 수면'){
            var sleep=/^([1-9]\d{0,3})분$/.exec(value);
            if(!sleep||Number(sleep[1])>1440){skipped++;return;}
            var wake=n*1440+Number(row[2])*60+Number(row[3]);
            var start=Math.max(wake-Number(sleep[1]),(born-base)*1440,0),stop=Math.min(wake,14*1440);
            if(start<stop)sleeps.push([start,stop]);
          }else if(p.title==='[육아] 기저귀'){
            if(['소변','대변','둘 다','교체'].includes(value))days[n].diaper++;
            else skipped++;
          }else{
            var feed=/^(분유|모유|혼합|이유식)(?: · (\d{1,8}(?:\.\d{1,3})?)(mL|g))?$/.exec(value);
            if(!feed){skipped++;return;}
            var food=feed[1]==='이유식',amount=feed[2],entry=food?days[n].food:days[n].milk;
            if(amount&&(amount.length>8||feed[3]!==(food?'g':'mL')||String(Number(amount))!==amount)){skipped++;return;}
            entry.count++;
            if(amount)entry.amount+=Math.round(Number(amount)*1000);
            else entry.missing++;
          }
        });
        // 정렬한 뒤 이미 센 구간을 제외하고, 남은 분을 각 날짜에 한 번씩만 배정한다.
        var through=0;
        sleeps.sort(function(a,b){return a[0]-b[0];}).forEach(function(span){
          if(span[0]<through)overlap=true;
          var cursor=Math.max(through,span[0]);
          while(cursor<span[1]){
            var index=Math.floor(cursor/1440),cut=Math.min(span[1],(index+1)*1440);
            days[index].sleep+=cut-cursor;
            cursor=cut;
          }
          through=Math.max(through,span[1]);
        });
        return {days:days,overlap:overlap,skipped:skipped};
      }
      function lifeTotal623(days,key){
        var t={size:0,days:0,count:0,amount:0,measured:0,missing:0};
        days.forEach(function(day){
          if(!day.eligible)return;
          t.size++;
          var val=day[key];
          if(typeof val==='number'){
            if(val)t.days++;
            t.count+=val;
          }else{
            if(val.count)t.days++;
            if(val.count>val.missing)t.measured++;
            t.count+=val.count;t.missing+=val.missing;t.amount+=val.amount;
          }
        });
        t.amount/=1000;
        return t;
      }
      // 서버와 같은 반올림 순서로 화면에 보이는 합계와 평균만 비교한다.
      function lifeAverage637(t,amount){
        return Math.round(amount?Math.round(t.amount*1000)/(10*t.days):t.count*100/t.days)/100;
      }
      function lifeHint637(pair,key){
        var a=pair[0],b=pair[1],hints=[],missing=a.missing||b.missing;
        function opposite(field){
          return (a[field]-b[field])*(lifeAverage637(a,field==='amount')-lifeAverage637(b,field==='amount'))<0;
        }
        if(a.days&&b.days&&(a.days!==b.days||a.size!==b.size)){
          var what=!missing&&a.amount!=null&&b.amount!=null&&opposite('amount')?'양':
            opposite('count')?(key==='sleep'?'시간':'횟수'):'';
          var less=what==='양'?a.amount>b.amount:a.count>b.count;
          hints.push(what?'기록한 날 수가 달라 '+what+'의 합계는 '+(less?'줄고 평균은 늘었어.':'늘고 평균은 줄었어.'):
            (a.days===b.days?'두 기간의 길이가 달라.':'기록한 날 수가 달라. 합계와 평균을 함께 봐 줘.'));
        }
        if(missing)hints.push('양을 적지 않은 기록이 있어 양 비교는 보류했어.');
        return hints.join(' ');
      }
      function renderLife623(root,posts,birthDay,asOf){
        var data=lifeDays623(posts,birthDay,asOf),node=duoNode,box=node('div','','lc623');
        root.replaceChildren(box);
        function note(message){box.append(node('p',message,'upload-note'));}
        if(!data)return note('출생일과 비교 날짜를 확인해 줘.');
        if(!data.days[13].eligible)return note('출생일부터 하루가 지나면 어제까지의 기록을 볼 수 있어.');
        var days=data.days,select=node('select','','life623-day'),body=node('div');
        select.setAttribute('aria-label','생활 기록 비교 기간');
        body.setAttribute('aria-live','polite');
        function date(day){return day.date.slice(5).replace('-','/');}
        function option(label,value){
          var opt=node('option',label);opt.value=String(value);select.append(opt);
        }
        option('어제까지 최근 7일과 이전 7일',-1);
        for(var i=13;i>6&&days[i].eligible;i--){
          var week='일월화수목금토'[new Date(days[i].date+'T00:00:00Z').getUTCDay()];
          option(week+'요일 · '+(days[i-7].eligible?date(days[i-7])+' ↔ ':'')+date(days[i]),i);
        }
        box.append(select,body);
        function draw(){
          var index=Number(select.value),weekly=index<0;
          var groups=weekly?[days.slice(0,7),days.slice(7)]:[[days[index-7]],[days[index]]];
          function pair(fn){
            var line=node('div','','lc-pair');
            groups.forEach(function(group,i){
              var cell=node('div');
              fn(cell,group,i);line.append(cell);
            });
            body.append(line);
          }
          body.replaceChildren();
          pair(function(cell,group,i){
            var valid=group.filter(function(d){return d.eligible;});
            var label=weekly?(i?'최근':'이전')+(valid.length?' '+valid.length+'일':''):(i?'선택일':'일주일 전');
            var range=valid.length?date(valid[0])+(valid.length>1?' ~ '+date(valid[valid.length-1]):''):'출생 전';
            cell.append(node('b',label),node('small',range));
          });
          [['milk','수유','mL'],['food','이유식','g'],['sleep','수면'],['diaper','기저귀']].forEach(function(row){
            var totals=groups.map(function(g){return lifeTotal623(g,row[0]);});
            var hint=weekly&&lifeHint637(totals,row[0]),time=row[0]==='sleep';
            var amount=row[2]&&totals.every(function(t){return !t.missing&&t.measured;});
            body.append(node('h4',row[1]));
            if(hint)body.append(node('p',hint,'lc-hint'));
            pair(function(cell,group,i){
              var t=totals[i],n=t.count;
              cell.setAttribute('role','group');
              cell.setAttribute('aria-label',row[1]+' · '+(weekly?(i?'최근':'이전'):(i?'선택일':'일주일 전')));
              var value=!t.size?'출생 전':!t.days?'미기록':row[2]?(t.measured?t.amount+' '+row[2]:'양 미입력'):
                row[0]==='diaper'?n+'회':(n>=60?Math.floor(n/60)+'시간':'')+(n%60?(n>=60?' ':'')+n%60+'분':'');
              if(weekly&&t.size)cell.append(node('small','기록 '+t.days+'/'+t.size+'일'));
              if(weekly&&t.days)cell.append(node('small','입력 합계'));
              cell.append(node('strong',weekly&&time&&n?n+'분':value));
              if(weekly&&time&&n>=60)cell.append(node('small',value));
              if(row[2]&&n){
                cell.append(node('small',n+'회'+(t.missing?' · 양 미입력 '+t.missing+'회':'')));
                if(t.measured&&t.measured<t.days)cell.append(node('small','양 기록 '+t.measured+'일'));
              }
              if(weekly&&t.days){
                cell.append(node('small','기록일 평균','lc-avg'));
                if(amount)cell.append(node('b',lifeAverage637(t,true)+' '+row[2]));
                cell.append(node(amount?'small':'b',lifeAverage637(t,false)+(time?'분':'회')));
              }
            });
          });
          if(typeof careExplain624==='function')careExplain624(body,index,groups);
        }
        select.onchange=draw;draw();
        if(!days[0].eligible)note('출생일부터 어제까지 기록할 수 있었던 날만 셌어.');
        if(data.overlap)note('겹친 수면 구간은 한 번만 더했어.');
        if(data.skipped)note('시각이나 형식을 확인하기 어려운 글 '+data.skipped+'건은 뺐어.');
        note('기록일 평균은 항목마다 기록한 날로만 나눴어. 미기록일은 0으로 세지 않아. 수유와 이유식은 입력한 양만 더했고, 수면은 한국 시간 자정에 나눴어. 하루·월 합계와 달리 형식이 맞는 예전 글도 포함해.');
      }
