      // 성장 글의 지정된 줄만 읽는다. 키는 재는 방법이 같을 때만 같은 계열이다.
      function growthReadings623(posts,birthDay){
        var sets=[[],[],[],[],[]],ignored=0,start=calendarDay(birthDay),now=today(),clock=careNow();
        function valid(n){return !n||/^(0|[1-9]\d*)(\.\d{1,3})?$/.test(n)&&Number(n)>0;}
        posts.forEach(function(p){
          if(!p||p.title!=='[육아] 성장'||p.status==='삭제')return;
          var day=p.recordDate,age=calendarDay(day)-start;
          if(typeof day!=='string'||!(age>=0)||day>now||typeof p.body!=='string'){ignored++;return;}
          var lines=p.body.split(/\r?\n/,2);
          var a=/^((?:[01]\d|2[0-3]):[0-5]\d)(?: · ([\d.]{1,8})kg)?(?: · ([\d.]{1,8})cm)?(?: · 머리둘레 ([\d.]{1,8})cm)?$/.exec(lines[0]);
          if(!a||day===now&&a[1]>clock||!a[2]&&!a[3]&&!a[4]||a[4]&&(a[2]||a[3])||!a.slice(2).every(valid)){ignored++;return;}
          var info=/^\[측정\] (병원|집|장소 미상) · (누운 키|선 키|방식 미상)(?: · 머리둘레 ([\d.]{1,8})cm)?$/.exec(lines[1]||'');
          if(a[4]&&!info||info&&(!valid(info[3])||a[4]&&info[3])){ignored++;return;}
          var time=a[1],at=age*1440+Number(time.slice(0,2))*60+Number(time.slice(3));
          function add(i,v){
            if(v)sets[i].push({day:day,time:time,age:age,at:at,value:Number(v),place:info?info[1]:'장소 미상'});
          }
          add(0,a[2]);add(!info||info[2]==='방식 미상'?3:info[2]==='누운 키'?1:2,a[3]);
          add(4,a[4]||info&&info[3]);
        });
        sets.forEach(function(rows){
          rows.sort(function(a,b){return b.at-a.at;});
          rows.forEach(function(r,i){
            if(i&&r.at===rows[i-1].at)r.duplicate=rows[i-1].duplicate=true;
          });
        });
        return {sets:sets,ignored:ignored};
      }
      function growthPlot623(rows){
        function svg(tag,attrs){
          var n=document.createElementNS('http://www.w3.org/2000/svg',tag);
          Object.keys(attrs).forEach(function(k){n.setAttribute(k,attrs[k]);});return n;
        }
        var graph=svg('svg',{viewBox:'0 0 300 140','aria-hidden':'true'}),first=rows[rows.length-1],last=rows[0];
        function label(x,y,value,anchor){
          var n=svg('text',{x:x,y:y,'text-anchor':anchor||'middle'});
          if(x===60&&value.length>7)n.setAttribute('font-size',String(90/value.length));
          n.textContent=value;graph.append(n);
        }
        var min=first.value,max=min;
        rows.forEach(function(r){min=Math.min(min,r.value);max=Math.max(max,r.value);});
        var margin=Math.max((max-min)/8,max*.05,.001);
        var scale=Math.pow(10,Math.floor(Math.log10(margin)));
        min=Math.max(0,Math.floor((min-margin)/scale)*scale);max=Math.ceil((max+margin)/scale)*scale;
        [0,.5,1].forEach(function(f){
          var y=108-94*f;
          graph.append(svg('line',{x1:65,x2:291,y1:y,y2:y,stroke:'var(--line)'}));
          label(60,y+4,String(Number((min+(max-min)*f).toFixed(3))),'end');
        });
        var dots=[],points=rows.map(function(r,i){
          var x=rows.length===1?178:65+226*(r.at-first.at)/(last.at-first.at);
          var y=108-94*(r.value-min)/(max-min);
          dots.push(svg('circle',{cx:x,cy:y,r:i?3:5,fill:'var(--accent)',stroke:'var(--card)'}));
          return x+','+y;
        });
        if(rows.length>1){
          graph.append(svg('polyline',{fill:'none',stroke:'var(--accent)','stroke-width':2,points:points.join(' ')}));
          var field=first.day===last.day?'time':'day';
          label(65,132,first[field],'start');label(291,132,last[field],'end');
        }else label(178,132,last.day);
        dots.reverse().forEach(function(n){graph.append(n);});return graph;
      }
      function growthPair626(rows,index){
        return index!==3&&rows.length>1&&!rows[0].duplicate&&!rows[1].duplicate&&rows[0].day!==rows[1].day;
      }
      function renderGrowth623(root,posts,birthDay,verified,preview){
        var data=growthReadings623(posts,birthDay),sets=data.sets,labels=['몸무게','누운 키','선 키','키 (방식 미상)','머리둘레'];
        var head=duoNode('div','','gr-head'),select=duoNode('select'),body=duoNode('div'),chosen=-1;
        head.append(duoNode('h3','성장곡선'));root.replaceChildren(head,note('우리 아이 측정 추이 · 같은 방법으로 잰 값끼리 비교해.'),body);
        function note(s){return duoNode('p',s,'upload-note');}
        if(data.ignored)root.append(note('날짜·시각이나 측정값을 확인할 수 없는 기록 '+data.ignored+'건은 제외했어.'));
        var preferred=-1;
        sets.forEach(function(rows,i){
          if(!rows.length)return;
          var valid=verified&&growthPair626(rows,i);
          var option=duoNode('option',labels[i]+(valid?' · AI 가능':''));option.value=String(i);select.append(option);
          if(valid&&(preferred<0||sets[preferred][0].at<rows[0].at))preferred=i;
          if(chosen<0||sets[chosen][0].at<rows[0].at)chosen=i;
        });
        if(preview&&preferred>=0)chosen=preferred;
        if(chosen<0){body.append(note('아래 새 기록에서 성장을 골라 잰 항목만 적어 줘. 첫 측정부터 여기에 표시돼. 다른 날에 같은 항목을 한 번 더 기록하면 AI 해설을 볼 수 있어.'));return;}
        select.setAttribute('aria-label','성장곡선 항목');select.value=String(chosen);head.append(select);
        function draw(){
          var i=Number(select.value),unit=i?'cm':'kg',rows=sets[i],last=rows[0],prev=rows[1];
          var points=rows.filter(function(r){return !r.duplicate;});
          var top=duoNode('div','','gr-top');top.setAttribute('role','status');body.replaceChildren(top);
          if(!last.duplicate){
            if(prev&&!prev.duplicate&&(last.place!==prev.place||last.place==='장소 미상')){
              top.append(duoNode('span','측정 장소가 다르거나 빠져 있어. 같은 조건에서 쟀는지 확인해 줘.'));
            }
            top.append(duoNode('strong',last.value+' '+unit),duoNode('span',last.day+' · '+last.place));
            if(prev&&!prev.duplicate){
              var d=Math.round((last.value-prev.value)*1000)/1000;
              top.append(duoNode('b',(prev.day===last.day?prev.time:prev.day)+' 대비 '+(d>0?'+':'')+d+' '+unit));
            }else if(!prev)top.append(duoNode('span','첫 측정이야. 다음 기록부터 비교할 수 있어.'));
          }
          if(points.length!==rows.length)body.append(note('같은 시각에 여러 번 적은 값은 표에만 남겼어. 원본을 확인해 줘.'));
          if(points.length)body.append(growthPlot623(points));
          var table=duoNode('table'),box=duoNode('div','','gr-list'),thead=duoNode('thead'),tr=duoNode('tr'),tbody=duoNode('tbody');
          table.setAttribute('aria-label',labels[i]+' 측정 이력');
          ['측정일 · 시각','장소',unit].forEach(function(s){tr.append(duoNode('th',s));});
          thead.append(tr);table.append(thead,tbody);
          rows.forEach(function(r){
            var row=duoNode('tr'),date=duoNode('td',r.day);
            date.append(duoNode('small',r.time+' · 출생 +'+r.age+'일'));
            row.append(date,duoNode('td',r.place),duoNode('td',String(r.value)+(r.duplicate?' (중복)':'')));
            tbody.append(row);
          });
          if(rows.length>3){
            var more=duoNode('button','','home-text-button gr-more'),expanded=false;
            more.type='button';
            function reveal(){
              Array.from(tbody.children).forEach(function(r,index){r.hidden=!expanded&&index>=3;});
              more.textContent=expanded?'최근 3건만 보기':'이전 측정 '+(rows.length-3)+'건 보기';
              more.setAttribute('aria-expanded',String(expanded));
            }
            more.onclick=function(){expanded=!expanded;reveal();};
            reveal();box.append(more);
          }
          box.append(table);body.append(box,note('잰 날짜와 시각을 기준으로 표시해. 키는 재는 방법별로 나눠 봐. 성별·교정 연령과 기준표를 확인할 수 없어 백분위는 계산하지 않아.'));
          if(typeof careExplain624==='function')careExplain624(body,i,rows);
        }
        select.onchange=draw;draw();
      }
