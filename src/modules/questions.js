      function questionKey(question){ return String(question||'').trim().replace(/\s+/g,' ').toLowerCase(); }
      // 첫 월요일을 기준으로 순서대로 표시한다. 공개한 질문은 이동하거나 교체하지 않는다.
      var WEEKLY_QUESTIONS_START='2026-11-23';
      var WEEKLY_QUESTIONS=[
        '일콩이와 함께 만들고 싶은 우리 집만의 작은 전통은?',
        '이번 겨울, 둘이 꼭 사진으로 남기고 싶은 풍경은?',
        '우리 집에서 일콩이와 제일 많은 시간을 보낼 것 같은 자리는 어디야?',
        '일콩이가 태어나기 전에 둘이 꼭 해보고 싶은 일은?',
        '우리 둘의 어린 시절에 즐겨 했던 놀이 중 일콩이와 해보고 싶은 건?',
        '올해 우리 둘이 함께 내린 결정 중 잘했다고 느끼는 건 뭐야?',
        '새해에 우리 가족이 조금 더 자주 했으면 하는 일은?',
        '일콩이가 자라면 같이 만들어 보고 싶은 간식은?',
        '일콩이가 만나면 좋을 사람 한 명과 그 이유는?',
        '함께 살면서 서로에게 배운 생활 요령이 있다면?',
        '지금 우리 가족의 하루를 그림으로 그린다면 무엇부터 그릴까?',
        '일콩이가 처음 보는 눈이나 비를 어떻게 맞이하게 해주고 싶어?',
        '일콩이에게 언젠가 들려주고 싶은 우리 둘의 첫 만남 이야기는?',
        '일콩이를 기다리는 동안 가장 뜻밖이었던 발견은?',
        '바쁜 날에도 우리 집에서 꼭 챙기고 싶은 쉼 한 가지는?',
        '요즘 우리 가족을 챙겨 준 사람에게 어떤 말을 전하고 싶어?',
        '일콩이와 맞이할 첫 봄에 같이 보고 싶은 것은?',
        '요즘 우리 집에 생긴 가장 작은 변화는?',
        '두 사람이 번갈아 쉬려면 어떤 약속이 우리에게 잘 맞을까?',
        '지금 우리 집에서 제일 자주 들리는 소리는 뭐야?',
        '일콩이에게 처음 읽어주고 싶은 그림책은 어떤 이야기야?',
        '처음 부모가 될 때 누군가 알려줬으면 하는 한 가지는?',
        '오늘의 우리 집을 냄새 하나로 기억한다면 어떤 냄새야?',
        '우리 가족만 알아듣는 말이나 몸짓에는 뭐가 있어?',
        '우리 가족의 평범한 저녁을 영상으로 남긴다면 어느 순간을 찍을까?',
        '요즘 의견이 다를 때 서로를 이해하는 데 도움이 되는 말은?',
        '각자의 어린 시절 집에서 자주 먹었고 함께 나누고 싶은 메뉴는?',
        '일콩이와 산책할 때 꼭 보여주고 싶은 동네의 한 곳은?',
        '부모가 되어도 각자 계속 즐기고 싶은 취미는?',
        '일콩이가 우리 집에서 실수했을 때 어떤 말을 먼저 들었으면 해?',
        '우리 가족에게 하루가 통째로 비어 있다면 어떻게 보내고 싶어?',
        '미래의 우리에게 지금 가장 궁금한 것을 물어본다면?',
        '요즘 일콩이에게서 새롭게 알아챈 모습은?',
        '우리 집을 편하게 만들어 주는 물건 하나를 꼽는다면?',
        '힘든 날, 서로에게 손쉽게 부탁할 수 있는 일은 뭐야?',
        '일콩이가 커서 친구를 집에 데려오면 어떤 분위기였으면 해?',
        '우리 가족이 함께 처음 배워 보고 싶은 것은?',
        '요즘 잘 해내고 있어서 스스로에게 칭찬해 주고 싶은 일은?',
        '우리 집에 있으면 좋을 가족만의 인사법은 뭐야?',
        '일콩이 앞에서 우리 둘이 어떤 어른으로 서로를 대하고 싶어?',
        '집에 돌아오는 길에 가족을 떠올리게 하는 동네 풍경은?',
        '오늘을 오래 기억하려고 작은 물건 하나를 간직한다면 뭘 고를까?',
        '우리 가족이 기념일이 아닌 날에도 함께 축하하고 싶은 일은?',
        '일콩이에게 물려주고 싶은 물건이 있다면 그 물건에는 어떤 사연이 있어?',
        '우리 가족이 계절이 바뀔 때마다 함께 하고 싶은 일은?',
        '요즘 서로가 한 말 중 다시 떠올려도 웃기는 말은?',
        '일콩이가 자기만의 관심사를 찾을 때 우리는 어떤 도움을 주고 싶어?',
        '가족 사진에 자주 빠지는 사람까지 함께 나오려면 어떻게 찍어볼까?',
        '우리 가족에게 지금 딱 맞는 휴일 아침은 어떤 모습일까?',
        '우리 가족이 함께 맞은 계절 중 가장 또렷하게 기억나는 풍경은?',
        '둘이 이제는 제법 손발이 맞는다고 느끼는 일은 뭐야?',
        '일콩이에게 올해의 가족 이야기를 들려준다면 어떤 문장으로 끝맺고 싶어?'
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
          pagedRequest('question_groups',{questionKey:questionKey(question),offset:0,limit:1}).then(function(page){
            if(!state.session||state.session.token!==token) return;
            var mine=answerFor((page.groups||[])[0],currentUserId());
            openWeeklyAnswer(question,mine&&mine.post,true);
          }).catch(function(error){if(state.session&&state.session.token===token) toast(errorMessage(error));}).then(function(){if(state.session&&state.session.token===token) state.questionAnswerBusy=false;});
          return;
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
        box.innerHTML=q?'<div class="question-eyebrow">💬 이번 주 질문</div><h2>'+escapeHtml(q)+'</h2>'
          +'<p class="upload-note">질문별로 두 사람의 답변을 함께 볼 수 있어. 지난 답변도 모두 남아 있어.</p>'
          +'<button id="answerQuestionBtn" class="save" type="button">'+(mine?'내 답변 수정하기':'이 질문에 답하기 ✍️')+'</button>'
          :'<h2>지난 질문과 답변</h2><p class="upload-note">이번 주에 준비된 새 질문은 없어.</p>';
        box.insertAdjacentHTML('beforeend','<button id="refreshQuestions" class="secondary" type="button" style="width:100%;margin-top:10px">질문 새로고침</button>');
        if(q){
          var button=box.querySelector('#answerQuestionBtn');
          button.disabled=!ready;
          button.addEventListener('click',function(){
            if(q!==weeklyQuestion()){ refreshDateContext(); return; }
            openWeeklyAnswer(q,mine&&mine.post,true);
          });
        }
        box.querySelector('#refreshQuestions').addEventListener('click',refreshPagedFeed);
      }
      function questionGroupCard(group,cache){
        var card=document.createElement('section');card.className='question-group';
        var title=document.createElement('h2');title.textContent=group.questionText;card.appendChild(title);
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
          }else{
            var empty=document.createElement('p');empty.className='answer-empty';empty.textContent=partner.id===currentUserId()?'지금 떠오르는 마음을 남겨봐.':'답변을 남기면 여기에 함께 보여.';panel.appendChild(empty);
          }
          if(partner.id===currentUserId()){
            var action=document.createElement('button');action.className='secondary answer-action';action.type='button';action.textContent=answer?'내 답변 수정':'답변 남기기';
            action.addEventListener('click',function(){openWeeklyAnswer(group.questionText,answer&&answer.post,true);});panel.appendChild(action);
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
