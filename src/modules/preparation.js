      // 출산 준비: 실제 보유·최소 구매와 상담·일정을 같은 진입점에서 관리한다.
      var checklistBusy=false;
      var preparationState={owner:'',seq:0,planSeq:0,planLoading:false,planAt:0,planRequestedAt:0,planRevision:'',planError:'',tab:'items',filter:'all',category:'',items:[],plan:null,loading:false,saving:false,itemDraft:null,planDraft:null,taskDraft:null,taskEditor:null,loadError:'',taskNotice:'',taskChanging:false,bound:false};
      var PREP_STATES={unknown:'상태 미확인',planned:'준비 예정',partial:'일부 확보',ready:'이미 있음',waiting:'제공·배송 예정',hold:'구매 보류',skip:'구매 안 함'};
      var PREP_METHODS={unknown:'방식 미정',new:'새 제품',used:'당근',gift:'물려받기·선물',hospital:'병원 제공',owned:'기존 보유'};
      var PREP_TIMINGS={unknown:'시기 미정',before:'출산 전',after:'출산 후',as_needed:'필요 시'};
      var PREP_PRIORITIES={unknown:'필수 여부 미확인',essential:'필수',optional:'선택'};
      var PREP_FIELD_LABELS={content:'물품명',prepState:'준비 상태',method:'확보 방식',timing:'필요 시점',priority:'중요도',targetQuantity:'목표 수량',targetMax:'목표 최대 수량',currentQuantity:'현재 수량',unit:'단위',price:'예상가격',spent:'실제 지출',remainingPrice:'부족분 예상비용',memo:'비고',verification:'사용 적합성 확인',checkNotes:'검수할 사항',category:'분류',owner:'담당',model:'상품·모델',purchaseUrl:'구매 링크',costScope:'지출 구분',needWeek:'필요 주차',provider:'업체',preferredCarer:'희망 관리사',backupCarers:'예비 관리사',bookingStatus:'예약·계약 상태',subsidyStatus:'지원 신청 상태',careCenterChoice:'조리원 계획',serviceStart:'시작일',serviceDays:'이용일 수',excludedDates:'휴무일',dateCertainty:'시작일 확실성',deposit:'예약금',quotedTotal:'확정 견적',extraCost:'추가금',depositIncluded:'예약금 포함 여부',budgetTarget:'확보 목표',contractNotes:'상담·계약 메모',counselDate:'상담일',consultationText:'문의 문자'};
      function preparationDisplayValue(key,value){var names=key==='prepState'?PREP_STATES:key==='method'?PREP_METHODS:key==='timing'?PREP_TIMINGS:key==='priority'?PREP_PRIORITIES:null;return value==null||value===''?'미확인':names?names[value]||String(value):Array.isArray(value)?value.join(', '):String(value);}
      var PREP_CATEGORIES=['수면·침구','의류·손수건','기저귀·위생','수유','목욕','외출·이동','산모용품','집안·수납','기타'];
      function resetPreparationContext(){
        ['prepBagGuide','prepDayGuide'].forEach(function(id){
          var guide=el(id);if(!guide)return;guide.open=false;
          var body=guide.querySelector&&guide.querySelector('.prep-guide-body');if(body)body.innerHTML='';
        });
        preparationState.planPromise=null;
        preparationState.taskNotice='';preparationState.taskChanging=false;preparationState.restoreFilters=null;preparationState.recentId='';el('taskScope').value='all';el('hideDone').checked=false;preparationState.seq++;preparationState.planSeq++;preparationState.owner='';preparationState.items=[];preparationState.plan=null;preparationState.planLoading=false;preparationState.planAt=0;preparationState.planRequestedAt=0;preparationState.planRevision='';preparationState.planError='';preparationState.tab='items';preparationState.itemDraft=null;preparationState.planDraft=null;preparationState.taskDraft=null;preparationState.loading=false;preparationState.saving=false;preparationState.loadError='';checklistBusy=false;
        ['prepItemEditor','prepCareForm','prepTaskEditor','prepTasks','prepEvidence','checklistList','prepSummary','prepServiceCalendar','prepTaskSummary'].forEach(function(id){if(el(id))el(id).innerHTML='';});
        if(el('checkItemInput'))el('checkItemInput').value='';if(el('checklist'))hide(el('checklist'));
      }
      function preparationOwner(){
        var owner=state.session?String(state.session.token):'';
        if(preparationState.owner!==owner){resetPreparationContext();preparationState.owner=owner;}
        return owner;
      }
      function checklistMoney(value){return value==null||String(value)===''?'':Number(value).toLocaleString('ko-KR');}
      function preparationReady(item){return (item.prepState==='ready'||(!item.prepState&&item.done))&&item.verification!=='pending'&&!(item.targetQuantity!=null&&item.currentQuantity!=null&&item.currentQuantity<item.targetQuantity);}
      function preparationSummary(items){
        var result={total:0,done:0,owned:0,used:0,after:0,spent:0,spentUnknown:0,remaining:0,priceUnknown:0};
        (items||[]).filter(function(i){return !(i.supersededBy&&i.supersededBy.length);}).forEach(function(item){
          var ready=preparationReady(item),essential=item.priority==='essential'&&item.timing==='before';
          if(essential&&item.prepState!=='skip'){result.total++;if(ready)result.done++;}
          if(item.prepState==='ready')result.owned++;
          if(item.method==='used'&&!ready&&['hold','skip'].indexOf(item.prepState)<0&&item.timing!=='after')result.used++;
          if(item.timing==='after')result.after++;
          if(item.costScope!=='existing'&&item.spent!=null&&String(item.spent)!=='')result.spent+=Number(item.spent)||0;
          else if(item.costScope!=='existing'&&item.prepState==='ready')result.spentUnknown++;
          if(essential&&!ready&&['hold','skip'].indexOf(item.prepState)<0&&['owned','hospital','gift'].indexOf(item.method)<0){
            var amount=item.remainingPrice;
            if((amount==null||String(amount)==='')&&item.prepState!=='partial'&&!(Number(item.currentQuantity)>0))amount=item.price;
            if(amount==null||String(amount)==='')result.priceUnknown++;else result.remaining+=Number(amount)||0;
          }
        });return result;
      }
      function renderPreparationHomeSummary(items,born){
        if(born){
          var remaining=items.filter(function(item){
            return item.timing==='after'&&!preparationReady(item)&&!(item.supersededBy&&item.supersededBy.length)&&!['hold','skip'].includes(item.prepState);
          });
          text(el('summaryChecklistTitle'),'출산 후 준비물');
          text(el('summaryChecklistDesc'),remaining.length?'남은 준비물 '+remaining.length+'개':'준비물 목록 보기');
          return;
        }
        var s=preparationSummary(items);
        var held=items.filter(function(i){return i.priority==='essential'&&i.timing==='before'&&i.prepState==='hold'&&!(i.supersededBy||[]).length;}).length;
        text(el('summaryChecklistTitle'),s.total>held?'출산 전 필수 '+s.done+'/'+(s.total-held):'출산 준비');
        var next=items.filter(function(i){return i.priority==='essential'&&i.timing==='before'&&!preparationReady(i)&&!['hold','skip'].includes(i.prepState)&&!(i.supersededBy||[]).length;})[0];
        text(el('summaryChecklistDesc'),[next?next.content:held?'':s.total?'필수품 준비를 마쳤어':'보유·구매 계획을 확인해봐',held?'구매 보류 '+held+'개':''].filter(Boolean).join(' · '));
      }
      function openChecklist(tab,taskId,scope){
        preparationOwner();preparationState.taskNotice='';
        if(tab==='tasks'||taskId||scope){el('taskScope').value=scope||'all';el('hideDone').checked=scope==='undated';}
        if(!preparationState.itemDraft){
          preparationState.itemDraft=readPrep('items');
          if(preparationState.itemDraft)preparationState.itemDraft.dirty=true;
        }
        if(tab==='tasks'||tab==='care') preparationState.tab=tab;
        else if(state.home&&state.home.app&&state.home.app.pregnancy&&state.home.app.pregnancy.phase==='BORN'){
          preparationState.tab='items'; preparationState.filter='after';
        }
        else if(tab==='items'){preparationState.tab='items';preparationState.filter='all';preparationState.category='';}
        openOverlaySheet('checklist');bindPreparation();renderPreparationTab();
        if(preparationState.itemDraft)renderPreparationItemEditor();
        loadChecklist();
        return loadPreparationPlan().then(function(ok){
          if(!ok)return false;
          if(!taskId||preparationState.tab!=='tasks'||el('checklist').classList.contains('hidden')||state.logoutBusy) return;
          var row=Array.prototype.find.call(el('prepTasks').children,function(node){return node.dataset.taskId===String(taskId);});
          if(row){ row.focus({preventScroll:true}); row.scrollIntoView({block:'nearest'}); }
        });
      }
      // Suggestions stay outside shared counts and costs until the existing editor saves them.
      function careApplicationStart(p){
        if(!p||p.phase==='BORN'||p.birthDate)return '';
        var day=calendarDay(p.dueDate);
        return isFinite(day)?new Date((day-40)*86400000).toISOString().slice(0,10):'';
      }
      function preparationSuggestions(tab){
        if(tab==='items')return [
          ['산모 가방','입원 안내문에서 제공품을 먼저 확인해.',[
            ['산모용 안심팬티','산모용품','병원에서 주는 수량 확인','안심팬티|산모안심팬티'],
            ['오버나이트 생리대','산모용품','병원 제공 여부 확인'],
            ['수유브라','산모용품','필요한 경우에만'],
            ['세면도구','산모용품','칫솔, 치약, 세안용품, 수건','세면용품'],
            ['슬리퍼','산모용품','신고 벗기 편한 것'],
            ['텀블러','산모용품','필요하면 구부러지는 빨대도 챙기기'],
            ['산모 퇴원복','산모용품','편한 옷과 속옷'],
            ['입원 서류','기타','신분증, 산모수첩, 입원 안내문, 결제카드']
          ]],
          ['아기 가방','병원에서 조리원으로 이동할 때 필요한 옷을 확인해.',[
            ['배냇저고리','의류·손수건','퇴원용 한 벌 확인','배냇세트|배넷저고리'],
            ['속싸개','의류·손수건','제공 여부 확인'],
            ['겉싸개','의류·손수건','퇴원일 날씨에 맞춰 준비'],
            ['거즈 손수건','의류·손수건','세탁한 것만 가방에 담기','가제손수건|손수건'],
            ['신생아 기저귀','기저귀·위생','병원과 조리원에 제공 여부 확인','기저귀'],
            ['아기 물티슈','기저귀·위생','필요 수량 확인','물티슈']
          ]],
          ['보호자 가방','집에 있는 물건은 확보 방식을 기존 보유로 바꿔 줘.',[
            ['보호자 여벌 옷','기타','속옷과 양말 포함'],
            ['보호자 세면도구','기타','칫솔, 치약, 수건'],
            ['휴대폰 충전기','기타','긴 케이블과 보조배터리','충전기'],
            ['서류 파일','기타','출생증명서와 병원 서류 보관'],
            ['보호자 신분증','기타','출입 등록 방법과 주차 안내 확인']
          ]],
          ['집과 이동','수유용품은 수유 방식이 정해지면 수량을 조정해.',[
            ['아기 침대','수면·침구','단단하고 평평한 매트리스와 꼭 맞는 시트만 사용. 잠자리에서 베개·쿠션·이불 빼기','신생아침대'],
            ['기저귀 정리함','집안·수납','갈아줄 자리 옆에 기저귀와 물티슈 두기'],
            ['젖병','수유','수유 방식에 따라 필요한 만큼 준비'],
            ['젖병솔','수유','세척하고 말릴 자리 확인','젖병세척솔'],
            ['목욕 타월','목욕','목욕 후 바로 꺼낼 수 있는 자리에 두기','아기수건|밤부타올'],
            ['카시트','외출·이동','퇴원 전 차량과 카시트 설명서에 따라 설치 확인','바구니카시트']
          ],['아기 잠자리 안전 안내 · CDC','https://www.cdc.gov/sudden-infant-death/sleep-safely/index.html']]
        ];
        var start=careApplicationStart(state.home&&state.home.app&&state.home.app.pregnancy);
        return [
          ['출산 전','부천시 안내 기준으로 신청 시작일은 예정일 40일 전이야. 이용 전 최신 기준을 확인해.',[
            ['산모·신생아 건강관리 지원 신청','함께','부천시보건소에서 신청 자격과 필요 서류 확인. 업체 예약은 별도로 진행.','산후도우미지원신청|산후도우미바우처신청',start],
            ['분만실 연락처와 이동 경로 확인','아빠','야간 출입구, 주차, 대체 교통편을 함께 확인'],
            ['입원 가방 최종 점검','함께','산모·아기·보호자 가방과 당일 챙길 물건 확인','출산가방점검'],
            ['카시트 설치 확인','아빠','차량에서 고정 상태와 벨트 조절 방법 확인','카시트설치']
          ],['부천시보건소 신청 안내','https://pubhealth.bucheon.go.kr/site/homepage/menu/viewMenu?menuid=161004004003001']],
          ['출산 당일','예정된 입·퇴소일이 바뀌면 산후도우미 탭의 시작일도 조정해.',[
            ['조리원에 출산 소식 알리기','아빠','입소 가능일과 준비물 확인','조리원연락|산후조리원연락'],
            ['산후도우미 시작일 조율','아빠','업체에 퇴소 예정일을 알리고 방문 시간 확인','산후도우미업체연락'],
            ['양가 가족에게 연락','아빠','공유할 소식과 방문 일정을 먼저 상의','양가부모님연락'],
            ['학교에 출산 및 휴가 일정 알리기','함께','각자 학교 담당자에게 연락하고 제출 서류 확인']
          ]],
          ['퇴원 전','퇴원 수속 전에 필요한 서류를 한 번에 요청해.',[
            ['출생증명서 발급','아빠','제출처별 원본 필요 여부와 부수 확인','출생증명서'],
            ['보험 청구 서류 챙기기','아빠','개인·단체보험에 필요한 진료비 영수증, 세부내역서, 입퇴원확인서 등 확인'],
            ['퇴원 안내와 다음 진료일 확인','함께','산모와 아기의 예약일, 검사 결과 확인 방법 기록']
          ]],
          ['출생신고와 귀가','지원 금액과 신청 기한은 출생일과 거주지 기준으로 확인해.',[
            ['출생신고','아빠','행정복지센터에 준비 서류와 신고 기한 확인'],
            ['행복출산 원스톱 신청','함께','정부24 또는 행정복지센터에서 해당하는 지원과 별도 신청 항목 확인','행복출산원스톱서비스신청'],
            ['건강보험과 자녀 보험 확인','함께','건강보험 자격 반영과 가입한 보험의 출생 통지 절차 확인'],
            ['학교 복지와 가족수당 확인','함께','각 학교에 출산 복지점수, 가족수당과 증빙서류 문의'],
            ['전기요금 할인 확인','아빠','한전과 관리사무소에 출산가구 할인 적용 여부 문의'],
            ['자동차보험 자녀 할인 확인','아빠','기존 특약 적용 여부와 필요한 서류 확인'],
            ['어린이집 대기 신청 검토','함께','희망 입소 시기와 통학 동선을 정하고 아이사랑에서 확인'],
            ['귀가 전 집 정리','아빠','아기 잠자리를 비우고 수유용품 세척, 기저귀 교체 공간과 목욕 수건 확인']
          ]]
        ];
      }
      function suggestedMatch(row,records,items){
        function key(value){return String(value||'').replace(/[\s·,()\-]/g,'').toLowerCase();}
        var names=[row[0]].concat((row[3]||'').split('|')).map(key).filter(Boolean);
        return records.find(function(entry){
          return !(entry.supersededBy||[]).length&&names.includes(key(items?entry.content:entry.title));
        });
      }
      function renderPrepGuide(tab){
        var guide=el(tab==='items'?'prepBagGuide':'prepDayGuide');
        if(!guide||!guide.open)return;
        var body=guide.querySelector('.prep-guide-body'),p=preparationState,items=tab==='items';
        var expanded=Array.from(body.querySelectorAll('details[open]')).map(function(g){return g.dataset.group;});
        body.replaceChildren();
        function put(parent,tag,label){
          var node=document.createElement(tag);node.textContent=label;parent.appendChild(node);return node;
        }
        var records=items?p.items:p.plan&&p.plan.data.tasks;
        if(!records||(items?p.loadError:p.planError)){
          put(body,'p','목록을 확인할 수 없어. 다시 불러온 뒤 시도해 줘.');return;
        }
        put(body,'p','필요한 항목만 골라 저장해. 같은 이름은 기존 기록을 보여 줘. 비슷한 이름도 먼저 확인해 줘.');
        preparationSuggestions(tab).forEach(function(group,i){
          var section=put(body,'details','');section.dataset.group=group[0];section.open=expanded.includes(group[0]);
          var heading=put(section,'summary',group[0]),count=0;
          put(section,'p',group[1]);
          if(group[3])preparationLink(section,group[3][0],group[3][1]);
          group[2].forEach(function(row){
            var match=suggestedMatch(row,records,items),owner=items?['엄마','함께','아빠','함께'][i]:row[1];
            var line=put(section,'div','');line.className='prep-guide-line';
            var desc=put(line,'div','');put(desc,'strong',row[0]);
            put(desc,'small',match?(items?match.content+' · '+(PREP_STATES[match.prepState]||'등록됨'):match.title+' · '+(match.done?'완료':'등록됨'))+' · '+row[2]:owner+' · '+(row[4]?row[4]+'부터 · ':'')+row[2]);
            if(match)count++;
            var button=reactionButton('prep-guide-action',match?'열기':'+ 담기',function(){
              if(p.owner!==(state.session&&state.session.token)||p.saving||p.taskChanging)return;
              if(items?p.loading||p.loadError:p.planLoading||p.planError){toast('목록을 다시 확인한 뒤 담아 줘.');return;}
              var existing=suggestedMatch(row,items?p.items:p.plan.data.tasks,items);
              var editor=el(items?'prepItemEditor':'prepTaskEditor');
              if(items?p.itemDraft:p.taskDraft){
                toast('쓰던 내용을 저장하거나 취소한 뒤 골라 줘.');editor.scrollIntoView({block:'start'});return;
              }
              if(items){
                editPreparationItem(existing||{content:row[0],category:row[1],owner:owner,timing:'before',memo:group[0]+' · '+row[2]});
              }else{
                editPreparationTask(existing||{title:row[0],owner:owner,note:group[0]+' · '+row[2],dueDate:row[4]||'',certainty:row[4]?'conditional':'unverified'});
                if(!existing&&p.taskDraft){
                  p.taskDraft.dirty=true;
                  if(!keepPrep('tasks',p.taskDraft))toast('기기에 보관하지 못했어. 닫기 전에 저장해 줘.');
                }
                editor.scrollIntoView({block:'start'});editor.querySelector('input').focus();
              }
            });
            button.setAttribute('aria-label',row[0]+(match?' 열기':' 담기'));line.appendChild(button);
          });
          put(heading,'span',count+'/'+group[2].length+' 등록');
        });
      }
      function bindPreparation(){
        if(preparationState.bound)return;preparationState.bound=true;
        Array.prototype.forEach.call(document.querySelectorAll('[data-prep-tab]'),function(b){b.addEventListener('click',function(){preparationState.tab=b.getAttribute('data-prep-tab');renderPreparationTab();});});
        el('taskScope').onchange=el('hideDone').onchange=renderPreparationTasks;
        ['items','tasks'].forEach(function(tab){
          el(tab==='items'?'prepBagGuide':'prepDayGuide').addEventListener('toggle',function(){renderPrepGuide(tab);});
        });
        el('prepRetry').addEventListener('click',function(){loadChecklist();loadPreparationPlan();});
        el('prepAddTask').addEventListener('click',function(){editPreparationTask(null);});
      }
      function renderPreparationTab(){
        ['items','tasks','care'].forEach(function(tab){var active=preparationState.tab===tab;el('prepPanel_'+tab).classList.toggle('hidden',!active);var b=document.querySelector('[data-prep-tab="'+tab+'"]');if(b){b.classList.toggle('on',active);b.setAttribute('aria-current',active?'page':'false');}});
        if(preparationState.plan)renderPreparationPlan();
      }
      function loadChecklist(){
        var token=preparationOwner();if(!token)return Promise.resolve(false);
        state.checklistSerial=(state.checklistSerial||0)+1;state.homeSummaryChecklistLoading=false;
        var seq=++preparationState.seq;preparationState.loading=true;text(el('checklistStatus'),'준비물을 확인하는 중…');
        return callApi('apiGetChecklistV320',[token],20000).then(unwrap).then(function(data){
          if(!state.session||state.session.token!==token||seq!==preparationState.seq)return false;
          if(!data||!Array.isArray(data.items))throw new Error('목록 확인 실패');
          state.homeSummaryChecklistError=false;preparationState.items=data.items;state.homeSummaryChecklist=preparationState.items;state.homeSummaryChecklistAt=Date.now();preparationState.loading=false;preparationState.loadError='';
          renderHomeSummary(state.home&&state.home.app&&state.home.app.pregnancy);renderChecklist(preparationState.items);
          var draft=preparationState.itemDraft;
          if(draft&&draft.id&&!draft.conflict&&!data.items.some(function(i){return i.id===draft.id&&i.version===draft.version;})){
            draft.conflict=true;draft.error='다른 기기에서 바뀐 준비물이야. 저장 전 최신 값과 비교해 줘.';renderPreparationItemEditor();
          }
          return true;
        }).catch(function(error){if(state.session&&state.session.token===token&&seq===preparationState.seq){preparationState.loading=false;state.homeSummaryChecklistError=true;renderHomeSummary(state.home&&state.home.app&&state.home.app.pregnancy);preparationState.loadError=errorMessage(error);renderPrepGuide('items');text(el('checklistStatus'),'불러오지 못했어. '+preparationState.loadError);show(el('prepRetry'));}return false;});
      }
      function loadPreparationPlan(){
        var token=preparationOwner();if(!token)return Promise.resolve(false);
        var seq=++preparationState.planSeq, revision=state.revision;
        preparationState.planLoading=true;
        preparationState.planRequestedAt=Date.now();
        preparationState.planRevision=revision;
        preparationState.planPromise=callApi('apiGetPreparationPlanV500',[token],20000).then(unwrap).then(function(data){
          if(!state.session||state.session.token!==token||seq!==preparationState.planSeq)return false;
          var plan=data&&data.plan||null;
          if(!preparationState.plan||!plan||Number(plan.version)>=Number(preparationState.plan.version)){
            preparationState.plan=plan;
            if(preparationState.planDraft&&!preparationState.planDraft.dirty)preparationState.planDraft=null;
          }
          preparationState.planAt=Date.now();preparationState.planError='';
          if(!el('checklist').classList.contains('hidden')) renderPreparationPlan();
          return true;
        }).catch(function(error){
          if(!state.session||state.session.token!==token||seq!==preparationState.planSeq)return false;
          preparationState.planError=errorMessage(error);
          if(!el('checklist').classList.contains('hidden')){
            renderPrepGuide('tasks');
            text(el('prepPlanStatus'),'계획을 불러오지 못했어. '+preparationState.planError);
            show(el('prepRetry'));
          }
          return false;
        }).finally(function(){
          if(!state.session||state.session.token!==token||seq!==preparationState.planSeq)return;
          preparationState.planLoading=false;
          preparationState.planPromise=null;
          renderHomeAgenda(state.home&&state.home.app&&state.home.app.pregnancy);
        });
        return preparationState.planPromise;
      }
      function preparationFilter(item,filter){
        if(filter==='essential')return item.priority==='essential'&&item.timing==='before';
        if(filter==='owned')return item.prepState==='ready';
        if(filter==='used'||filter==='new')return item.method===filter&&!preparationReady(item)&&['hold','skip'].indexOf(item.prepState)<0&&item.timing!=='after';
        if(filter==='after')return item.timing==='after';
        if(filter==='hold')return ['hold','skip'].indexOf(item.prepState)>=0;
        return true;
      }
      function checklistSubtitle(item){
        var quantity=item.currentQuantity==null?'현재 수량 미확인':'현재 '+item.currentQuantity+item.unit;
        if(item.targetQuantity!=null)quantity+=' / 목표 '+item.targetQuantity+(item.targetMax!=null&&item.targetMax!==item.targetQuantity?'~'+item.targetMax:'')+item.unit;
        var bits=[quantity,PREP_METHODS[item.method]||'방식 미정',PREP_TIMINGS[item.timing]||'시기 미정'];
        if(item.owner)bits.push(item.owner);if(item.spent!=null&&String(item.spent)!=='')bits.push('기록한 지출 '+checklistMoney(item.spent)+'원');if(item.verification==='pending')bits.push('사용 적합성 확인 필요');return bits.join(' · ');
      }
      function renderChecklist(items){
        preparationState.items=items||[];
        renderPrepGuide('items');
        var active=items.filter(function(item){return !(item.supersededBy||[]).length;});
        var planned=active.filter(function(item){return !['hold','skip'].includes(item.prepState);});
        var complete=planned.filter(preparationReady).length;
        var summary=el('prepSummary');summary.replaceChildren();
        var heading=document.createElement('div');heading.className='prep-check-heading';
        var title=document.createElement('h3');title.textContent='🍼 출산 준비물 체크리스트';heading.appendChild(title);
        var pregnancy=state.home&&state.home.app&&state.home.app.pregnancy;
        if(pregnancy&&pregnancy.phase!=='BORN'&&isFinite(calendarDay(pregnancy.dueDate))){
          var days=calendarDay(pregnancy.dueDate)-calendarDay(today());
          var date=document.createElement('span');date.className='prep-due';date.textContent=(days===0?'예정일 오늘':days>0?'출산 D-'+days:'예정일 D+'+Math.abs(days))+' · '+pregnancy.dueDate.replace(/-/g,'.');heading.appendChild(date);
        }
        summary.appendChild(heading);
        var progressRow=document.createElement('div');progressRow.className='prep-check-heading prep-progress-label';
        var count=document.createElement('strong');count.textContent=complete+' / '+planned.length+'개 준비 완료';
        var percent=document.createElement('span');percent.textContent=(planned.length?Math.round(100*complete/planned.length):0)+'%';
        progressRow.append(count,percent);summary.appendChild(progressRow);
        var progress=document.createElement('progress');progress.max=planned.length||1;progress.value=complete;progress.setAttribute('aria-label','준비물 완료율');summary.appendChild(progress);
        var deferred=active.length-planned.length;
        if(deferred){var note=document.createElement('small');var held=active.filter(function(item){return item.prepState==='hold';}).length;
          note.textContent='구매 보류 '+held+'개 · 구매 안 함 '+(deferred-held)+'개';summary.appendChild(note);}
        text(el('checklistStatus'),preparationState.loading?'최신 준비물을 확인하는 중…':preparationState.loadError||'');if(!preparationState.loadError&&!preparationState.planError)hide(el('prepRetry'));
        var filters=el('checklistFilters');filters.replaceChildren();
        [['all','전체'],['todo','미완료만'],['used','당근'],['after','출산 후'],['hold','보류·구매 안 함']].forEach(function(pair){
          var button=document.createElement('button');button.type='button';button.className='chk-chip'+(preparationState.filter===pair[0]?' on':'');button.textContent=pair[1];button.setAttribute('aria-pressed',String(preparationState.filter===pair[0]));
          button.addEventListener('click',function(){preparationState.filter=pair[0];renderChecklist(items);Array.from(filters.children).find(function(child){return child.textContent===pair[1];}).focus();});filters.appendChild(button);
        });
        var recent=active.find(function(item){return item.id&&item.id===preparationState.recentId;});
        if(preparationState.restoreFilters){
          var restore=document.createElement('button');restore.className='home-text-button';restore.type='button';restore.textContent='이전 검색으로 돌아가기';
          restore.onclick=function(){
            var f=preparationState.restoreFilters;preparationState.restoreFilters=null;
            search.value=f.query;who.value=f.owner;preparationState.filter=f.filter;renderChecklist(items);search.focus();
          };
          summary.appendChild(restore);
        }
        if(recent){
          var jump=document.createElement('button');jump.type='button';jump.className='home-text-button';
          jump.textContent='최근 수정 · '+recent.content+' ›';
          jump.onclick=function(){
            if(search.value||who.value||preparationState.filter!=='all')preparationState.restoreFilters={query:search.value,owner:who.value,filter:preparationState.filter};
            search.value=who.value='';preparationState.filter='all';renderChecklist(items);
            var row=Array.from(el('checklistList').querySelectorAll('.prep-check-row')).find(function(node){return node.dataset.itemId===String(recent.id);});
            if(!row){toast('준비물을 찾을 수 없어. 목록을 새로 확인해 줘.');return;}
            if(row){row.classList.add('spotlight');row.scrollIntoView({block:'center'});row.querySelector('button').focus({preventScroll:true});}
          };
          summary.appendChild(jump);
        }
        var list=el('checklistList');list.replaceChildren();
        var search=el('prepSearch'),who=el('prepWho'),query='',owner='';
        if(search&&who&&typeof who.add==='function'){
          query=search.value.trim().toLowerCase();owner=who.value;
          var people=Array.from(new Set(active.map(function(item){return item.owner||'미지정';})));
          who.replaceChildren(new Option('담당 전체',''));
          people.forEach(function(person){who.add(new Option(person,person));});
          who.value=owner=people.includes(owner)?owner:'';
          search.oninput=who.onchange=function(){state.prepNextId='';renderChecklist(preparationState.items);};
          el('prepNext').onclick=function(){
            var rows=Array.from(list.querySelectorAll('.prep-check-row:not(.checked) input:not(:disabled)'));
            if(!rows.length){toast('표시된 준비물 중 남은 항목이 없어.');return;}
            var idx=rows.findIndex(function(input){return input.closest('.prep-check-row').dataset.itemId===state.prepNextId;});
            var next=rows[(idx+1)%rows.length];state.prepNextId=next.closest('.prep-check-row').dataset.itemId;
            next.focus({preventScroll:true});next.scrollIntoView({block:'center'});
          };
        }
        var groups=new Map();
        active.forEach(function(item){
          var category=item.category||'기타';
          if(!groups.has(category))groups.set(category,[]);
          groups.get(category).push(item);
        });
        groups.forEach(function(all,category){
          var shown=all.filter(function(item){
            if(owner&&owner!==(item.owner||'미지정'))return false;
            if(query&&!(item.content+' '+(item.model||'')).toLowerCase().includes(query))return false;
            if(preparationState.filter==='todo')return !preparationReady(item)&&!['hold','skip'].includes(item.prepState);
            if(preparationState.filter==='used')return item.method==='used';
            return preparationFilter(item,preparationState.filter);
          });
          if(!shown.length)return;
          var heading=document.createElement('h3');heading.className='prep-group-heading';
          var label=document.createElement('span');label.textContent=category;
          var count=document.createElement('small');var groupPlan=all.filter(function(item){return !['hold','skip'].includes(item.prepState);});
          count.textContent=groupPlan.filter(preparationReady).length+'/'+groupPlan.length;heading.append(label,count);list.appendChild(heading);
          var group=document.createElement('div');group.className='prep-check-group';
          shown.forEach(function(item){
            var row=document.createElement('div');row.dataset.itemId=item.id;row.className='prep-check-row'+(preparationReady(item)?' checked':'');
            var box=document.createElement('input');box.type='checkbox';box.className='prep-checkbox';box.checked=preparationReady(item);box.setAttribute('aria-label',item.content+' 준비 완료');
            box.disabled=preparationState.loading||preparationState.saving||['hold','skip'].includes(item.prepState);
            box.addEventListener('change',function(){
              var done=box.checked;box.checked=preparationReady(item);
              if(done&&item.verification==='pending'){editPreparationItem(item,true);return;}
              quickCheckPreparation(item,done,box);
            });
            var body=document.createElement('div');body.className='prep-check-body';var name=document.createElement('strong');name.textContent=item.content+(item.model&&!item.content.includes(item.model)?' ('+item.model+')':'');body.appendChild(name);
            var tag=item.prepState==='skip'||item.prepState==='hold'||item.prepState==='waiting'||item.prepState==='partial'?PREP_STATES[item.prepState]:item.method==='used'?'당근':item.timing==='after'?'출산 후':'';
            if(tag){var badge=document.createElement('span');badge.className='prep-check-tag';badge.textContent=tag;body.appendChild(badge);}
            var hint=[item.targetQuantity!=null?item.targetQuantity+item.unit:'',item.checkNotes||item.memo].filter(Boolean).join(' · ');
            if(hint){var sub=document.createElement('p');sub.textContent=hint;body.appendChild(sub);}
            var edit=document.createElement('button');edit.className='prep-check-edit';edit.type='button';edit.textContent='⋯';edit.setAttribute('aria-label',item.content+' 수정');edit.addEventListener('click',function(){editPreparationItem(item);});
            row.append(box,body,edit);group.appendChild(row);
          });list.appendChild(group);
        });
        if(!list.children.length){var empty=document.createElement('p');empty.className='comment-empty';empty.textContent=active.length?'이 조건에 맞는 준비물이 없어.':'첫 준비물을 추가해 봐.';list.appendChild(empty);}
      }
      function quickCheckPreparation(item,done,box){
        var token=state.session&&state.session.token;
        if(!token||preparationState.saving||preparationState.loading)return;
        var patch={prepState:done?'ready':'planned'};
        if(done&&item.targetQuantity!=null)patch.currentQuantity=Math.max(item.targetQuantity,item.currentQuantity||0);
        preparationState.saving=true;
        el('checklistList').querySelectorAll('input[type="checkbox"]').forEach(function(input){input.disabled=true;});
        text(el('checklistStatus'),'저장 중…');
        return callApi('apiSaveChecklistItemV500',[token,item.id,patch,item.version,uuid()],20000).then(unwrap).then(function(result){
          if(!state.session||state.session.token!==token)return;
          preparationState.saving=false;
          preparationState.recentId=item.id;Object.assign(item,patch,{version:result.version,done:done});
          renderChecklist(preparationState.items);
          state.checklistSerial=(state.checklistSerial||0)+1;state.homeSummaryChecklistLoading=false;state.homeSummaryChecklistError=false;state.homeSummaryChecklistAt=Date.now();
          state.homeSummaryChecklist=preparationState.items;
          renderHomeSummary(state.home&&state.home.app&&state.home.app.pregnancy);
          if(document.activeElement===document.body){
            var replacement=Array.from(el('checklistList').querySelectorAll('input')).find(function(input){return input.getAttribute('aria-label')===box.getAttribute('aria-label');});
            if(replacement)replacement.focus({preventScroll:true});
          }
        }).catch(function(error){
          if(!state.session||state.session.token!==token)return;
          preparationState.saving=false;renderChecklist(preparationState.items);
          if(error&&error.code==='CONFLICT')loadChecklist();
          toast(errorMessage(error));
        });
      }
      function preparationField(parent,key,labelText,value,options,type){
        var label=document.createElement('label');label.className='prep-field';var span=document.createElement('span');span.textContent=labelText;label.appendChild(span);
        var input=document.createElement(options?'select':type==='textarea'?'textarea':'input');input.name=key;input.id='prepField_'+key;
        if(options){Object.keys(options).forEach(function(k){var option=document.createElement('option');option.value=k;option.textContent=options[k];input.appendChild(option);});}
        else if(type!=='textarea'){input.type=type==='date'?'date':'text';if(type==='number')input.inputMode='numeric';}
        if(type==='textarea'){input.rows=3;label.classList.add('prep-wide');}input.value=value==null?'':String(value);label.appendChild(input);parent.appendChild(label);return input;
      }
      function editPreparationItem(item,complete){
        if(preparationState.saving)return;
        if(preparationState.itemDraft&&preparationState.itemDraft.dirty){toast('쓰던 준비물을 저장하거나 취소한 뒤 열어 줘.');el('prepItemEditor').scrollIntoView();return;}
        var draft=Object.assign({id:'',version:null,content:'',prepState:'planned',method:'unknown',timing:'unknown',priority:'unknown',targetQuantity:null,targetMax:null,currentQuantity:null,unit:'개',price:'',spent:'',remainingPrice:'',costScope:'preparation',category:'',owner:'',memo:'',model:'',purchaseUrl:'',checkNotes:'',verification:'not_required',needWeek:0},item||{});
        draft.touched={};
        if(complete){draft.touched.prepState=true;if(draft.targetQuantity!=null)draft.touched.currentQuantity=true;}
        if(complete&&!preparationReady(draft)){draft.prepState='ready';if(draft.targetQuantity!=null)draft.currentQuantity=Math.max(draft.targetQuantity,draft.currentQuantity||0);}
        draft.requestId=uuid();preparationState.itemDraft=draft;
        if(!draft.id&&draft.content){draft.dirty=true;if(!keepPrep('items',draft))draft.error='기기에 보관하지 못했어. 닫기 전에 저장해 줘.';}
        renderPreparationItemEditor();
        var editor=el('prepItemEditor');if(editor.scrollIntoView)editor.scrollIntoView({block:'start',behavior:'smooth'});var first=editor.querySelector('input');if(first)first.focus();return true;
      }
      function renderPreparationItemEditor(){
        var d=preparationState.itemDraft,root=el('prepItemEditor');root.innerHTML='';if(!d)return;
        var title=document.createElement('h3');title.textContent=d.id?'준비물 정보 수정':'새 준비물';root.appendChild(title);
        var form=document.createElement('fieldset');form.className='prep-fields';form.disabled=preparationState.saving;var controls={};
        function add(parent,key,label,options,type){var input=preparationField(parent,key,label,d[key],options,type);controls[key]=input;input.addEventListener('input',function(){d[key]=input.value;if(d.touched)d.touched[key]=true;d.dirty=true;status.textContent=keepPrep('items',d)?'이 기기에만 보관 중':'기기에 보관하지 못했어. 닫기 전에 저장해 줘.';});input.addEventListener('change',function(){d[key]=input.value;if(d.touched)d.touched[key]=true;d.dirty=true;status.textContent=keepPrep('items',d)?'이 기기에만 보관 중':'기기에 보관하지 못했어. 닫기 전에 저장해 줘.';});return input;}
        add(form,'content','물품명');add(form,'prepState','준비 상태',PREP_STATES);add(form,'memo','메모',null,'textarea');
        var detailsBox=document.createElement('details');detailsBox.className='chk-edit-details';var caption=document.createElement('summary');caption.textContent='기존 상세 정보';detailsBox.open=d.verification==='pending'&&d.prepState==='ready';detailsBox.appendChild(caption);var extra=document.createElement('div');extra.className='prep-fields';
        var categories={'':'분류 미정'};PREP_CATEGORIES.concat([d.category||'']).filter(Boolean).forEach(function(c){categories[c]=c;});
        add(form,'category','분류',categories);add(extra,'method','확보 방식',PREP_METHODS);add(extra,'timing','필요 시점',PREP_TIMINGS);add(extra,'priority','중요도',PREP_PRIORITIES);add(extra,'targetQuantity','목표 최소 수량',null,'number');add(extra,'targetMax','목표 최대 수량',null,'number');add(extra,'currentQuantity','현재 수량',null,'number');add(extra,'unit','수량 단위');add(extra,'owner','담당',{'':'미정','엄마':'엄마','아빠':'아빠','함께':'함께'});add(extra,'price','예상가격 · 항목 전체 원',null,'number');add(extra,'remainingPrice','부족분 예상 비용 · 일부 확보 시',null,'number');add(extra,'spent','실제 지출 · 무료는 0, 미확인은 빈칸',null,'number');add(extra,'costScope','지출 구분',{preparation:'이번 출산 준비 지출',existing:'기존 보유 · 이번 지출에서 제외'});add(extra,'model','상품·모델');add(extra,'purchaseUrl','구매 링크');add(extra,'verification','사용 적합성·안전 확인',{not_required:'추가 확인 항목 없음',pending:'확인 필요',verified:'확인 완료'});add(extra,'needWeek','필요 주차 · 미정은 0',null,'number');add(extra,'checkNotes','제품 호환·검수할 사항',null,'textarea');detailsBox.appendChild(extra);
        var sources=document.createElement('p');sources.className='prep-source';sources.textContent='출처: '+((d.provenance||[]).map(function(p){return (p.label||'원본')+(p.date?' · '+p.date:'');}).join(' / ')||'사용자 입력')+(d.updatedAt?'\n최근 수정 '+d.updatedAt.slice(0,10):'');detailsBox.appendChild(sources);root.appendChild(form);form.appendChild(detailsBox);
        var status=document.createElement('p');status.className='upload-note';status.setAttribute('role','status');status.setAttribute('aria-live','polite');status.textContent=d.error||(d.verification==='pending'&&d.prepState==='ready'?'사용 적합성을 확인한 뒤 저장해 줘.':'');root.appendChild(status);
        var actions=document.createElement('div');actions.className='prep-form-actions';
        var cancel=document.createElement('button');cancel.type='button';cancel.className='secondary';cancel.textContent='취소';cancel.disabled=preparationState.saving;cancel.addEventListener('click',function(){exitPrep('items');});actions.appendChild(cancel);
        if(d.id){var del=document.createElement('button');del.type='button';del.className='secondary';del.textContent='삭제';del.disabled=preparationState.saving;del.addEventListener('click',function(){deletePreparationItem(d);});actions.appendChild(del);}
        if(d.conflict){var latest=document.createElement('button');latest.type='button';latest.className='secondary';latest.textContent='최신 값과 비교';latest.addEventListener('click',function(){comparePreparationItem(d,status);});actions.appendChild(latest);}
        var save=document.createElement('button');save.type='button';save.className='save';save.textContent=preparationState.saving?'저장 중…':'저장';save.disabled=preparationState.saving;save.addEventListener('click',savePreparationItem);actions.appendChild(save);root.appendChild(actions);
      }
      function updateUntouched(d,latest,root){
        // Older saved drafts do not have field metadata. Show the complete comparison in that case.
        if(!d.touched)return;
        root.querySelectorAll('[name]').forEach(function(control){
          var key=control.name;
          if(!d.touched[key]&&Object.prototype.hasOwnProperty.call(latest,key))d[key]=latest[key];
        });
      }
      function comparePreparationItem(d,status){
        loadChecklist().then(function(ok){if(!ok||preparationState.itemDraft!==d)return;var latest=preparationState.items.filter(function(i){return i.id===d.id;})[0];if(!latest){status.textContent='다른 기기에서 삭제한 항목이야. 입력은 보관 중이야.';return;}
          var changed=['content','prepState','method','timing','priority','targetQuantity','targetMax','currentQuantity','unit','price','spent','remainingPrice','memo','verification','checkNotes','category','owner','model','purchaseUrl','costScope','needWeek'].filter(function(k){return String(latest[k]==null?'':latest[k])!==String(d[k]==null?'':d[k]);});
          var lines=changed.map(function(k){return (PREP_FIELD_LABELS[k]||'항목')+': 서버 '+preparationDisplayValue(k,latest[k])+' / 내 입력 '+preparationDisplayValue(k,d[k]);}).join('\n');
          status.textContent='서버: '+latest.content+' · '+(PREP_STATES[latest.prepState]||'미확인')+' · '+checklistSubtitle(latest)+'\n'+lines+'\n내 입력을 유지하고 있어. 비교 후 다시 저장하려면 아래 버튼을 눌러 줘.';
          var b=document.createElement('button');b.type='button';b.className='secondary';b.textContent='비교했어 · 내 입력으로 다시 저장 준비';b.addEventListener('click',function(){updateUntouched(d,latest,el('prepItemEditor'));d.version=latest.version;d.conflict=false;keepPrep('items',d);d.error='최신 값과 비교했어. 저장을 눌러 반영해 줘.';renderPreparationItemEditor();});status.parentNode.appendChild(b);
        });
      }
      function savePreparationItem(){
        var token=state.session&&state.session.token,d=preparationState.itemDraft;if(!d||!token||token!==preparationState.owner||preparationState.saving)return Promise.resolve(false);
        if(d.prepState==='ready'&&d.verification==='pending'){d.error='기존 상세 정보에서 사용 적합성을 확인한 뒤 저장해 줘.';renderPreparationItemEditor();return Promise.resolve(false);}
        if(d.conflict){toast('최신 값과 먼저 비교해 줘. 입력은 유지했어.');return Promise.resolve(false);}
        var payload={};['content','prepState','method','timing','priority','targetQuantity','targetMax','currentQuantity','unit','price','spent','remainingPrice','costScope','category','owner','memo','model','purchaseUrl','checkNotes','verification','needWeek'].forEach(function(k){payload[k]=d[k];});
        var invalidCount=['targetQuantity','targetMax','currentQuantity','needWeek'].some(function(k){var v=payload[k];return v!=null&&String(v)!==''&&(!/^\d+$/.test(String(v))||Number(v)>9999);});
        if(invalidCount){d.error='수량과 주차는 0 이상의 정수로 적어 줘. 수량을 모르면 빈칸으로 남겨 둬.';renderPreparationItemEditor();return Promise.resolve(false);}
        ['targetQuantity','targetMax','currentQuantity'].forEach(function(k){payload[k]=payload[k]===''||payload[k]==null?null:Number(payload[k]);});payload.quantity=payload.targetQuantity||0;payload.needWeek=Number(payload.needWeek)||0;
        preparationState.saving=true;renderPreparationItemEditor();
        return callApi('apiSaveChecklistItemV500',[token,d.id,payload,d.version,d.requestId],20000).then(unwrap).then(function(result){
          if(!state.session||state.session.token!==token)return false;preparationState.recentId=d.id||result.id;preparationState.saving=false;forgetPrep('items');preparationState.itemDraft=null;el('prepItemEditor').innerHTML='';toast('준비물 정보를 저장했어 🌱');return loadChecklist();
        }).catch(function(error){if(state.session&&state.session.token===token){preparationState.saving=false;d.error=errorMessage(error);d.conflict=error&&error.code==='CONFLICT';renderPreparationItemEditor();}return false;});
      }
      function deletePreparationItem(d){
        if(preparationState.saving||!confirm(d.content+' 항목을 삭제할까? 되돌릴 수 있어.'))return;
        var token=preparationOwner();preparationState.saving=true;renderPreparationItemEditor();
        callApi('apiDeleteChecklistItemV320',[token,d.id,d.version],20000).then(unwrap).then(function(result){
          if(!state.session||state.session.token!==token)return;preparationState.saving=false;forgetPrep('items');preparationState.itemDraft=null;el('prepItemEditor').innerHTML='';loadChecklist();toast('준비물을 삭제했어.','되돌리기',function(){if(!state.session||state.session.token!==token)return;callApi('apiRestoreChecklistItemV450',[token,d.id,result.version],16000).then(unwrap).then(loadChecklist).catch(function(e){toast(errorMessage(e));});});
        }).catch(function(error){if(state.session&&state.session.token===token){preparationState.saving=false;d.error=errorMessage(error);d.conflict=error&&error.code==='CONFLICT';renderPreparationItemEditor();}});
      }
      function addChecklistItem(){var name=String(el('checkItemInput').value||'').trim();if(!name){toast('준비물 이름을 적어 줘.');return;}if(editPreparationItem({content:name}))el('checkItemInput').value='';}
      function preparationServiceDates(start,days,excluded){
        if(!/^\d{4}-\d{2}-\d{2}$/.test(start||'')||!Number.isInteger(Number(days))||Number(days)<1||Number(days)>60)return [];
        var d=new Date(start+'T12:00:00Z'),out=[];if(!isFinite(d.getTime())||d.toISOString().slice(0,10)!==start)return [];
        var skips=excluded||[];for(var n=0;n<365&&out.length<Number(days);n++){var key=d.toISOString().slice(0,10),day=d.getUTCDay();if(day!==0&&day!==6&&skips.indexOf(key)<0)out.push(key);d.setUTCDate(d.getUTCDate()+1);}return out;
      }
      function renderPreparationServiceCalendar(data){
        var root=el('prepServiceCalendar');root.innerHTML='';var dates=preparationServiceDates(data.serviceStart,Number(data.serviceDays),(data.excludedDates||[]));var p=document.createElement('p');p.textContent=dates.length?'시작일 '+(data.dateCertainty==='confirmed'?'확정':'예상')+' · '+dates.length+'회 이용 시 종료 예상 '+dates[dates.length-1]:'퇴원·조리원 퇴소 후 실제 서비스 시작일을 정하면 예상 이용일을 계산해.';root.appendChild(p);
        var note=document.createElement('p');note.className='upload-note';note.textContent='주말과 입력한 휴무일을 제외한 예상이야. 공휴일·업체 휴무·중단일을 확인해 휴무일에 추가해 줘. 확정 일정은 업체 계약이 기준이야.';root.appendChild(note);
        if(dates.length){var list=document.createElement('div');list.className='prep-date-list';dates.forEach(function(date,i){var span=document.createElement('span');span.textContent=(i+1)+'회 '+date.slice(5);list.appendChild(span);});root.appendChild(list);}
      }
      function renderPreparationPlan(){
        var plan=preparationState.plan;if(!plan){text(el('prepPlanStatus'),'계획을 불러오는 중…');return;}
        text(el('prepPlanStatus'),preparationState.taskNotice||'상담 답변·계약 확정과 참고 정보를 구분해 기록해.');
        renderPreparationTasks();if(!preparationState.planDraft)renderPreparationCareForm();renderPreparationServiceCalendar(preparationState.planDraft||plan.data);renderPreparationEvidence();
      }
      function renderPreparationTasks(){
        renderPrepGuide('tasks');
        if(!preparationState.taskDraft&&preparationState.plan){
          var stored;try{stored=JSON.parse(storageGet('ilkong_task_'+currentUserId()));}catch(e){}
          if(stored&&stored.id){delete stored.conflict;stored.dirty=true;editPreparationTask(stored);}
        }
        var plan=preparationState.plan;if(!plan)return;var tasks=plan.data.tasks||[],root=el('prepTasks');root.innerHTML='';var completed=tasks.filter(function(t){return t.done;}).length;text(el('prepTaskSummary'),'할 일 '+completed+'/'+tasks.length+' 완료 · 미확인·조건부 일정은 확정 전 다시 확인해');
        var scope=el('taskScope').value||'all',hideDone=el('hideDone').checked;
        var matches=tasks.filter(function(t){return taskMatches(t,scope,hideDone);});
        if(!matches.length)text(root,tasks.length?'선택한 조건에 맞는 할 일이 없어.':'아직 할 일이 없어.');
        if(scope!=='all'||hideDone){
          text(el('prepTaskSummary'),'조건에 맞는 할 일 '+matches.length+'개 · 전체 '+tasks.length+'개');
          if(!matches.length)root.appendChild(reactionButton('home-text-button','조건 지우기',function(){filterTasks('all',false);}));
        }
        matches.sort(function(a,b){return Number(a.done)-Number(b.done)||String(a.dueDate||'9999').localeCompare(String(b.dueDate||'9999'));}).forEach(function(task){
          var row=document.createElement('div');row.className='prep-task';row.tabIndex=-1;row.dataset.taskId=String(task.id);var label=document.createElement('label'),input=document.createElement('input');input.type='checkbox';input.checked=!!task.done;input.disabled=preparationState.saving||preparationState.taskChanging;input.addEventListener('change',function(){changeTask(task,{done:input.checked},input.checked?'할 일을 완료했어 🌱':'다시 할 일로 돌려놨어.').then(function(result){if(result.reason)toast(result.reason);});});label.appendChild(input);var title=document.createElement('span');title.textContent=task.title;label.appendChild(title);row.appendChild(label);
          var p=document.createElement('p');p.className='prep-sub';p.textContent=[task.dueDate||'날짜 미정',task.certainty==='confirmed'?'확정':task.certainty==='conditional'?'조건부':'확인 필요',task.owner,task.note].filter(Boolean).join(' · ');row.appendChild(p);
          var edit=document.createElement('button');edit.type='button';edit.className='secondary';edit.textContent='일정·내용 수정';edit.disabled=preparationState.saving;edit.addEventListener('click',function(){editPreparationTask(task);});row.appendChild(edit);if(task.sourceUrl)addTaskOrigin(row,task);root.appendChild(row);
        });
      }
      function sameTask(a,b){
        return !!a&&!!b&&!!a.done===!!b.done&&JSON.stringify(taskValues(a))===JSON.stringify(taskValues(b));
      }
      // 화면에서 본 할 일 하나만 바꾼다. 다른 항목이 먼저 저장됐으면 최신 목록에 내 변경만 한 번 다시 적용하고,
      // 같은 항목을 상대가 바꿨거나 지웠으면 덮지 않고 이유를 알려 준다.
      function changeTask(task,change,message){
        var owner=preparationState.owner,field=Object.keys(change)[0];
        if(preparationState.saving||preparationState.taskChanging||!preparationState.plan)return Promise.resolve({ok:false,reason:'앞선 변경을 저장하는 중이야. 잠시 뒤 다시 눌러 줘.'});
        preparationState.taskChanging=true;preparationState.taskNotice='';
        function current(){return !!(state.session&&state.session.token===owner&&preparationState.owner===owner);}
        function attempt(retry){
          var plan=preparationState.plan,latest=plan.data.tasks.find(function(t){return t.id===task.id;});
          if(!latest)return {ok:false,reason:'상대가 이 할 일을 지웠어. 최신 목록을 보여 줄게.'};
          if(latest[field]===change[field])return {ok:true};
          if(!sameTask(latest,task)){
            return {ok:false,reason:field==='owner'&&latest.owner!==task.owner?'상대가 먼저 맡았어. 지금 담당은 '+latest.owner+'야.':'상대가 이 할 일을 먼저 바꿨어. 최신 내용을 확인하고 다시 눌러 줘.'};
          }
          var tasks=plan.data.tasks.map(function(t){return t.id===task.id?Object.assign({},t,change):t;});
          return savePreparationPlanPatch({tasks:tasks},plan.version,false,{reload:true,message:message}).then(function(ok){
            if(ok)return {ok:true};
            if(!current())return {ok:false};
            var code=preparationState.lastPlanErrorCode;
            if(code!=='CONFLICT'||retry)return {ok:false,reason:code==='CONFLICT'?'목록이 계속 바뀌고 있어. 잠시 뒤 다시 눌러 줘.':'저장하지 못했어. '+(preparationState.lastPlanError||'연결을 확인하고 다시 눌러 줘.')};
            return loadPreparationPlan().then(function(){
              if(!current())return {ok:false};
              return preparationState.plan&&preparationState.plan.version>plan.version?attempt(true):{ok:false,reason:'최신 목록을 확인하지 못했어. 연결 후 다시 눌러 줘.'};
            });
          });
        }
        return Promise.resolve().then(function(){return attempt(false);}).then(function(result){
          if(!current())return {ok:false};
          preparationState.taskChanging=false;preparationState.taskNotice=result.reason||'';
          if(!el('checklist').classList.contains('hidden'))renderPreparationPlan();
          return result;
        });
      }
      function taskValues(t){
        return ['title','dueDate','certainty','owner','note'].reduce(function(values,key){
          values[key]=String(t[key]||'');return values;
        },{});
      }
      // Completion belongs to the checkbox, never to the text editor.
      function mergeTaskFields(d,latest){
        var edits=taskValues(d),base=d.baseFields||{},current=taskValues(latest),overlap=[];
        Object.keys(edits).forEach(function(k){
          if(edits[k]===current[k])return;
          if(edits[k]===base[k])edits[k]=current[k];
          else if(current[k]!==base[k])overlap.push(k);
        });
        return {entry:Object.assign({},latest,edits),overlap:overlap};
      }
      function editPreparationTask(task){
        if(preparationState.saving||!preparationState.plan)return;
        var existing=preparationState.taskDraft,key='ilkong_task_'+currentUserId();
        if(existing){
          if(task&&task.id===existing.id||!task&&!preparationState.plan.data.tasks.some(function(t){return t.id===existing.id;})){
            el('prepTaskEditor').querySelector('input').focus();return;
          }
          if((existing.dirty||hasLocalDraft(key))&&!confirm('쓰던 할 일 초안을 버리고 다른 일정을 열까? 취소하면 이어 쓸 수 있어.'))return;
          if(!removeDeviceDraft(key))return;
        }
        var d=Object.assign({id:uuid(),title:'',done:false,dueDate:'',certainty:'unverified',owner:'함께',note:'',sourceUrl:'',baseVersion:preparationState.plan.version},task||{}),root=el('prepTaskEditor');preparationState.taskDraft=d;root.innerHTML='';
        if(!d.baseFields&&d.baseVersion===preparationState.plan.version){
          var source=preparationState.plan.data.tasks.find(function(t){return t.id===d.id;});
          if(source)d.baseFields=taskValues(source);
        }
        if(d.sourceUrl)addTaskOrigin(root,d);
        var fields=document.createElement('fieldset');fields.className='prep-fields';[['title','할 일'],['dueDate','목표 날짜',null,'date'],['certainty','일정 확실성',{confirmed:'확정',conditional:'조건부',unverified:'확인 필요'}],['owner','담당',{'엄마':'엄마','아빠':'아빠','함께':'함께'}],['note','메모',null,'textarea']].forEach(function(f){var input=preparationField(fields,f[0],f[1],d[f[0]],f[2],f[3]);if(f[0]==='owner')input.id='prepTask_owner';
          input.addEventListener('input',function(){
            d[f[0]]=input.value;d.dirty=true;
            status.textContent=keepPrep('tasks',d)?'이 기기에만 보관 중':'보관할 수 없어. 화면을 닫기 전에 저장해 줘.';
          });});root.appendChild(fields);
        var status=document.createElement('p');status.className='upload-note';status.setAttribute('role','status');root.appendChild(status);var actions=document.createElement('div');actions.className='prep-form-actions';var cancel=document.createElement('button');cancel.type='button';cancel.className='secondary';cancel.textContent='취소';cancel.addEventListener('click',function(){exitPrep('tasks');});actions.appendChild(cancel);
        var save=reactionButton('save','할 일 저장',submit);
        actions.appendChild(save);root.appendChild(actions);
        function current(){return preparationState.taskDraft===d&&state.session&&preparationState.owner===state.session.token;}
        function lock(value){fields.disabled=save.disabled=cancel.disabled=value;}
        function compare(){
          if(!current())return;
          var plan=preparationState.plan,latest=plan.data.tasks.find(function(t){return t.id===d.id;});
          if(!latest&&d.baseFields){
            var stored=keepPrep('tasks',d);
            status.textContent='상대가 이 할 일을 지웠어. 내가 쓴 내용은 '+(stored?'이 기기에 남아 있어.':'아직 화면에만 있어.');
            var leave=reactionButton('secondary','지운 대로 두기',function(){
              if(!current()||!removeDeviceDraft(key))return;
              preparationState.taskDraft=null;root.replaceChildren();renderPreparationTasks();toast('지운 상태로 뒀어.');
            });
            var remake=reactionButton('secondary','새 할 일로 다시 만들기',function(){
              if(!current())return;
              leave.remove();remake.remove();
              d.id=uuid();delete d.baseFields;d.done=false;d.baseVersion=preparationState.plan.version;d.dirty=true;keepPrep('tasks',d);
              status.textContent='새 할 일로 바꿨어. 내용을 확인하고 저장해 줘.';lock(false);save.focus();
            });
            leave.classList.add('task-resolution');remake.classList.add('task-resolution');
            actions.append(leave,remake);status.scrollIntoView({block:'nearest'});return;
          }
          var merged=latest&&mergeTaskFields(d,latest);
          var labels={title:'제목',dueDate:'날짜',certainty:'일정 확실성',owner:'담당',note:'메모'};
          var conflict=merged&&merged.overlap.length;
          var message=latest?[latest.title,latest.owner,latest.done?'완료':'미완료',latest.dueDate||'날짜 미정',latest.note].filter(Boolean).join(' · '):'다른 일정이 변경됐어.';
          status.textContent=(latest?'최신 할 일 · ':'')+message+(conflict?'\n둘이 모두 수정한 항목 · '+merged.overlap.map(function(k){return labels[k];}).join(', '):'\n바꾸지 않은 항목은 최신 상태로 유지할게.');
          if(conflict)status.textContent+='\n'+merged.overlap.map(function(k){
            return labels[k]+' · 최신 '+(latest[k]||'비어 있음')+' / 내 입력 '+(d[k]||'비어 있음');
          }).join('\n');
          var mine=reactionButton('secondary',conflict?'비교했어 · 내 입력 사용':'비교했어 · 변경 반영',function(){accept(false);});
          var theirs=reactionButton('secondary','겹친 항목은 최신 값 사용',function(){accept(true);});
          mine.classList.add('task-resolution');theirs.classList.add('task-resolution');
          actions.appendChild(mine);if(conflict)actions.appendChild(theirs);
          status.scrollIntoView({block:'nearest'});
          function accept(useLatest){
            if(!current())return;
            mine.remove();theirs.remove();
            if(latest){
              if(useLatest)merged.overlap.forEach(function(k){merged.entry[k]=latest[k];});
              Object.assign(d,taskValues(merged.entry),{baseFields:taskValues(latest),done:latest.done});
              Array.from(fields.querySelectorAll('[name]')).forEach(function(field){field.value=d[field.name]||'';});
            }
            d.baseVersion=plan.version;d.dirty=true;
            status.textContent=keepPrep('tasks',d)?'최신 상태를 반영했어. 확인하고 저장해 줘.':'기기 보관 실패 · 닫기 전에 저장해 줘.';
            lock(false);save.focus();
          }
        }
        function submit(){
          if(!current()||preparationState.saving||save.disabled)return;
          var plan=preparationState.plan,tasks=plan.data.tasks.slice(),index=tasks.findIndex(function(t){return t.id===d.id;});
          lock(true);
          if(d.baseVersion!==plan.version||index<0&&d.baseFields){fields.disabled=true;cancel.disabled=false;compare();return;}
          var entry=Object.assign({id:d.id,done:index>=0?tasks[index].done:false,sourceUrl:(index>=0?tasks[index].sourceUrl:d.sourceUrl)||''},taskValues(d));
          if(index<0)tasks.push(entry);else tasks[index]=entry;
          savePreparationPlanPatch({tasks:tasks},d.baseVersion,false,{reload:true,message:'할 일을 저장했어.'}).then(function(ok){
            if(!current())return;
            if(ok){
              removeDeviceDraft(key);preparationState.taskDraft=null;root.replaceChildren();
              if(!taskMatches(entry,el('taskScope').value,el('hideDone').checked)){
                toast('현재 조건에서는 이 할 일이 보이지 않아.','전체 보기',function(){
                  if(state.session&&state.session.token===preparationState.owner)filterTasks('all',false);
                });
              }
              return;
            }
            if(preparationState.lastPlanErrorCode!=='CONFLICT'){
              lock(false);status.textContent='저장하지 못했어. 입력은 유지했어.';return;
            }
            text(status,'변경된 할 일을 확인 중…');
            loadPreparationPlan().then(function(ok){
              if(!current())return;
              cancel.disabled=false;
              if(ok)compare();
              else {lock(false);text(status,'최신 내용을 확인하지 못했어. 연결 후 다시 시도해 줘.');}
            });
          });
        }
      }
      function renderPreparationCareForm(){
        var plan=preparationState.plan;if(!plan)return;var d=preparationState.planDraft||readPrep('care')||Object.assign({},plan.data,{version:plan.version,touched:{}}),root=el('prepCareForm');
        if(d.version!==plan.version){d.conflict=true;d.error='다른 기기에서 계획이 바뀌었어. 최신 계획과 비교해 줘.';}preparationState.planDraft=d;root.innerHTML='';
        var fieldset=document.createElement('fieldset');fieldset.className='prep-fields';fieldset.disabled=preparationState.saving;
        function add(parent,key,label,options,type){var v=key==='excludedDates'?(d[key]||[]).join('\n'):d[key];var input=preparationField(parent,key,label,v,options,type);input.addEventListener('input',function(){d[key]=key==='excludedDates'?input.value.split(/\s+/).filter(Boolean):input.value;d.dirty=true;if(d.touched)d.touched[key]=true;status.textContent=keepPrep('care',d)?'이 기기에만 보관 중':'기기에 보관하지 못했어. 닫기 전에 저장해 줘.';if(['serviceStart','serviceDays','excludedDates','dateCertainty'].indexOf(key)>=0)renderPreparationServiceCalendar(d);});return input;}
        add(fieldset,'provider','상담 업체');add(fieldset,'preferredCarer','희망 관리사 · 배정 확정과 별개');add(fieldset,'bookingStatus','예약·계약 상태',{considering:'검토 중',contacting:'상담 중',quoted:'조건·견적 수령',deposit_paid:'예약금 납부',contracted:'계약 확인',assigned:'관리사 배정 확인',active:'이용 중',finished:'이용 종료'});add(fieldset,'subsidyStatus','정부지원 진행',{not_applied:'신청 전',preparing:'서류 준비',applied:'신청 완료',approved:'선정 완료',rejected:'미선정'});
        var details=document.createElement('details');details.className='prep-details';var caption=document.createElement('summary');caption.textContent='일정·비용·계약 상세 입력';details.appendChild(caption);var extra=document.createElement('div');extra.className='prep-fields';
        add(extra,'backupCarers','예비 관리사');add(extra,'counselDate','실제 상담일',null,'date');add(extra,'careCenterChoice','조리원 계획',{unknown:'미정',none:'이용 안 함',two_weeks:'2주 검토',three_weeks:'3주 검토',other:'그 외 · 메모에 기록'});add(extra,'serviceStart','서비스 시작일',null,'date');add(extra,'dateCertainty','시작일 확실성',{estimated:'예상',confirmed:'업체와 확정'});add(extra,'serviceDays','서비스 이용일 수',null,'number');add(extra,'excludedDates','공휴일·업체 휴무일 · YYYY-MM-DD 한 줄씩',null,'textarea');add(extra,'budgetTarget','확보 목표 예산 · 확정 가격 아님',null,'number');add(extra,'deposit','실제 납부한 예약금 · 미확인은 빈칸',null,'number');add(extra,'quotedTotal','확정 견적 본인부담 총액',null,'number');add(extra,'extraCost','총액 외 추가금',null,'number');add(extra,'depositIncluded','예약금이 본인부담 총액에 포함되나요?',{unknown:'아직 확인 전',yes:'포함됨',no:'별도 비용'});add(extra,'contractNotes','상담 답변·지명·환불·추가금·대여·계약 근거',null,'textarea');details.appendChild(extra);fieldset.appendChild(details);root.appendChild(fieldset);
        var budget=document.createElement('p');budget.className='prep-budget';var total=d.quotedTotal===''||d.quotedTotal==null?null:Number(d.quotedTotal),deposit=d.deposit===''||d.deposit==null?null:Number(d.deposit);budget.textContent='확보 목표 '+checklistMoney(d.budgetTarget)+'원 · 2026년 참고 본인부담 '+checklistMoney(plan.data.referenceCost)+'원\n2027년 확정 견적 '+(total==null?'미확인':checklistMoney(total)+'원')+' · 납부 예약금 '+(deposit==null?'미확인':checklistMoney(deposit)+'원')+'\n예약금 포함 여부를 확인한 뒤 남은 납부액을 계산해. 정부지원·첫만남이용권을 같은 비용에서 두 번 차감하지 않아.';
        if(total!=null&&deposit!=null&&d.depositIncluded==='yes')budget.textContent+='\n남은 본인부담 '+checklistMoney(Math.max(0,total-deposit))+'원'+(d.extraCost!==''&&d.extraCost!=null?' · 별도 추가금 '+checklistMoney(d.extraCost)+'원':' · 추가금 미확인');root.appendChild(budget);
        var status=document.createElement('p');status.className='upload-note';status.setAttribute('role','status');status.textContent=d.error||'입력은 이 기기에 임시 보관돼. 저장을 눌러 두 사람에게 반영해 줘.';root.appendChild(status);
        var actions=document.createElement('div');actions.className='prep-form-actions';
        if(d.conflict){var compare=document.createElement('button');compare.type='button';compare.className='secondary';compare.textContent='최신 계획과 비교';compare.addEventListener('click',function(){loadPreparationPlan().then(function(ok){if(!ok||preparationState.planDraft!==d)return;var p=preparationState.plan;var differences=Object.keys(d).filter(function(k){return ['version','dirty','savedAt','touched','error','conflict','sources','reviews','contractQuestions','referenceCost','referenceYear','tasks','decisions'].indexOf(k)<0&&JSON.stringify(p.data[k])!==JSON.stringify(d[k]);}).map(function(k){return (PREP_FIELD_LABELS[k]||'항목')+': 서버 '+preparationDisplayValue(k,p.data[k])+' / 내 입력 '+preparationDisplayValue(k,d[k]);});status.textContent='최신 희망 관리사 '+p.data.preferredCarer+'\n'+differences.join('\n');var accept=document.createElement('button');accept.type='button';accept.className='secondary';accept.textContent='비교했어 · 내 입력 유지';accept.addEventListener('click',function(){updateUntouched(d,p.data,el('prepCareForm'));d.version=p.version;d.conflict=false;keepPrep('care',d);d.error='비교한 내용을 저장할 수 있어.';renderPreparationCareForm();renderPreparationServiceCalendar(d);});actions.appendChild(accept);});});actions.appendChild(compare);}
        var save=document.createElement('button');save.type='button';save.className='save';save.textContent=preparationState.saving?'저장 중…':'상담·계획 저장';save.disabled=preparationState.saving;save.addEventListener('click',function(){if(d.conflict){toast('최신 계획과 먼저 비교해 줘.');return;}savePreparationPlanPatch(d,d.version,true);});actions.appendChild(save);var cancel=document.createElement('button');cancel.type='button';cancel.className='secondary';cancel.textContent='입력 취소';cancel.disabled=preparationState.saving;cancel.addEventListener('click',function(){exitPrep('care');});actions.appendChild(cancel);root.appendChild(actions);
      }
      function savePreparationPlanPatch(patch,version,fromForm,options){
        var token=state.session&&state.session.token;if(!token||token!==preparationState.owner||preparationState.saving)return Promise.resolve(false);preparationState.saving=true;preparationState.lastPlanErrorCode='';
        if(fromForm){var formPatch={};['provider','preferredCarer','backupCarers','bookingStatus','subsidyStatus','careCenterChoice','serviceStart','serviceDays','excludedDates','dateCertainty','deposit','quotedTotal','extraCost','depositIncluded','budgetTarget','contractNotes','counselDate'].forEach(function(k){if(Object.prototype.hasOwnProperty.call(patch,k))formPatch[k]=patch[k];});patch=formPatch;}
        if(fromForm)renderPreparationCareForm();
        return callApi('apiSavePreparationPlanV500',[token,patch,version],20000).then(unwrap).then(function(result){
          if(!state.session||state.session.token!==token)return false;preparationState.saving=false;preparationState.plan=result.plan;
          if(fromForm){forgetPrep('care');preparationState.planDraft=null;}else if(preparationState.planDraft&&!preparationState.planDraft.dirty)preparationState.planDraft=null;
          renderPreparationPlan();renderHomeAgenda(state.home&&state.home.app&&state.home.app.pregnancy);toast(options&&options.message||'출산 준비 계획을 저장했어 🌱');return true;
        }).catch(function(error){if(state.session&&state.session.token===token){preparationState.saving=false;preparationState.lastPlanErrorCode=error&&error.code||'';preparationState.lastPlanError=errorMessage(error);text(el('prepPlanStatus'),errorMessage(error));if(fromForm&&preparationState.planDraft){preparationState.planDraft.error=errorMessage(error);preparationState.planDraft.conflict=error&&error.code==='CONFLICT';renderPreparationCareForm();}else if(error&&error.code==='CONFLICT'&&!(options&&options.reload))loadPreparationPlan();}return false;});
      }
      function preparationLink(parent,title,url){
        if(!/^https?:\/\//i.test(String(url||'')))return;var a=document.createElement('a');a.textContent=title;a.href=url;a.target='_blank';a.rel='noopener noreferrer';parent.appendChild(a);
      }
      function renderPreparationEvidence(){
        var plan=preparationState.plan;if(!plan)return;var root=el('prepEvidence');root.innerHTML='';var data=plan.data;
        var d=document.createElement('details');d.className='prep-details';var title=document.createElement('summary');title.textContent='상담 전에 확인할 질문과 문자';d.appendChild(title);
        (data.contractQuestions||[]).forEach(function(q){var p=document.createElement('p');p.textContent='□ '+q;d.appendChild(p);});
        var message=document.createElement('textarea');message.rows=8;message.readOnly=true;message.value=data.consultationText||'';message.setAttribute('aria-label','상담 문의 문자 초안');d.appendChild(message);var copy=document.createElement('button');copy.type='button';copy.className='secondary';copy.textContent='문의 문자 복사';copy.addEventListener('click',function(){if(navigator.clipboard&&navigator.clipboard.writeText)navigator.clipboard.writeText(message.value).then(function(){toast('문자를 복사했어.');}).catch(function(){message.focus();message.select();toast('문자를 선택했어. 직접 복사해 줘.');});else{message.focus();message.select();toast('문자를 선택했어. 직접 복사해 줘.');}});d.appendChild(copy);root.appendChild(d);
        var refs=document.createElement('details');refs.className='prep-details';var summary=document.createElement('summary');summary.textContent='출처·확정사항·후기 검증 상태';refs.appendChild(summary);
        (data.decisions||[]).forEach(function(t){var p=document.createElement('p');p.textContent=t;refs.appendChild(p);});
        (data.sources||[]).forEach(function(s){var p=document.createElement('p');preparationLink(p,s.label,s.url);refs.appendChild(p);});
        var note=document.createElement('p');note.textContent='후기는 계약 조건이 아니야. 제공 본문 검수 1건과 원문 독립 검증 미완료 15건을 구분해. 관리사 순위는 상담 순서이며 배정·품질 보장이 아니야.';refs.appendChild(note);
        (data.reviews||[]).forEach(function(r){var p=document.createElement('p');preparationLink(p,r.label+' · '+(r.verified?'제공 본문 검수':'원문 미검증'),r.url);refs.appendChild(p);});root.appendChild(refs);
      }

      function prepKey(tab){
        return (tab==='items'?'ilkong_item_':tab==='care'?'ilkong_consult_':'ilkong_task_')+currentUserId();
      }
      function readPrep(tab){
        try{return JSON.parse(storageGet(prepKey(tab))||'null');}catch(e){return null;}
      }
      function keepPrep(tab,d){
        var data=Object.assign({},d,{savedAt:new Date().toISOString()});
        delete data.error;delete data.conflict;
        if(tab==='care')['tasks','sources','reviews','contractQuestions','decisions'].forEach(function(k){delete data[k];});
        return storageSet(prepKey(tab),JSON.stringify(data));
      }
      function forgetPrep(tab){
        return typeof removeDeviceDraft!=='function'||removeDeviceDraft(prepKey(tab));
      }
      function exitPrep(tab,close){
        var s=preparationState,field={items:'itemDraft',tasks:'taskDraft',care:'planDraft'}[tab],d=s[field];
        if(s.saving)return;
        function finish(){
          s[field]=null;
          el({items:'prepItemEditor',tasks:'prepTaskEditor',care:'prepCareForm'}[tab]).replaceChildren();
          if(close)closeOverlaySheet('checklist');
          else if(tab==='care')renderPreparationCareForm();
        }
        if(!d||!d.dirty&&!readPrep(tab))return finish();
        askDraftExit('checklist',{items:'준비물',tasks:'할 일',care:'산후도우미 상담'}[tab],
          function(){return keepPrep(tab,d);},function(){return forgetPrep(tab);},function(){
            if(readPrep(tab)){closeOverlaySheet('checklist');toast('미저장함에서 이어 쓸 수 있어.');}
            else finish();
          });
      }
      function myTaskRole(){return currentUserId()==='HAKONG'?'엄마':'아빠';}
      function taskMatches(t,filter,hideDone){
        return !(hideDone&&t.done)&&(filter==='mine'?t.owner===myTaskRole():filter==='shared'?t.owner==='함께':filter==='undated'?!t.dueDate:true);
      }
      function filterTasks(value,hideDone){
        el('taskScope').value=value;el('hideDone').checked=!!hideDone;
        if(preparationState.plan)renderPreparationTasks();
      }
