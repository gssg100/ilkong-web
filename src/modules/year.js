      // The year sheet uses published monthly totals. Only an explicit search loads posts.
      function yearIsActive(job){
        return job===state.yearJob&&state.session&&state.session.token===job.owner&&!state.logoutBusy;
      }
      function resetYear(){
        state.yearJob=null;el('yearBody').replaceChildren();hide(el('yearSheet'));
      }
      function closeYear(){resetYear();closeOverlaySheet('yearSheet');}
      function refreshYear(){
        var job=state.yearJob;
        if(job&&yearIsActive(job))openYear(job.key,job.back);
      }
      function validYear(data,key,end){
        if(!data||data.year!==key||!Array.isArray(data.months)||data.months.length!==end)return false;
        return data.months.every(function(m,i){
          var when=key+'-'+String(i+1).padStart(2,'0');
          if(!validMonthRecap(m,when)||!m.growth||!Array.isArray(m.entries)||m.entries.length>2)return false;
          var seen=new Set();
          return ['kg','cm'].every(function(unit){
            var value=m.growth[unit],day=m.growth[unit+'Day'];
            return value===null?!day:Number.isFinite(value)&&value>0&&isFinite(calendarDay(day))&&day.slice(0,7)===when;
          })&&m.entries.every(function(a){
            if(!a||['JISU','HAKONG'].indexOf(a.authorId)<0||seen.has(a.authorId))return false;
            seen.add(a.authorId);
            return (!a.caption||typeof a.caption==='string')&&(!a.photoId||typeof a.photoId==='string');
          });
        });
      }
      function yearSelect(id,label){
        var node=duoNode('select');node.id=id;node.setAttribute('aria-label',label);return node;
      }
      function yearMonthLink(job,m,label,cls){
        var link=duoButton(label,function(){
          if(!yearIsActive(job)||!monthCanLeave())return;
          hide(el('yearSheet'));openMonth(m.month,'yearSheet');
        },cls);
        link.dataset.month=m.month;return link;
      }
      function yearCount(months){
        var grid=duoNode('div','','month-counts');grid.id='yearTotals';
        [['days','기록한 날','일'],['posts','공유한 글','개'],['photos','사진','장']].forEach(function(row){
          var n=months.reduce(function(sum,m){return sum+m[row[0]];},0),item=duoNode('div');
          item.append(duoNode('span',row[1]),duoNode('strong',n.toLocaleString('ko-KR')+row[2]));grid.appendChild(item);
        });
        return grid;
      }
      function yearMonths(months,field){
        return months.map(function(m){
          var c=m.care;
          if(field==='posts'||field==='photos')return m[field];
          if(field==='kg'||field==='cm')return m.growth[field];
          if(field==='milkMl'&&c.feeds<=c.milkMissing||field==='foodGrams'&&c.meals<=c.foodMissing)return null;
          if(field==='milkMl'||field==='foodGrams')return c[field];
          return c[field]||null;
        });
      }
      function yearAmount(n,unit){
        if(n==null)return '—';
        if(unit==='분')return [n>=60?Math.floor(n/60).toLocaleString('ko-KR')+'시간':'',n%60?n%60+'분':''].filter(Boolean).join(' ');
        return n.toLocaleString('ko-KR')+unit;
      }
      function yearGraph(job,months,root){
        var metrics=[
          ['posts','공유한 글','개'],['photos','사진','장'],['days','돌봄을 기록한 날','일'],
          ['feeds','수유 횟수','회'],['milkMl','수유량',' mL','milkMissing'],
          ['meals','이유식 횟수','회'],['foodGrams','이유식 양',' g','foodMissing'],
          ['diapers','기저귀 교체','회'],['sleepMinutes','수면 시간','분'],['kg','몸무게',' kg'],['cm','키',' cm']
        ];
        var control=yearSelect('yearMetric','월별 항목'),info=duoNode('p','','year-note');
        var list=duoNode('div');list.id='yearTrend';info.setAttribute('role','status');
        metrics.forEach(function(row){control.add(new Option(row[1],row[0]));});
        control.value=job.field||'posts';
        function plot(){
          list.replaceChildren();
          var metric=metrics[control.selectedIndex],field=job.field=metric[0],unit=metric[2];
          var data=yearMonths(months,field),values=data.filter(function(n){return n!=null;});
          var measure=field==='kg'||field==='cm',peak=Math.max.apply(null,[0].concat(values));
          list.dataset.wide=String(measure||field==='sleepMinutes');
          var sum=values.reduce(function(a,b){return a+b;},0);
          var summary=!values.length?'합산할 기록이 없어.':measure?'마지막 측정 '+yearAmount(values[values.length-1],unit):'합계 '+yearAmount(sum,unit);
          if(measure)summary+=' · 매달 마지막으로 잰 값';
          if(metric[3]){
            var missed=months.reduce(function(n,m){return n+m.care[metric[3]];},0);
            if(missed)summary+=' · 양 미입력 '+missed+'회 제외';
          }
          if(field==='sleepMinutes'){
            var extra=months.reduce(function(n,m){return n+(m.care.sleepOverlapMinutes||0);},0);
            if(extra)summary+=' · 중복 '+yearAmount(extra,'분')+' 제외';
            summary+=' · 달을 넘긴 수면은 나눠서 합산';
          }
          if(!measure&&field!=='posts'&&field!=='photos'){
            var old=months.reduce(function(n,m){return n+m.care.legacy;},0);
            if(old)summary+=' · 이전 방식 돌봄 '+old+'건 제외';
          }
          text(info,summary+'\n달을 눌러 자세히 보기'+(values.length<data.length?' · — 는 기록 없음':''));
          months.forEach(function(m,i){
            var n=data[i],line=yearMonthLink(job,m,'','year-bar');
            var track=duoNode('span','','year-track'),bar=duoNode('span');
            bar.style.width=(peak&&n?n*100/peak:0)+'%';track.appendChild(bar);
            var label=yearAmount(n,unit);
            if(measure&&n)label=m.growth[field+'Day'].slice(5).replace('-','.')+' · '+label;
            line.append(duoNode('span',(i+1)+'월'),track,duoNode('strong',label),duoNode('span','›'));
            list.appendChild(line);
          });
        }
        control.onchange=plot;root.append(control,info,list);plot();
      }
      function yearStory(job,months,root){
        var entries=months.filter(function(m){return m.entries.length||m.growth.kg||m.growth.cm;});
        var note=entries.length?'두 사람의 한마디와 선택한 사진, 매달 마지막으로 잰 키와 몸무게를 모았어.':'아직 공유한 한마디나 성장 기록이 없어. 한 달의 추억을 남겨 봐.';
        root.appendChild(duoNode('p',note,'year-note'));
        if(!entries.length)root.appendChild(yearMonthLink(job,months[months.length-1],'우리의 한 달 열기 ›'));
        entries.reverse().forEach(function(m){
          var box=duoNode('article','','duo-card year-story');
          box.appendChild(yearMonthLink(job,m,Number(m.month.slice(5))+'월 · 한 달 보기 ›','home-text-button'));
          var values=[];
          ['cm','kg'].forEach(function(unit){
            var g=m.growth;
            if(g[unit])values.push(g[unit+'Day'].slice(5).replace('-','.')+' · '+(unit==='kg'?'몸무게 ':'키 ')+g[unit]+' '+unit);
          });
          if(values.length)box.appendChild(duoNode('p',values.join('\n'),'year-growth'));
          m.entries.forEach(function(entry){
            box.appendChild(duoNode('h3',entry.authorId==='HAKONG'?'하콩의 한마디':'지수의 한마디'));
            if(entry.caption)box.appendChild(duoNode('p',entry.caption));
            if(entry.photoId)box.appendChild(photoStrip([{id:entry.photoId}]));
            else if(!entry.caption)box.appendChild(duoNode('small','원본 사진을 볼 수 없어.'));
          });
          root.appendChild(box);
        });
        var size=months.reduce(function(n,m){return n+m.posts;},0);
        if(size>0&&size<=120)root.appendChild(duoButton('이 해의 기록으로 책 만들기 ›',function(){
          if(!yearIsActive(job))return;
          hide(el('yearSheet'));el('bookFrom').value=job.key+'-01-01';
          el('bookTo').value=today().slice(0,4)===job.key?today():job.key+'-12-31';
          openBookMaker();state.sheetReturn.bookMaker='yearSheet';
        },'home-text-button'));
        if(size>120)root.appendChild(duoNode('p','글이 120개를 넘어서 각 달의 화면에서 나눠 책을 만들 수 있어.','year-note'));
      }
      function yearSearchFilters(year,month,photo,query){
        var filters={photo:photo,query:postStickerText(query).trim()};
        if(month!=='all'){
          if(month)filters.month=year+'-'+month;
          else {filters.from=year+'-01-01';filters.to=year+'-12-31';}
        }
        return filters;
      }
      function yearSearch(job,end,root){
        var form=duoNode('form','','year-search'),input=duoNode('input'),month=yearSelect('yearMonth','검색 기간');
        var photo=duoNode('input'),label=duoNode('label'),submit=duoNode('button','찾기','save');
        var list=duoNode('div'),status=duoNode('p','','year-note'),more=duoButton('더 보기',function(){load();});
        input.type='search';input.autocomplete='off';input.id='yearQuery';input.maxLength=300;
        input.placeholder='제목·내용·댓글 검색';input.setAttribute('aria-label','추억 검색어');
        photo.type='checkbox';photo.id='yearPhotos';label.append(photo,'사진 있는 글');
        submit.type='submit';submit.id='yearSubmit';more.id='yearMore';list.id='yearResults';
        status.id='yearSearchStatus';status.setAttribute('role','status');
        month.add(new Option(job.key+'년 전체',''));
        for(var i=1;i<=end;i++)month.add(new Option(i+'월',String(i).padStart(2,'0')));
        month.add(new Option('모든 연도','all'));
        var request=null,offset=0,revision='',ids=new Set(),depth=0,top=0;
        function clear(){
          depth=offset=0;request=null;revision='';ids.clear();list.replaceChildren();hide(more);
          text(status,'검색어를 비워 두면 선택한 기간의 모든 글을 찾아.');
        }
        job.refreshSearch=function(){
          if(!yearIsActive(job)||!input.value.trim()||!request&&!revision&&!depth)return;
          var count=Math.max(depth,offset+(request?12:0),12);
          if(state.discussion&&state.discussion.back==='yearSheet'){
            state.discussion.yearTop=top;state.discussion.focus=submit;
          }else top=root.closest('.sheet').scrollTop;
          clear();depth=count;load();
        };
        function item(p,q){
          var matched=searchCommentMatches(p,q)[0];
          var btn=duoButton('',function(){
            if(!yearIsActive(job)||!list.contains(btn))return;
            top=root.closest('.sheet').scrollTop;
            openDiscussion(p.id,matched&&matched.id||'',{back:'yearSheet'});
          },'year-result');
          if(state.discussion&&state.discussion.yearTop!==undefined&&state.discussion.id===p.id)state.discussion.focus=btn;
          var line=duoNode('span'),snippet=matched?'댓글 · '+stickerText(matched.content):[p.title,postStickerText(p.body)].filter(Boolean).join(' · ');
          line.innerHTML=searchHighlightedHtml(searchSnippet(snippet||'사진 기록',q),q);
          btn.append(duoNode('small',[p.recordDate,p.authorName,p.images&&p.images.length?'사진 '+p.images.length+'장':''].filter(Boolean).join(' · ')),line);
          return btn;
        }
        function load(){
          if(!yearIsActive(job)||request)return;
          var filters=yearSearchFilters(job.key,month.value,photo.checked,input.value),tag=request={};
          function current(){return request===tag&&yearIsActive(job);}
          text(status,'기록을 찾고 있어…');hide(more);
          pagedRequest('search_posts',{filters:filters,offset:offset,limit:depth?Math.min(50,depth-offset):12}).then(function(page){
            if(!current())return;
            if(!page||!Array.isArray(page.posts)||!Number.isSafeInteger(page.total)||page.total<0||
              page.nextOffset!==offset+page.posts.length||page.hasMore!==(page.nextOffset<page.total)||
              page.nextOffset>page.total||page.hasMore&&!page.posts.length)throw Error();
            var next=new Set(ids);
            if(offset&&revision!==page.revision||page.posts.some(function(p){
              if(!p||!p.id||next.has(p.id))return true;
              next.add(p.id);return false;
            })){
              clear();text(status,'목록이 바뀌었어. 다시 찾아 줘.');return;
            }
            var rows=searchVisiblePosts(page.posts,filters.query).map(function(p){return item(p,filters.query);});
            list.append.apply(list,rows);ids=next;request=null;offset=page.nextOffset;revision=page.revision;
            if(page.hasMore&&offset<depth){load();return;}
            if(depth){root.closest('.sheet').scrollTop=top;depth=0;}
            var count=list.childElementCount;
            if((count<offset||stickerCandidate635(filters.query))&&page.hasMore)text(status,'지금까지 찾은 기록 '+count+'개 · 더 보려면 아래를 눌러 줘.');
            else text(status,count?'전체 '+(page.hasMore?page.total:count)+'개 중 '+count+'개 표시':'조건에 맞는 기록이 없어.');
            if(page.hasMore){text(more,'더 보기');show(more);}
          }).catch(function(){
            if(!current())return;
            request=null;text(status,'기록을 불러오지 못했어.');text(more,'다시 시도');show(more);
          });
        }
        form.onsubmit=function(e){e.preventDefault();clear();load();};
        input.oninput=month.onchange=photo.onchange=clear;
        form.append(input,month,label,submit);root.append(form,status,list,more);clear();
      }
      function openYear(key,back){
        if(!state.session)return;
        var now=today(),last=now.slice(0,4),prev=state.yearJob;
        key=String(key||last);
        if(!/^20\d\d$/.test(key)||key>last)return;
        var root=el('yearBody'),same=prev&&yearIsActive(prev);
        var job=state.yearJob={key:key,back:back,owner:state.session.token,view:same?prev.view:0,field:same?prev.field:''};
        var end=key===last?Number(now.slice(5,7)):12;
        var nav=duoNode('div','','month-navigation'),select=yearSelect('yearSelect','결산 연도');
        function step(year){if(yearIsActive(job))openYear(String(year),back);}
        var older=duoButton('‹ 이전',function(){step(Number(key)-1);}),newer=duoButton('다음 ›',function(){step(Number(key)+1);});
        older.id='yearPrev';newer.id='yearNext';older.disabled=key==='2000';newer.disabled=key===last;
        for(var year=Number(last);year>=2000;year--)select.add(new Option(year+'년',String(year)));
        select.value=key;select.onchange=function(){step(select.value);};
        nav.append(older,select,newer);
        var status=duoNode('p','한 해의 기록을 모으는 중…','year-note');
        status.setAttribute('role','status');root.replaceChildren(nav,status);
        if(!same)openOverlaySheet('yearSheet',back);
        else select.focus({preventScroll:true});
        root.closest('.sheet').scrollTop=0;
        callApi('apiYearV618',[job.owner,key],20000).then(unwrap).then(function(data){
          if(!yearIsActive(job))return;
          if(!validYear(data,key,end))throw Error();
          var months=data.months,menu=duoNode('div','','year-views'),panels=[];
          menu.setAttribute('role','group');menu.setAttribute('aria-label','연간 기록 보기');
          function choose(n){
            if(!yearIsActive(job))return;
            job.view=n;
            panels.forEach(function(section,i){
              section.classList.toggle('hidden',i!==n);menu.children[i].setAttribute('aria-pressed',String(i===n));
            });
            var panel=panels[n];
            if(panel.childElementCount)return;
            if(n===0)yearGraph(job,months,panel);
            if(n===1)yearStory(job,months,panel);
            if(n===2)yearSearch(job,end,panel);
          }
          ['월별 통계','성장일기','추억 찾기'].forEach(function(name,i){
            var b=duoButton(name,function(){choose(i);}),panel=duoNode('section');
            b.id=['yearChart','yearDiary','yearFind'][i];panel.id=b.id+'Panel';panel.setAttribute('aria-label',name);
            b.setAttribute('aria-controls',panel.id);menu.appendChild(b);panels.push(panel);
          });
          text(status,'기록일 기준 · '+(end===1?'1월':'1~'+end+'월')+(key===last?' 현재까지':''));
          root.append(yearCount(months),menu,panels[0],panels[1],panels[2]);choose(job.view);
        }).catch(function(){
          if(yearIsActive(job))text(status,'한 해의 기록을 불러오지 못했어. 위에서 새로고침해 줘.');
        });
      }
