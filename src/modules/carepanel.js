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
        var growth=job.mode==='growth',types=['성장','수유','기저귀','수면'];
        function read(retry){
          if(!current())return Promise.resolve(null);
          return callApi('apiCareSeriesV648',[state.session.token,job.mode],24000).then(unwrap).then(function(data){
            if(!current())return null;
            if(!data||data.mode!==job.mode||data.birth!==job.birth||data.asOf!==job.end||
               typeof data.revision!=='string'||!data.revision||!Array.isArray(data.rows)||data.total!==data.rows.length)throw Error();
            var rows=data.rows.map(function(row){
              if(!Array.isArray(row)||row.length!==3||typeof row[0]!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(row[0])||
                 row[0]<filters.from||row[0]>filters.to||!Number.isInteger(row[1])||!types[row[1]]||(row[1]===0)!==growth||
                 typeof row[2]!=='string'||row[2].length>140||/[\r\n]/.test(growth?row[2].replace('\n[측정] ',''):row[2]))throw Error();
              return {title:'[육아] '+types[row[1]],recordDate:row[0],body:row[2]};
            });
            job.revision=data.revision;
            return rows;
          }).catch(function(error){
            if(retry&&error&&error.code==='CONFLICT'&&current())return read(false);
            throw error;
          });
        }
        return read(true);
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
        var filters={from:growth||birth>first?birth:first,to:end};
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
