      function questionKey(question){ return String(question||'').trim().replace(/\s+/g,' ').toLowerCase(); }
      // 첫 월요일을 기준으로 순서대로 표시한다. 공개한 질문은 이동하거나 교체하지 않는다.
      var WEEKLY_QUESTIONS_START='2026-11-23';
      var WEEKLY_QUESTIONS=[
        '일콩이와 함께 만들고 싶은 우리 집만의 작은 전통은?',
        '이번 주말에 잠깐 바람 쐬러 간다면 어디가 좋을까?',
        '추워지니까 집에 오자마자 뭐부터 하게 돼?',
        '올해 찍은 사진 중에 같이 다시 보고 싶은 거 있어?',
        '연말에 둘이 저녁 한 끼 느긋하게 먹는다면 뭐 먹을까?',
        '올해 초엔 서툴렀는데 이제 좀 익숙해진 일이 있어?',
        '새해에도 지금처럼 계속하고 싶은 게 있어?',
        '요즘 써 보고 진작 살 걸 싶었던 물건 있어?',
        '어릴 때 눈 오면 밖에 나가서 뭐 하고 놀았어?',
        '우리 집에서 이번 달에 손보고 싶은 곳 있어?',
        '잠 안 오는 밤엔 뭐 하면 좀 편해져?',
        '명절에 집에서 늘 먹던 음식 중 지금도 생각나는 게 있어?',
        '요즘 잠깐 시간 나면 뭘 하면서 쉬고 싶어?',
        '일콩이 물건을 준비하면서 둘이 의견이 달랐던 게 있었어?',
        '며칠 치 반찬을 한 번에 만든다면 뭐부터 해둘까?',
        '장 볼 때 우리 둘 중 한 명만 꼭 집어 오는 게 뭐였지?',
        '요즘 누가 도와준다고 하면 어떤 일을 부탁하고 싶어?',
        '날 좀 풀리면 어느 길로 산책 가고 싶어?',
        '피곤한 날 집안일 하나를 미뤄도 된다면 뭘 미룰래?',
        '어릴 때 집에서 불리던 별명 기억나?',
        '최근에 들어 보고 다시 찾아 들은 노래 있어?',
        '일콩이랑 집에서 느긋하게 보낼 때 뭐 하고 싶어?',
        '요즘 기분 풀리는 데 생각보다 도움이 된 게 있어?',
        '요즘 집에서 하루 중 유독 조용해지는 때가 있어?',
        '집에서 자주 찾는데 매번 어디 뒀는지 헷갈리는 게 뭐야?',
        '지금 일콩이 사진첩에 한 장만 더 넣는다면 어떤 사진을 골라?',
        // 2027-05-24
        '어릴 때 여름 저녁엔 보통 어디서 뭐 했어?',
        '요즘 해가 길어졌는데 저녁 먹고 어디까지 걸어볼까?',
        '우리 둘이 같이 보다가 중간에 끈 영화나 드라마 기억나?',
        '일콩이랑 놀다 보니 어릴 때 하던 놀이가 생각난 적 있어?',
        '요즘 일콩이한테 자꾸 하게 되는 말이 있어?',
        '비 오는 날 밖에 나갈 때 꼭 챙기는 게 있어?',
        '예전엔 안 먹었는데 요즘은 잘 먹는 음식이 뭐야?',
        '더운 날 기운 없을 때 먹으면 좀 나아지는 게 있어?',
        '이번 주에 폰을 내려놓고 둘이 하고 싶은 게 있어?',
        '우리 집에서 여름에 제일 시원한 자리는 어디 같아?',
        '다시 한 번 똑같이 보내도 좋을 하루가 있다면 언제야?',
        '일콩이한테 책을 읽어준다면 어떤 책부터 골라볼까?',
        '요즘 우리 둘 말이 잘 통한다고 느낀 일 있어?',
        '최근에 웃긴 게 있었는데 나한테 말하는 걸 깜빡한 적 있어?',
        '둘 중 먼저 잠들면 남은 한 사람은 주로 뭐 해?',
        '가까운 데서 포장해서 밖에서 먹는다면 뭘 사 갈까?',
        '요즘 동네에서 새로 눈에 들어온 가게나 길 있어?',
        '이번 가을에 일콩이랑 집 밖에서 한 번 해보고 싶은 게 있어?',
        '적게 사려고 갔는데 항상 많이 사 오게 되는 게 뭐야?',
        '꼭 명절이 아니어도 한번 만나서 밥 먹고 싶은 사람 있어?',
        '요즘 일콩이한테 보여주면 반응이 좋은 게 있어?',
        '내가 힘들어 보일 때 먼저 물어봐 주면 좋은 말이 있어?',
        '이번 주에 기대했던 것보다 괜찮았던 일이 뭐야?',
        '작년 이맘때 우리한테 지금 무슨 얘기를 해주고 싶어?',
        '최근에 같이 처음 먹어 본 것 중 또 먹고 싶은 게 있어?',
        '올겨울 오기 전에 집에서 꺼내 둘 물건이 뭐가 있지?',
        // 2027-11-22
        '요즘 밖에서 사 마시는 것 중 집에서도 만들어 보고 싶은 게 있어?',
        '지난주에 집안일 중 생각보다 쉽게 끝난 건 뭐였어?',
        '예전에는 자주 연락했는데 요즘 소식이 궁금한 사람 있어?',
        '요즘 일콩이가 유난히 오래 쳐다보는 게 있어?',
        '이번 겨울에 집에 손님 오면 뭘 내놓고 싶어?',
        '한동안 안 하다가 다시 해보니 좋았던 게 있어?',
        '올해 같이 갔던 곳 중에 계절이 바뀌면 다시 가보고 싶은 곳은?',
        '요즘 집에서 나도 모르게 흥얼거리는 노래가 뭐야?',
        '새해부터 일주일에 한 번만이라도 시간을 내고 싶은 게 있어?',
        '밤에 누워서 그날 있었던 일을 누구한테 제일 먼저 말하고 싶어?',
        '겨울 외투 주머니에서 뭔가 뜻밖의 걸 꺼내 본 적 있어?',
        '어릴 때 어른들이 해 줬던 것 중 이제야 고마운 게 뭐야?',
        '일콩이 물건 중 쓰고 나면 누구한테 물려주고 싶은 게 있어?',
        '나 혼자 잠깐 나갔다 오라고 하면 어디 들렀다 오고 싶어?',
        '아침에 눈 뜨고 나서 10분이 비면 뭐 하면서 보낼래?',
        '남은 음식으로 다음 끼니 잘 해결했던 조합이 있어?',
        '일콩이랑 찍은 사진 중 뒷이야기가 있는 거 있어?',
        '날이 따뜻해지면 창문 열고 제일 먼저 뭘 하고 싶어?',
        '우리 집 초대해 보고 싶은 사람한테 뭐라고 연락할까?',
        '주말에 늦잠 말고도 하면 몸이 덜 피곤한 게 있어?',
        '요즘 하려다 자꾸 잊어버리는 일이 있어?',
        '일콩이 보여주려고 괜히 한 번 더 해 본 행동이 있어?',
        '이번 달에 돈 안 들이고도 잘 놀았던 날이 있었어?',
        '최근에 누가 해 준 말 중에 의외로 오래 남은 게 있어?',
        '작년에 입던 옷을 다시 꺼냈을 때 떠오른 일이 있어?',
        '꼭 챙겨 갔는데 한 번도 안 쓴 나들이 짐은 뭐였어?',
        // 2028-05-22
        '냉장고에 사진 한 장 붙인다면 뭐 붙여 놓을래?',
        '요즘 장보러 갈 때 저절로 손이 가는 과일이 뭐야?',
        '일콩이가 올해 처음 보거나 들어 본 것 중 기억나는 게 있어?',
        '일정 없는 주말 아침에 밖에서 먹는다면 어디로 갈까?',
        '어릴 때 집에서 자주 보던 만화가 뭐였어?',
        '더울 때 집에 들어와서 제일 먼저 하고 싶은 게 뭐야?',
        '일콩이랑 밖에 나갔다가 생각보다 잘 보낸 날이 있어?',
        '밖에서 갑자기 비가 오면 잠깐 어디 들어가고 싶어?',
        '옛날에 산 물건 중 지금도 멀쩡하게 쓰는 게 있어?',
        '요즘 저녁에 둘이 말할 시간이 생기면 어떤 얘기부터 하고 싶어?',
        '어릴 때 어른들은 왜 저런 걸 좋아하나 싶었는데 지금은 이해되는 게 있어?',
        '냉장고 한 칸에 간식을 채워 준다면 뭐 넣어 줄까?',
        '요즘 우리 집에서 제일 많이 세탁하는 게 뭐야?',
        '나들이 갈 때 번갈아 준비하면 편하겠다 싶은 게 있어?',
        '예전 사진에서 생각보다 자주 보이는 옷이나 물건이 있어?',
        '집 근처에 다른 사람한테도 알려 주고 싶은 단골집 있어?',
        '요즘 일콩이 때문에 우리 둘이 같이 웃었던 일은 뭐야?',
        '둘 다 바쁜 날에도 같이 챙겨 먹기 쉬운 아침 메뉴는 뭐야?',
        '지금 쓰는 물건 중 고장 나면 고쳐서라도 다시 쓰고 싶은 게 있어?',
        '주말에 해보자고 말해 놓고 둘 다 까먹은 일이 뭐였지?',
        '일콩이 어릴 때 얘기 중 나중에 커서 꼭 한 번 해주고 싶은 얘기는?',
        '이번 달에 혼자서도 잘 보냈다고 느낀 시간이 있었어?',
        '뭐 사지 말고 집에 있는 걸로 저녁 차리면 무슨 메뉴가 나와?',
        '둘이 바쁠 때 서로 말 걸기 좋은 때는 언제 같아?',
        '다음에 가족 사진을 찍으면 평소엔 잘 안 찍던 어디서 찍어볼까?',
        '요즘 우리 셋이 별일 없이 보내는 시간 중 뭐가 좋아?'
      ];
      function weeklyQuestion(){
        var week=Math.floor((calendarDay(today())-calendarDay(WEEKLY_QUESTIONS_START))/7);
        return WEEKLY_QUESTIONS[week]||'';
      }
      function renderWeeklyPrompt(){
        var box=el('weeklyPrompt'); if(!box) return;
        var question=weeklyQuestion();
        box.__ilkongQuestion=question;
        if(!question){ hide(box); return; }
        box.textContent='💬 이번 주 질문 · '+question;
        show(box);
      }
      function questionPartners(cache){
        var partners=cache.partners||[];
        return ['JISU','HAKONG'].map(function(id){ return partners.filter(function(partner){return partner.id===id;})[0]||{id:id,name:id==='JISU'?'지수':'하콩',emoji:id==='JISU'?'🌿':'🌼'}; });
      }
      function answerFor(group,userId){
        return group&&(group.authors||[]).filter(function(author){ return author.authorId===userId; })[0]||null;
      }
      function openWeeklyAnswer(question,existingPost,checked){
        if(existingPost){ openEditComposer(findPost(existingPost.id)||existingPost); return; }
        if(!checked){
          if(!state.session||state.questionAnswerBusy) return;
          var token=state.session.token;state.questionAnswerBusy=true;
          return pagedRequest('question_groups',{questionKey:questionKey(question),offset:0,limit:1}).then(function(page){
            if(!state.session||state.session.token!==token) return;
            var mine=answerFor((page.groups||[])[0],currentUserId());
            openWeeklyAnswer(question,mine&&mine.post,true);
          }).catch(function(error){if(state.session&&state.session.token===token) toast(errorMessage(error));}).then(function(){if(state.session&&state.session.token===token) state.questionAnswerBusy=false;});
        }
        if(state.saving) return;
        var body=el('postBody');
        if(state.composerMode==='edit'||String(body.value||'').trim()||String(el('postTitle').value||'').trim()||(state.images||[]).length||composerDraftLocked()){
          openComposer(); toast('작성 중인 기록을 먼저 마무리해 줘. 질문 답변은 그다음에 남길 수 있어.'); return;
        }
        openComposer();
        if(question){ body.value='Q. '+question+'\nA. '; scheduleDraftSave(); }
      }
      function renderQuestionHead(){
        var box=el('questionHead'); if(!box) return;
        var cache=pagedCache('question'), q=weeklyQuestion();
        var ready=cache&&cache.signature===pagedSignature('question')&&!cache.loading&&!cache.error;
        var mine=ready&&answerFor(cache.weekly,currentUserId());
        box.innerHTML=q?'<div class="question-eyebrow">💬 이번 주 질문</div><h2 id="weeklyQuestionTitle">'+escapeHtml(q)+'</h2>'
          +'<button id="answerQuestionBtn" class="save" type="button">'+(mine?'내 답변 수정하기':'이 질문에 답하기 ✍️')+'</button>'
          :'<h2>지난 질문과 답변</h2><p class="upload-note">이번 주에 준비된 새 질문은 없어.</p>';
        box.insertAdjacentHTML('beforeend','<button id="refreshQuestions" class="secondary" type="button" style="width:100%;margin-top:10px">질문 새로고침</button>');
        if(q){
          var button=box.querySelector('#answerQuestionBtn');
          button.disabled=!ready;
          button.addEventListener('click',function(){
            if(q!==weeklyQuestion()){ refreshDateContext(); return; }
            openWeeklyAnswer(q,mine&&mine.post);
          });
        }
        box.querySelector('#refreshQuestions').addEventListener('click',refreshPagedFeed);
      }
      function questionGroupCard(group,cache,isWeekly){
        var card=document.createElement('section');card.className='question-group';
        if(isWeekly) card.setAttribute('aria-labelledby','weeklyQuestionTitle');
        else {
          var title=document.createElement('h2');title.textContent=group.questionText;card.appendChild(title);
        }
        var total=document.createElement('p');total.className='question-progress';
        var partners=questionPartners(cache), answered=partners.filter(function(partner){return !!answerFor(group,partner.id);}).length;
        total.textContent=answered+' / '+partners.length+'명 답변';card.appendChild(total);
        var pair=document.createElement('div');pair.className='question-pair';card.appendChild(pair);
        partners.forEach(function(partner){
          var answer=answerFor(group,partner.id), panel=document.createElement('div');panel.className='question-answer';
          var status=document.createElement('p');status.className='answer-status'+(answer?' answered':'');status.textContent=partner.emoji+' '+partner.name+' · '+(answer?'답변 완료':'아직 답변 없음');panel.appendChild(status);
          if(answer&&answer.post){
            var post=postCard(answer.post), body=post.querySelector('.post-text');
            if(body) body.textContent=String(answer.post.body||'').replace(/^Q\.[ \t]+[^\r\n]+\r?\n?/,'').replace(/^A\.[ \t]*/,'');
            panel.appendChild(post);
          }else if(partner.id===currentUserId()){
            var empty=document.createElement('p');empty.className='answer-empty';empty.textContent='편하게 한 줄만 적어도 돼.';panel.appendChild(empty);
          }
          if(!isWeekly&&partner.id===currentUserId()){
            var action=document.createElement('button');action.className='secondary answer-action';action.type='button';action.textContent=answer?'내 답변 수정':'답변 남기기';
            action.addEventListener('click',function(){openWeeklyAnswer(group.questionText,answer&&answer.post);});panel.appendChild(action);
          }
          pair.appendChild(panel);
        });
        if(group.totalAnswers>(group.authors||[]).length){
          var details=document.createElement('details');details.className='question-history';
          var summary=document.createElement('summary');summary.textContent='이전 답변 '+(group.totalAnswers-(group.authors||[]).length)+'개 보기';details.appendChild(summary);
          var history=document.createElement('div');details.appendChild(history);
          var saved=cache.histories[group.questionKey]; if(saved&&saved.open) details.open=true;
          details.addEventListener('toggle',function(){
            var current=cache.histories[group.questionKey];if(current) current.open=details.open;
            if(details.open&&!current) loadQuestionHistory(group,cache,false,history); else if(details.open) renderQuestionHistory(group,cache,history);
          });
          if(details.open) renderQuestionHistory(group,cache,history);
          card.appendChild(details);
        }
        return card;
      }
      function loadQuestionHistory(group,cache,append,container){
        var history=cache.histories[group.questionKey];
        if(!history) history=cache.histories[group.questionKey]={posts:[],offset:0,hasMore:true,loading:false,error:'',open:true};
        if(history.loading) return;
        var token=state.session&&state.session.token;history.loading=true;history.error='';renderQuestionHistory(group,cache,container);
        pagedRequest('search_posts',{filters:{questionKey:group.questionKey},offset:append?history.offset:0,limit:20}).then(function(page){
          if(!pagedResponseIsCurrent('question',cache,token)) return;
          if(page.revision!==cache.revision){ history.error='답변이 바뀌었어. 질문 탭을 새로 불러와 줘.';return; }
          history.posts=(append?history.posts:[]).concat(page.posts||[]);history.offset=page.nextOffset;history.hasMore=!!page.hasMore;
        }).catch(function(error){if(pagedResponseIsCurrent('question',cache,token)) history.error=errorMessage(error);}).then(function(){
          history.loading=false;
          if(pagedResponseIsCurrent('question',cache,token)&&container.isConnected) renderQuestionHistory(group,cache,container);
        });
      }
      function renderQuestionHistory(group,cache,container){
        var history=cache.histories[group.questionKey];if(!history) return;
        var latest=(group.authors||[]).map(function(author){return author.post&&author.post.id;});
        container.innerHTML='';history.posts.forEach(function(post){if(latest.indexOf(post.id)<0) container.appendChild(postCard(post));});
        if(history.error){var error=document.createElement('p');error.setAttribute('role','status');error.textContent=history.error;container.appendChild(error);}
        if(history.hasMore||history.error){
          var more=document.createElement('button');more.className='secondary';more.type='button';more.disabled=history.loading;more.textContent=history.loading?'답변 불러오는 중…':(history.error?'다시 불러오기':'답변 더 보기');
          more.addEventListener('click',function(){loadQuestionHistory(group,cache,true,container);});container.appendChild(more);
        }
      }
