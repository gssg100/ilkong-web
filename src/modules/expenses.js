      function expensePerson(id){return id==='JISU'?'지수':'하콩';}
      function expenseMoney(n){return n.toLocaleString('ko-KR')+'원';}
      function expenseDirection(value){
        return value===0?'남은 정산금 없음':(value>0?'하콩 → 지수  ':'지수 → 하콩  ')+expenseMoney(Math.abs(value));
      }
      function expenseBalanceValid(row,key){
        if(!row||row.month!==key||!Array.isArray(row.entries)||!Array.isArray(row.refundable)||!Array.isArray(row.prepItems))return false;
        var keys=['gross','refunded','jisuSent','hakongSent','net','jisuPaid','hakongPaid','jisuShare','hakongShare','toJisu','priorToJisu'];
        return keys.every(function(k,i){return Number.isSafeInteger(row[k])&&(i>=4||row[k]>=0);})&&
          Number.isSafeInteger(row.priorToJisu+row.toJisu)&&row.gross-row.refunded===row.net&&row.jisuPaid+row.hakongPaid===row.net&&row.jisuShare+row.hakongShare===row.net&&
          row.jisuPaid-row.jisuShare+row.jisuSent-row.hakongSent===row.toJisu;
      }
      function expensePayload(d,key,month){
        function bad(message){throw new Error(message);}
        if(!Number.isFinite(calendarDay(d.day))||d.day.slice(0,7)!==key||d.day>today())bad('선택한 달 안에서 오늘까지의 날짜를 골라 줘.');
        if(!['JISU','HAKONG'].includes(d.payer))bad('누가 주고받았는지 골라 줘.');
        var raw=d.amount.trim();
        if(!/^(?:\d+|\d{1,3}(?:,\d{3})+)$/.test(raw))bad('금액을 원 단위 숫자로 적어 줘.');
        var amount=Number(raw.replace(/,/g,'')),label=d.label.trim();
        if(!Number.isInteger(amount)||amount<1||amount>999999999)bad('금액은 1원부터 999,999,999원까지 적어 줘.');
        var input={action:'add',id:d.id,kind:d.kind,amount:amount,day:d.day,payer:d.payer};
        if(d.kind==='purchase'){
          if(!label||label.length>60)bad('결제한 품목을 60자 이내로 적어 줘.');
          if(!/^\d{1,3}$/.test(d.pct)||Number(d.pct)>100)bad('지수 부담률을 0~100 사이 정수로 적어 줘.');
          input.label=label;input.jisuPct=Number(d.pct);
          if(d.prep){
            if(!month.prepItems.some(function(x){return x.id===d.prep;}))bad('이미 연결됐거나 사라진 준비물이야. 다른 항목을 골라 줘.');
            input.prepItemId=d.prep;
          }
        }else if(d.kind==='refund'){
          var item=month.refundable.find(function(x){return x.id===d.source;});
          if(!item)bad('환불받은 원래 결제를 골라 줘.');
          if(d.day<item.day)bad('환불일이 결제일보다 빨라.');
          if(amount>item.remaining)bad('환불 가능한 금액은 '+expenseMoney(item.remaining)+'까지야.');
          input.purchaseId=item.id;
        }else if(d.kind==='transfer'){
          if(label.length>60)bad('메모는 60자 이내로 적어 줘.');
          if(label)input.label=label;
        }else bad('추가할 내역을 골라 줘.');
        return input;
      }
      function expenseSummary(m){
        var box=duoNode('section'),detail=duoNode('details'),balance=duoNode('strong',expenseDirection(m.priorToJisu+m.toJisu));
        box.id='expenseSummary';balance.id='expenseBalance';
        detail.appendChild(duoNode('summary','어떻게 계산했을까?'));
        function add(label,left,right){
          var row=duoNode('div','','expense-cols');
          row.append(duoNode('span',label),duoNode('span',left),duoNode('span',right));detail.appendChild(row);
        }
        add('구분','지수','하콩');
        add('실제 지출',expenseMoney(m.jisuPaid),expenseMoney(m.hakongPaid));
        add('분담액',expenseMoney(m.jisuShare),expenseMoney(m.hakongShare));
        add('보낸 돈',expenseMoney(m.jisuSent),expenseMoney(m.hakongSent));
        detail.appendChild(duoNode('p','지난달 잔액에 이달의 실제 지출과 보낸 돈을 더하고 분담액과 받은 돈은 뺐어. 지수 몫은 결제마다 원 단위로 반올림해. 환불은 돌려받은 달에 반영해.','upload-note'));
        box.append(duoNode('div','이달 순지출  '+expenseMoney(m.net)),duoNode('small','결제 '+expenseMoney(m.gross)+' · 환불 '+expenseMoney(m.refunded)),
          duoNode('span','이달까지 남은 정산금'),balance);
        if(m.priorToJisu){
          var change=m.toJisu*(m.priorToJisu>0?1:-1);
          var note=change===0?'이달 변동 없음':change<-Math.abs(m.priorToJisu)?'이달에 정산 방향이 바뀌었어.':
            '이달에 '+expenseMoney(Math.abs(change))+(change<0?' 줄었어.':' 늘었어.');
          box.append(duoNode('small','지난달까지  '+expenseDirection(m.priorToJisu)),duoNode('small',note));
        }
        box.appendChild(detail);
        return box;
      }
      function resetExpenses(){
        state.expenseJob=null;
        var root=el('expenseBody');
        root.inert=false;root.replaceChildren();hide(el('expenseSheet'));
      }
      function closeExpenses(){
        var job=state.expenseJob;
        if(job&&job.busy){toast('저장 중이야. 잠시만 기다려 줘.');return;}
        function done(){resetExpenses();closeOverlaySheet('expenseSheet');}
        if(job&&job.dirty)askDraftExit('expenseSheet','지출 내역',job.persist,function(){return removeDeviceDraft(job.storage);},done);
        else done();
      }
      function refreshExpenses(){
        if(state.expenseJob)openExpenses(state.expenseJob.key,state.expenseJob.back);
      }
      function openExpenses(key,back,recovered){
        if(!state.session||state.logoutBusy)return;
        var token=state.session.token,owner=currentUserId(),now=today().slice(0,7),previous=state.expenseJob;
        key=key||now;
        if(!owner||!/^20\d\d-(0[1-9]|1[0-2])$/.test(key)||key>now)return;
        if(previous&&previous.token===token){
          if(previous.busy){toast('저장 중이야. 잠시만 기다려 줘.');return;}
          if(previous.dirty&&key===previous.key)recovered=previous.snapshot();
          if(previous.dirty&&key!==previous.key&&!previous.persist()){toast('기기에 보관할 수 없어. 먼저 저장하거나 작성을 취소해 줘.');return;}
        }
        var root=el('expenseBody'),store='ilkong_expense_draft_'+owner+'_'+key;
        var d=recovered;
        if(!d)try{d=JSON.parse(storageGet(store)||'null');}catch(e){}
        if(d&&(!['purchase','refund','transfer'].includes(d.kind)||!['id','day','label','payer','amount','pct','source','prep'].every(function(k){return typeof d[k]==='string';})))d=null;
        var job=state.expenseJob={key:key,back:back,storage:store,token:token,dirty:!!d};
        function active(){return state.expenseJob===job&&state.session&&state.session.token===token&&!state.logoutBusy;}
        job.snapshot=function(){return d&&Object.assign({},d);};
        job.persist=function(){return active()&&(!job.dirty||storageSet(store,JSON.stringify(d)));};
        var nav=monthNavigation(key,now,function(value){if(active())openExpenses(value,back);});
        nav.querySelectorAll('[id]').forEach(function(node){node.id='expense-'+node.id;});
        nav.querySelector('[aria-controls]').setAttribute('aria-controls','expense-monthJump');
        var status=duoNode('p','내역을 확인하는 중…','upload-note');
        status.id='expenseStatus';status.setAttribute('role','status');
        root.inert=false;
        root.replaceChildren(nav,duoNode('p','준비물 금액은 직접 추가한 것만 합산해. 앱에서 돈이 송금되지는 않아.','upload-note'),status);
        openOverlaySheet('expenseSheet',back);root.closest('.sheet').scrollTop=0;
        callApi('apiExpenseMonthV618',[token,key],16000).then(unwrap).then(function(m){
          if(!active())return;
          if(!expenseBalanceValid(m,key))throw Error();
          var until=key===now?today():new Date(Date.UTC(Number(key.slice(0,4)),Number(key.slice(5)),0)).toISOString().slice(0,10);
          var form=duoNode('div','','duo-card expense-editor'),list=duoNode('div'),hint;
          var add=duoButton('＋ 내역 추가',function(){
            if(!active()||job.busy||d)return;
            d={id:uuid(),kind:'purchase',day:until,payer:'',amount:'',label:'',pct:'',prep:'',source:''};editor(true);
          },'save');
          form.id='expenseEditor';list.id='expenseList';add.id='expenseAdd';
          function clear(){
            removeDeviceDraft(store);job.dirty=false;d=null;
          }
          if(d&&d.pending&&m.entries.some(function(row){return row.id===d.id;}))clear();
          function write(input){
            if(!active()||job.busy)return;
            var creating=input.action==='add';
            if(creating){d.pending=true;job.dirty=true;job.persist();}
            var message=creating?hint:status;
            job.busy=true;root.inert=true;text(message,'저장 중…');
            callApi('apiExpenseChangeV618',[token,input],18000).then(unwrap).then(function(result){
              if(!active())return;
              if(!result||!result.saved||result.id!==input.id||result.month!==key)throw Error();
              job.busy=false;root.inert=false;
              if(creating)clear();
              toast(creating?'두 사람의 지출 내역에 저장했어.':'기록을 취소했어.');openExpenses(key,back);
            }).catch(function(error){
              if(!active())return;
              root.inert=false;job.busy=false;
              var known=['VALIDATION','CONFLICT','FORBIDDEN','NOT_FOUND'].includes(error.code);
              if(creating){d.pending=!known;job.persist();editor();message=hint;}
              var note=known?errorMessage(error)+' 새로고침으로 최신 내역을 확인해 줘.':'저장 결과가 불확실해. 새로고침으로 내역을 먼저 확인해 줘.';
              text(message,note);message.scrollIntoView({block:'nearest'});toast('저장 결과를 확인해 줘.');
            });
          }
          function editor(focusKind){
            form.replaceChildren();
            add.classList.toggle('hidden',!!d);form.classList.toggle('hidden',!d);
            if(!d)return;
            var purchase=d.kind==='purchase',refund=d.kind==='refund',locked=!!d.pending;
            var preview=duoNode('p','','expense-preview');
            hint=duoNode('p','','upload-note');hint.id='expenseHint';hint.setAttribute('role','status');
            function update(){
              var message='';
              try{
                var x=expensePayload(d,key,m),n=x.amount;
                if(purchase){
                  var share=Math.round(n*x.jisuPct/100);
                  message='지수 '+expenseMoney(share)+' · 하콩 '+expenseMoney(n-share);
                }else message=expensePerson(x.payer)+(refund?' 환불 받음 ':' → '+expensePerson(x.payer==='JISU'?'HAKONG':'JISU')+' ')+expenseMoney(n);
              }catch(e){}
              text(preview,message);
            }
            function changed(){
              job.dirty=true;
              text(hint,job.persist()?'이 기기에만 보관 중 · 저장하면 둘 다 볼 수 있어.':'기기 보관 실패 · 닫기 전에 저장해 줘.');
              update();
            }
            function field(id,title,k,options){
              var box=duoNode('div','','field'),control=duoNode(options?'select':'input'),label=duoNode('label',title);
              control.id='expense'+id;label.htmlFor=control.id;control.disabled=locked;
              if(options)options.forEach(function(pair){control.add(new Option(pair[1],pair[0]));});
              else control.autocomplete='off';
              control.value=d[k];
              control[options?'onchange':'oninput']=function(){
                if(!active()||job.busy||locked)return;
                d[k]=control.value;changed();
              };
              box.append(label,control);form.appendChild(box);return control;
            }
            var kind=field('Kind','기록 종류','kind',[['purchase','결제'],['refund','환불'],['transfer','주고받은 정산금']]);
            kind.onchange=function(){
              if(!active()||job.busy||locked)return;
              if((d.amount||d.label||d.source||d.prep||d.pct)&&!confirm('종류를 바꾸면 날짜 외의 입력이 지워져. 바꿀까?')){kind.value=d.kind;return;}
              d={id:uuid(),kind:kind.value,day:d.day,payer:'',amount:'',label:'',pct:'',source:'',prep:''};
              changed();editor(true);
            };
            if(purchase&&(m.prepItems.length||d.prep)){
              var prep=field('Prep','준비물에서 가져오기 (선택)','prep',[['','직접 입력']].concat(m.prepItems.map(function(row){
                return [row.id,row.label+' · '+expenseMoney(row.amount)];
              })));
              if(d.prep&&!prep.value){prep.add(new Option('이미 연결됐거나 없어진 준비물',d.prep));prep.value=d.prep;}
              prep.onchange=function(){
                if(!active()||job.busy||locked)return;
                var item=m.prepItems.find(function(row){return row.id===prep.value;});
                if(item&&(d.label||d.amount)&&!confirm('입력한 품목과 금액을 선택한 준비물 정보로 바꿀까?')){prep.value=d.prep;return;}
                d.prep=prep.value;
                if(item){d.label=item.label;d.amount=String(item.amount);label.value=d.label;amount.value=d.amount;}
                changed();
              };
            }
            if(refund){
              var choices=m.refundable.filter(function(x){return x.day<=until;});
              var source=field('Source','원래 결제 · 환불 가능액','source',[['',choices.length?'결제 내역 선택':'환불 가능한 결제가 없어']].concat(choices.map(function(row){
                return [row.id,row.day+' '+row.label+' · '+expenseMoney(row.remaining)+' · '+expensePerson(row.payer)];
              })));
              if(d.source&&!source.value){source.add(new Option('환불 가능한 결제를 다시 골라 줘.',d.source));source.value=d.source;}
              form.appendChild(duoNode('p','결제 때 정한 비율을 그대로 적용해.','upload-note'));
            }else{
              var label=field('Label',purchase?'품목':'메모 (선택)','label');
              label.maxLength=60;label.placeholder=purchase?'예) 아기 옷':'예) 지난 주말 정산';
            }
            var day=field('Day',purchase?'결제일':refund?'환불일':'보낸 날','day');
            day.type='date';day.min=key+'-01';day.max=until;day.value=d.day;
            field('Payer',purchase?'결제한 사람':refund?'환불받은 사람':'돈을 보낸 사람','payer',[['','선택'],['JISU','지수'],['HAKONG','하콩']]);
            var amount=field('Amount',purchase?'결제 금액 (원)':refund?'환불 금액 (원)':'이미 보낸 금액 (원)','amount');
            amount.inputMode='numeric';amount.placeholder='원 단위로 입력';
            if(purchase){
              var pct=field('Pct','지수 부담률 (%) · 나머지는 하콩','pct');
              pct.inputMode='numeric';pct.placeholder='0~100';
              var half=duoButton('반반',function(){
                if(active()&&!job.busy&&!locked){pct.value=d.pct='50';changed();}
              });
              half.disabled=locked;pct.parentNode.classList.add('expense-split');pct.parentNode.appendChild(half);
            }
            var save=duoButton(locked?'같은 내역으로 다시 저장':'두 사람에게 저장',function(){
              if(!active()||job.busy)return;
              try{write(expensePayload(d,key,m));}
              catch(e){text(hint,e.message);hint.scrollIntoView({block:'nearest'});}
            },'save');
            var cancel=duoButton('작성 취소',function(){
              if(!active()||job.busy)return;
              if(job.dirty&&!confirm(locked?'이미 저장됐을 수도 있어. 기기 초안만 버릴까?':'이 기기의 지출 초안을 버릴까?'))return;
              if(job.dirty&&!removeDeviceDraft(store)&&storageGet(store)){text(hint,'기기 초안을 지우지 못했어.');return;}
              job.dirty=false;d=null;editor();add.focus();
            },'home-text-button');
            save.id='expenseSave';cancel.id='expenseCancel';form.append(preview,hint,save,cancel);
            text(hint,locked?'저장 결과를 확인하지 못했어. 같은 내역으로 다시 저장하면 중복을 막을 수 있어.':job.dirty?
              job.persist()?'이 기기에서 쓰던 내역을 열었어.':'기기 보관 실패 · 닫기 전에 저장해 줘.':'저장하면 두 사람이 함께 볼 수 있어.');
            update();if(focusKind)kind.focus();
          }
          text(status,'');
          root.append(expenseSummary(m),add,form,list);
          editor();
          list.appendChild(duoNode('h3','이달 내역 · '+m.entries.length+'건'));
          if(!m.entries.length)list.appendChild(duoNode('p','결제, 환불, 이미 주고받은 정산금을 추가해 봐.','upload-note'));
          m.entries.forEach(function(row){
            var buyer=expensePerson(row.payer),refund=row.kind==='refund',transfer=row.kind==='transfer';
            var item=duoNode('article','','expense-line'),left=duoNode('div'),right=duoNode('div');
            var who=transfer?buyer+' → '+expensePerson(row.payer==='JISU'?'HAKONG':'JISU'):buyer+(refund?' 환불':' 결제');
            left.append(duoNode('strong',row.label||(transfer?'정산금':'환불')),duoNode('small',row.day.slice(5).replace('-','.')+' · '+who));
            if(!transfer)left.appendChild(duoNode('small','지수 '+row.jisuPct+'% · 하콩 '+(100-row.jisuPct)+'%'));
            right.appendChild(duoNode('strong',(refund?'−':'')+expenseMoney(row.amount)));
            if(row.authorId===owner){
              var remove=duoButton('기록 취소',function(){
                if(!active()||job.busy||!confirm(row.day+' '+who+' '+expenseMoney(row.amount)+' 기록을 두 사람의 정산에서 뺄까?'))return;
                write({action:'void',id:row.id});
              },'home-text-button expense-void');
              remove.setAttribute('aria-label',(row.label||who)+' '+expenseMoney(row.amount)+' 기록 취소');right.appendChild(remove);
            }
            item.append(left,right);list.appendChild(item);
          });
        }).catch(function(){
          if(!active())return;
          text(status,'내역을 불러오지 못했어. 새로고침으로 다시 확인해 줘.');
        });
      }
