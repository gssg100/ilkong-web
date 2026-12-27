      // 확정한 출생일이 있는 계정에서, 비교를 열었을 때만 조회한다.
      function careBirth623(){
        var p=state.home&&state.home.app&&state.home.app.pregnancy;
        return p&&p.phase==='BORN'&&p.valid!==false&&isFinite(calendarDay(p.birthDate))&&p.birthDate<=today()?p.birthDate:'';
      }
      function careHide623(){
        var c=state.nursery;
        if(c)c.comparison=null;
        el('carePanel623').replaceChildren();hide(el('carePanel623'));
        el('carePanel623').removeAttribute('aria-busy');
        ['openGrowth623','openLife623'].forEach(function(id){el(id).setAttribute('aria-expanded','false');});
      }
      function careSync623(reset){
        var birth=careBirth623(),c=state.nursery,job=c&&c.comparison;
        if(reset||!birth||job&&(job.birth!==birth||job.end!==today()))careHide623();
        el('careTools623').classList.toggle('hidden',!birth);
      }
      function carePages623(filters,current,job){
        var changes=0;
        function read(){
          var rows=[],ids=new Set(),revision,total;
          function restart(){
            if(++changes>1)throw new Error('changed');
            return read();
          }
          function part(offset){
            if(!current())return null;
            return pagedRequest('search_posts',{filters:filters,offset:offset,limit:50}).then(function(page){
              if(!current())return null;
              if(!page||!Array.isArray(page.posts)||page.posts.length>50||!Number.isSafeInteger(page.total)||page.total<0)throw new Error('invalid');
              if(offset&&(revision!==page.revision||total!==page.total))return restart();
              total=page.total;revision=page.revision;
              for(var i=0;i<page.posts.length;i++){
                var p=page.posts[i];
                if(!p||!p.id||ids.has(p.id))return restart();
                ids.add(p.id);
                if(p.status==='삭제'||p.recordDate<filters.from||p.recordDate>filters.to||typeof p.body!=='string')continue;
                if(!/^\[육아\] (성장|기저귀|수유|수면)$/.test(p.title))continue;
                var isGrowth=p.title==='[육아] 성장';
                if(isGrowth!==(filters.query==='[육아] 성장'))continue;
                var lines=p.body.split(/\r?\n/,2),body=lines[0];
                if(isGrowth&&lines[1]&&/^\[측정\] (병원|집|장소 미상) · (누운 키|선 키|방식 미상)(?: · 머리둘레 [\d.]{1,8}cm)?$/.test(lines[1]))body+='\n'+lines[1];
                rows.push({id:p.id,title:p.title,recordDate:p.recordDate,body:body});
              }
              var next=offset+page.posts.length;
              if(next>total||!!page.hasMore!==(next<total))return restart();
              if(!page.hasMore){
                if(job)job.revision=revision;
                return rows;
              }
              if(!revision||!page.posts.length||Number(page.nextOffset)!==next)return restart();
              return part(next);
            });
          }
          return part(0);
        }
        return read();
      }
      function careOpen623(mode,refresh,preview){
        var c=state.nursery,birth=careBirth623(),end=today(),root=el('carePanel623');
        if(!c||!careCurrent(c)||state.logoutBusy||!birth||el('nursery').classList.contains('hidden'))return;
        var before=c.comparison;
        careHide623();
        if(!refresh&&before&&before.mode===mode)return;
        var growth=mode==='growth',job=c.comparison={mode:mode,birth:birth,end:end};
        var toggle=el(growth?'openGrowth623':'openLife623');
        toggle.setAttribute('aria-expanded','true');
        var first=new Date((calendarDay(end)-14)*86400000).toISOString().slice(0,10);
        var filters={from:growth||birth>first?birth:first,to:end,query:growth?'[육아] 성장':'[육아]'};
        function active(){
          if(!careCurrent(c)||state.logoutBusy||job!==c.comparison||el('nursery').classList.contains('hidden'))return false;
          if(end!==today()||birth!==careBirth623()){careSync623(true);return false;}
          return true;
        }
        function failed(){
          if(!active())return;
          var retry=duoButton('다시 불러오기',function(){if(active())careOpen623(mode,true);});
          retry.id='cgRetry623';
          root.removeAttribute('aria-busy');root.replaceChildren(duoNode('p','기록 전체를 확인하지 못했어. 연결을 확인해 줘.','upload-note'),retry);
        }
        show(root);
        var message=duoNode('p',growth?'측정 기록 확인 중…':'두 주의 생활 기록 확인 중…','upload-note');
        message.setAttribute('role','status');root.replaceChildren(message);root.setAttribute('aria-busy','true');
        if(navigator.onLine===false){failed();return;}
        return carePages623(filters,active,job).then(function(rows){
          if(!active()||!rows)return;
          root.replaceChildren();
          if(growth)renderGrowth623(root,rows,birth,!!job.revision,preview);
          else renderLife623(root,rows,birth,end);
          if(careWaiting())root.append(duoNode('p','전송 대기 중인 기록은 공유된 뒤에 반영돼.','upload-note'));
          root.removeAttribute('aria-busy');
        }).catch(failed);
      }
      function careRefresh623(c){
        if(c&&c.comparison)careOpen623(c.comparison.mode,true);
      }
      function bindCarePanel623(){
        el('openGrowth623').onclick=function(){careOpen623('growth');};
        el('openLife623').onclick=function(){careOpen623('life');};
      }
