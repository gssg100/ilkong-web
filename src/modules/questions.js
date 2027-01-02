      function questionKey(question){ return String(question||'').trim().replace(/\s+/g,' ').toLowerCase(); }
      // 공개했던 문구는 저장된 답변을 찾는 데 쓰이므로 그대로 둔다.
      var PUBLISHED_QUESTIONS_START='2026-11-23';
      var PUBLISHED_QUESTIONS=[
        '일콩이와 함께 만들고 싶은 우리 집만의 작은 전통은?',
        '이번 주말에 잠깐 바람 쐬러 간다면 어디가 좋을까?',
        '추워지니까 집에 오자마자 뭐부터 하게 돼?'
      ];
      var NEW_QUESTIONS_START='2026-12-14';
      // 출생일 입력 전까지 예정일이 지난 주에는 아래 가족 질문이 이어진다.
      var WAITING_QUESTIONS=[
        '오늘 일콩이에게 잠들기 전에 한마디 들려준다면, 뭐라고 하고 싶어?',
        '올해 일콩이를 기다리면서 찍은 사진 중 한 장을 골라, 어떤 날이었는지 들려줄래?',
        '일콩이가 올 자리를 떠올리면 우리 둘이 이번 주에 같이 해두고 싶은 일 하나는 뭐야?',
        '새해 첫 편지에 ‘일콩아, 올해 너랑 꼭…’을 이어 쓴다면 어떻게 끝낼래?',
        '일콩이랑 처음 집에 들어오는 날, 제일 먼저 보여주고 싶은 곳은 어디야?',
        '작은 옷이나 물건을 보다가 ‘진짜 일콩이가 오는구나’ 싶었던 순간이 있어?',
        '일콩이와 보낼 첫날이 조금 더 편안하도록, 지금 우리 둘이 나눠 맡고 싶은 일은 뭐야?',
        '어릴 때 익숙했던 노래 중에 일콩이에게도 들려주고 싶은 한 소절이 있어?',
        '일콩이가 기다려진다는 걸 요즘 어떤 순간에 가장 많이 느껴?',
        '일콩이를 만나러 가는 날, 가방에 꼭 넣고 싶은 물건 하나에 어떤 사연이 있어?',
        '일콩이가 오면 집에서 보내고 싶은 첫 평범한 아침은 어떤 모습이야?',
        '일콩이를 처음 안으면 어떤 말을 가장 먼저 해주고 싶어?',
      ];
      var FIRST_MEETING_QUESTION='일콩이를 처음 본 순간, 나중에 일콩이에게 꼭 들려주고 싶은 장면은 뭐야?';
      // 출생 후 처음 맞는 월요일에는 첫 만남을 묻고, 이후에는 생후 1주부터 돌까지 이어진다.
      var BABY_QUESTIONS=[
        // 생후 첫 한 달
        '이번 주 일콩이의 표정이나 손짓 중 하나만 오래 기억한다면 어떤 모습이야?',
        '일콩이 옆에서 우리 둘 중 한 사람이 무심코 해준 일 중 마음이 놓였던 건 뭐야?',
        '일콩이랑 보낸 첫 한 달에 제목을 붙인다면 뭐라고 붙일래?',
        // 생후 1~3개월
        '일콩이한테 자주 들려주는 말이나 노래가 있어? 어떻게 시작됐어?',
        '요즘 일콩이 옆에서 새롭게 귀에 들어오는 소리 하나를 기록해볼래?',
        '일콩이를 안고 있던 순간에 본 풍경 중 유난히 기억나는 게 있어?',
        '일콩이와 함께한 날 중, 별일 없었는데 이상하게 오래 남는 장면이 있어?',
        '사진 속 일콩이 옆에 오늘의 날짜와 한 문장만 적는다면 뭐라고 쓸래?',
        '요즘 일콩이와 보내는 하루에서 도와준 사람에게 어떤 말을 전하고 싶어?',
        '일콩이 손이나 발을 가만히 바라보다가 어떤 생각이 들었어?',
        '이번 주 일콩이 눈길이 머문 곳을 따라가 봤어? 거기 뭐가 있었어?',
        '‘일콩아, 오늘 너랑 있어서 좋았던 건…’ 뒤에 어떤 말을 이어 쓸래?',
        // 생후 3~6개월
        '일콩이한테 어릴 때 좋아했던 그림책을 한 권 골라준다면 어떤 책이야?',
        '일콩이와 보낸 하루를 소리 세 개로 담는다면 어떤 소리를 고를래?',
        '일콩이랑 함께 동네에서 계절이 바뀌는 걸 알아챈 순간이 있었어?',
        '이번 주 일콩이를 돌보며 둘이 마주 보고 웃었던 일이 있다면 뭐였어?',
        '일콩이와 함께한 시간에 의외로 마음이 편안해졌던 순간은 언제야?',
        '일콩이에게 보여주고 싶어서 한 번 더 해본 행동이나 지어본 표정이 있어?',
        '요즘 일콩이가 나중에 봐도 재밌을 것 같은 사진을 한 장 남긴다면 어디서 찍고 싶어?',
        '일콩이와 보내는 하루의 모습 중 나중에 그리워질 것 같은 건 뭐야?',
        '일콩이를 돌봐준 사람이 있다면, 일콩이에게 그 사람을 어떻게 소개하고 싶어?',
        '일콩이에게 어렸을 때의 너를 보여줄 수 있다면 어떤 사진을 골라줄래?',
        '일콩이랑 시간을 보내며 예전의 너도 어른에게 받고 싶었던 게 떠올랐어?',
        '일콩이의 하루를 새로 온 사람에게 소개한다면 어떤 이야기부터 해줄래?',
        '일콩이와 처음 몇 달을 지낸 우리 둘에게 수고했다는 말을 한 줄씩 쓴다면?',
        // 생후 6~9개월
        '일콩이와 같이 구경하고 싶은 동네 풍경이 있어? 어떤 점을 보여주고 싶어?',
        '일콩이가 이번 주에 궁금해한 게 있었다면 뭐였어? 함께 더 보고 싶은 게 생겼어?',
        '일콩이에게 집에 있는 물건 하나를 소품 삼아 이야기를 지어준다면 어떤 이야기가 될까?',
        '일콩이와 지낸 이번 주를 짧은 영상으로 남긴다면 어떤 장면부터 넣고 싶어?',
        '일콩이와 보내는 시간 중 우리 셋의 새로운 습관이 된 게 있어?',
        '일콩이랑 보낸 하루에 배경음악 한 곡을 붙인다면 어떤 노래야?',
        '우리 둘이 일콩이의 같은 표정을 보고 서로 다른 뜻으로 읽은 적이 있었어?',
        '다음에 일콩이와 사진을 찍을 때 이번엔 사진 밖에 있던 누구를 함께 담고 싶어?',
        '일콩이와 바람 쐬러 잠깐 나간다면 어디에서 멈춰서 뭘 보고 싶어?',
        '일콩이에게서 이번 주에 새로 눈에 들어온 모습이 하나 있었어?',
        '일콩이가 나중에 볼 수 있게 지금 쓰는 물건 하나를 남긴다면, 어떤 이야기도 같이 붙여둘래?',
        '일콩이의 작은 소리에 너도 답해줬던 장면이 있다면 어떻게 기억하고 싶어?',
        '오늘 하루가 길었다면, 일콩이랑 다음에 조금 더 천천히 보내보고 싶은 시간은 언제야?',
        // 생후 9개월~돌 무렵
        '일콩이에게 동네를 보여주는 사진첩을 만든다면 첫 장에 어떤 곳을 넣을래?',
        '일콩이 덕분에 우리 둘이 새로 배운 일이나 예전보다 익숙해진 일이 있어?',
        '일콩이한테 요즘 자꾸 짓게 되는 표정이 있어? 언제 그렇게 돼?',
        '일콩이와 집에서 아무 약속 없이 하루를 보낸다면 어떤 놀이부터 해보고 싶어?',
        '나중에 일콩이랑 오늘 사진을 같이 보면서 무슨 얘기를 해주고 싶어?',
        '일콩이에게 들려줄 동요의 가사를 딱 한 줄 바꿀 수 있다면 어떻게 바꾸고 싶어?',
        '일콩이랑 보낸 날 중 두 번째로도 똑같이 보내보고 싶은 하루가 있어?',
        '일콩이는 너를 어떤 얼굴로 바라볼 때가 많아? 떠오르는 장면이 있으면 남겨볼래?',
        '일콩이에게 보여준 것 중 네가 먼저 신나서 계속 바라본 풍경이 있었어?',
        '일콩이에게 해준 일 중, 네 어린 시절과 닮아 있다고 느낀 게 있었어?',
        '일콩이랑 함께한 하루에서 이번 달 가족 달력에 표시하고 싶은 순간은 뭐야?',
        '일콩이가 지금의 너를 기억할 수 있게 물건이나 목소리 하나를 남긴다면 뭘 고를래?',
        '일콩이의 첫해를 떠올리며 어떤 다정함을 둘째 해에도 가져가고 싶어?',
        '첫돌을 맞은 일콩이 앞에 편지 한 장을 펼쳤어. 첫 문장을 어떻게 시작할래?',
      ];
      // 2027-03-08부터 2028-11-13까지. 출생 시기에 상관없이 답할 수 있게 쓴다.
      var FAMILY_QUESTIONS=[
        // 편지, 집, 사진과 소리
        '일콩이에게 우리 집을 처음 소개하는 엽서를 쓴다면 어떤 풍경을 그릴래?',
        '일콩이와 같이 하고 싶은 편한 주말의 아침은 어떤 모습이야?',
        '나중에 일콩이에게 건넬 편지 봉투에는 어떤 날짜나 장소를 적고 싶어?',
        '일콩이와 나누고 싶은 너만의 소소한 취미가 있다면 뭐야?',
        '현관문을 열었을 때 무슨 냄새나 소리가 나면 일콩이가 ‘우리 집이다’ 하고 느꼈으면 좋겠어?',
        '일콩이에게 네가 자란 동네를 보여준다면 어디에서 구경을 시작할까?',
        '휴대폰 사진 한 장 뒤에 일콩이만 읽을 설명을 적는다면 뭐라고 쓸래?',
        '일콩이와 보내고 싶은 조용한 비 오는 날을 상상하면, 창밖에 뭐가 보였으면 좋겠어?',
        '일콩이에게 ‘네가 어떤 마음이어도 여기 있어도 돼’라는 말을 어떤 장면에서 해주고 싶어?',
        '일콩이에게 물려주고 싶은 우리 집 말버릇이나 장난이 하나 있어?',
        '일콩이에게 들려줄 자장가를 지어본다면 첫 줄을 뭐라고 부를래?',
        '일콩이랑 함께 만들어보고 싶은 냉장고 자석이나 작은 기념품이 있어?',
        '일콩이랑 밖에 나갈 때 들르면 좋을 곳에 너만의 이름을 붙여본다면?',
        '일콩이에게 어릴 때 네가 즐겨 찾던 물건을 보여줄 수 있다면 뭘 꺼낼래?',
        '일콩이와 서툴러도 같이 처음 시작해보고 싶은 일이 뭐야?',
        '일콩이의 하루 끝에 어울리는 짧은 인사를 새로 만들어준다면 뭐라고 할래?',
        '일콩이가 나중에 이름의 이야기를 물으면 어떤 기억부터 말해주고 싶어?',
        '우리 둘이 일콩이에게 각자 한 가지씩 보여주고 싶은 계절 풍경을 고른다면?',
        // 함께 할 일과 가족 이야기
        '일콩이에게 둘이 처음 친해진 이야기를 들려준다면 어떤 장면을 빼놓을 수 없어?',
        '일콩이랑 함께 보고 싶은 기차역, 시장, 숲길 중 어디를 고르고 싶어?',
        '너를 편안하게 만들어준 어린 시절 습관 중 일콩이에게도 알려주고 싶은 게 있어?',
        '일콩이랑 처음 만들어보고 싶은 우리 집만의 메뉴는 뭐야?',
        '일콩이가 실수한 날 떠올렸으면 하는 다정한 한마디가 있어?',
        '일콩이에게 들려주고 싶은 집안 어른의 이야기를 한 가지 골라볼래?',
        '일콩이와 만난 하루를 기념하는 도장을 만든다면 어떤 그림을 새길래?',
        '일콩이와 나란히 앉아 같은 방향을 볼 수 있다면 어디에 앉고 싶어?',
        '일콩이에게 건넬 ‘너만의 시간’ 쿠폰을 한 장 만든다면 어떤 약속을 적을래?',
        '예전에 배우다 만 것 중에 일콩이랑 같이 다시 시작하고 싶은 게 있어?',
        '일콩이와 오래 즐길 가족 놀이를 하나 만들면 어떤 규칙을 넣고 싶어?',
        '일콩이에게 말 대신 몸짓으로 좋아한다는 마음을 전한다면 어떻게 해보고 싶어?',
        '일콩이가 꿈 이야기를 하러 오면 어떤 말부터 건네고 싶어?',
        '일콩이에게 선물할 세 곡을 골라 재생목록을 만든다면 어떤 제목을 붙일래?',
        '일콩이와 같이 볼 하늘을 한 장 찍는다면 어느 시간의 하늘을 고를래?',
        '일콩이와 나눠 먹고 싶은 간식에는 어떤 기억이 붙어 있어?',
        '일콩이에게 우리 둘이 서로를 챙기는 장면 하나를 보여준다면 뭘 보여줄래?',
        '일콩이와 아무것도 사지 않고 신나게 놀 하루를 만든다면 뭘 하고 싶어?',
        // 감각, 이야기, 바라는 마음
        '일콩이가 커서 자기 기록을 처음 펼치면 어떤 이야기부터 발견했으면 좋겠어?',
        '일콩이와 한곳을 해마다 같은 때에 찾아간다면 어디를 고를래?',
        '일콩이에게 네 어린 시절을 색깔 하나로 이야기한다면 무슨 색이야?',
        '일콩이 책꽂이에 그림 없는 책 한 권을 같이 만든다면 어떤 말을 첫 장에 적을래?',
        '일콩이랑 손으로 함께 만들어 누군가에게 선물하고 싶은 게 있어?',
        '일콩이에게 꼭 알려주고 싶은 너만의 쉬는 방법이 있어?',
        '일콩이와 걷다가 얼마든지 오래 멈춰 봐도 좋을 건 뭐야?',
        '일콩이한테 ‘이건 모르는 채로 같이 알아가도 좋아’라고 해주고 싶은 게 있어?',
        '일콩이랑 둘이서만 알아듣는 인사법을 만든다면 어떤 모양이 될까?',
        '일콩이에게 들려줄 네 작은 실패담 중 지금은 웃을 수 있는 이야기가 있어?',
        '일콩이와 떠올릴 수 있도록 오늘의 공기나 빛을 한 줄로 묘사해볼래?',
        '일콩이와 함께 쓰는 가족 달력에 쉬는 날을 만든다면 어떻게 보내고 싶어?',
        '일콩이에게 우리 집 부엌의 사연을 들려준다면 어떤 이야기부터 꺼낼래?',
        '일콩이에게 천천히 잘해도 된다는 걸 어떻게 보여주고 싶어?',
        '일콩이가 언젠가 너를 초대해주는 하루가 있다면, 어디든 같이 가서 해보고 싶은 건 뭐야?',
        '일콩이에게 작은 비밀 장소를 하나 만들어준다면 어떤 걸 꼭 놓아주고 싶어?',
        '일콩이한테서 먼 훗날 편지가 한 통 왔어. 봉투를 열면 어떤 얘기가 궁금할까?',
        '일콩이에게 네가 오래 좋아해온 단어를 선물한다면 어떤 단어야?',
        // 나들이, 만들기, 마음 전하기
        '일콩이와 하고 싶은 산책에 제목을 붙인다면 뭐라고 부를래?',
        '일콩이에게 초대장을 쓰고 같이 갈 작은 소풍을 계획한다면 뭘 챙길래?',
        '일콩이와 해마다 손을 한 번씩 그려 남긴다면 그 옆에 무슨 이야기도 같이 적고 싶어?',
        '일콩이가 커서 우리 둘의 이야기를 하나만 물어본다면 어떤 질문을 받고 싶어?',
        '일콩이랑 하루 중 제일 마음에 든 소리를 서로 골라주는 놀이를 해본다면 너는 뭘 고를래?',
        '바다에 갈까, 강가에 갈까? 일콩이랑 물가에서 보내고 싶은 하루는 어떤 날이야?',
        '일콩이에게 고마운 마음을 한 줄 적는다면 오늘 어떤 일부터 떠올릴래?',
        '일콩이와 창가에서 하루를 시작한다면, 창밖에서 같이 보고 싶은 건 뭐야?',
        '집 안에서 일콩이 눈높이로 보면 전혀 달라 보이는 물건이 있어?',
        '일콩이에게 ‘오늘 못해도 내일 또 해봐도 돼’라고 말해주고 싶은 건 뭐야?',
        '일콩이와 함께 새 계절이 왔다는 걸 알아차리는 우리만의 방법을 정한다면?',
        '일콩이한테 오랫동안 보관해주고 싶은 작은 물건에는 어떤 메모를 달아줄래?',
        '일콩이와 같이 남기고 싶은 요리법이 있다면, 첫 페이지에 어떤 사연을 적고 싶어?',
        '일콩이와 보낸 날을 그릴 때 너 자신도 그림에 넣는다면 어디에 있고 싶어?',
        '일콩이에게 시 하나를 옮겨 적어주고 싶다면 어떤 기분이 드는 시를 고를래?',
        '일콩이에게 사람마다 좋아하는 게 다르다는 걸 어떤 경험으로 함께 나눠보고 싶어?',
        '오늘 누가 일콩이 안부를 물었어? 그 사람한테 자랑하고 싶었던 게 있었어?',
        '일콩이랑 아침 일찍 나선다면 어디에서 하루가 시작되는 모습을 보여주고 싶어?',
        // 돌 이후에도 이어지는 기억
        '빈 상자 하나에 일콩이 추억을 모으기 시작한다면, 오늘은 뭘 넣을래?',
        '일콩이에게 가족 사진에서 늘 안 보이지만 기억했으면 하는 사람이나 일이 있어?',
        '일콩이랑 같이 바깥을 보고 오면 집에 들어와 어떤 이야기를 나눠보고 싶어?',
        '누군가 일콩이를 위해 시간을 내준 날이 있어? 그날의 고마움을 어떻게 기억하고 싶어?',
        '일콩이에게 ‘아무 말 없이 같이 있어도 좋아’라는 마음을 어떤 방식으로 건네고 싶어?',
        '일콩이와 가족 그림지도를 그린다면 제일 크게 그려 넣고 싶은 장소는 어디야?',
        '일콩이와 함께 축하하고 싶은 작고 평범한 일이 있어?',
        '일콩이가 크면 보여줄 사진 중 너도 조금 낯설지만 마음에 드는 표정이 있어?',
        '일콩이에게 가르쳐주고 싶은 네가 어릴 때 잘했던 장난이 있어?',
        '일콩이와 언젠가 가족 이야기를 녹음한다면 어떤 소리부터 녹음하고 싶어?',
        '일콩이와 가장 가까운 공원에 가서 함께 찾아보고 싶은 작은 게 뭐야?',
        '일콩이에게 너의 힘들었던 날을 들려준다면 어떤 다정함 덕에 견뎠다고 말해주고 싶어?',
        '일콩이가 자기만의 물건을 고를 때 어떤 자유를 주고 싶어?',
        '일콩이랑 함께하고 싶은 느긋한 저녁에 어울리는 메뉴나 음악은 뭐가 떠올라?',
        '일콩이에게 가족의 오래된 사진 속 장소를 보여준다면 사진 밖에서 무슨 이야기를 들려줄래?',
        '언젠가 일콩이에게 ‘너랑 이걸 함께 해봐서 좋았어’라고 말해주고 싶은 건 뭐야?',
        '미래의 일콩이가 지금의 우리 집 이야기를 한 편만 읽는다면 어떤 하루를 남겨주고 싶어?',
      ];

      function weeklyQuestion(forDay){
        var currentDay=calendarDay(typeof forDay==='string'?forDay:today()), start=calendarDay(NEW_QUESTIONS_START);
        if(currentDay<start){
          var publishedWeek=Math.floor((currentDay-calendarDay(PUBLISHED_QUESTIONS_START))/7);
          return PUBLISHED_QUESTIONS[publishedWeek]||'';
        }
        var weekOffset=Math.floor((currentDay-start)/7), monday=start+weekOffset*7;
        var familyWeek=weekOffset-WAITING_QUESTIONS.length;
        if(familyWeek>=FAMILY_QUESTIONS.length) return '';
        var app=state.home&&state.home.app, pregnancy=app&&app.pregnancy;
        var events=app&&app.birthEvents;
        if(Array.isArray(events)&&events.length){
          var event=events.filter(function(item){return calendarDay(item.on)<monday;}).pop();
          if(event)pregnancy={phase:event.birth?'BORN':'PREGNANCY',birthDate:event.birth,birthRecordedOn:event.on};
          else pregnancy=null;
        }
        if(pregnancy&&pregnancy.phase==='BORN'){
          var birth=calendarDay(pregnancy.birthDate), recorded=calendarDay(pregnancy.birthRecordedOn);
          // When an older record has no registration date, use the actual birth date.
          var transitionDay=isFinite(recorded)?Math.max(birth,recorded):birth;
          if(transitionDay<monday){
            if(monday-transitionDay<=7) return FIRST_MEETING_QUESTION;
            var ageIndex=Math.floor((monday-birth)/7)-1;
            if(BABY_QUESTIONS[ageIndex]) return BABY_QUESTIONS[ageIndex];
          }
        }
        return WAITING_QUESTIONS[weekOffset]||FAMILY_QUESTIONS[familyWeek]||'';
      }
      function syncAnswerField(){
        var match=el('postBody').value.match(/^Q\.[ \t]+([^\r\n]+)\r?\nA\.[ \t]?([\s\S]*)$/);
        if(match&&el('postBody').editor)match=null;
        state.answerPrompt=match?match[1]:'';
        text(el('answerPrompt'),state.answerPrompt);
        showAnswerContext();
        el('answerBody').placeholder=state.answerPrompt.includes('우리의 한 장면')?'이 순간을 어떻게 기억하고 싶어?':'내 답을 적어 줘.';
        el('pickSavedMoment').classList.toggle('hidden',!state.answerPrompt.includes('우리의 한 장면')||!!composerDraftLocked());
        el('normalBodyField').classList.toggle('hidden',!!match);
        el('answerField').classList.toggle('hidden',!match);
        el('answerBody').value=match?match[2]:'';
        if(typeof renderWish652==='function')renderWish652();
        el('answerBody').readOnly=!!composerDraftLocked();
        el('detachQuestion').classList.toggle('hidden',state.composerMode==='edit'||!!composerDraftLocked());
      }
      function renderQuestionCalendar(box){
        var calendar=document.createElement('details');calendar.className='family-calendar';
        var summary=document.createElement('summary');summary.textContent='지난 주 질문에 답하기';calendar.appendChild(summary);
        var day=calendarDay(today()), start=calendarDay(PUBLISHED_QUESTIONS_START);
        var weeks=Math.floor((day-start)/7);
        for(var i=weeks-1;i>=0;i--){
          var key=new Date((start+7*i)*86400000).toISOString().slice(0,10), q=weeklyQuestion(key);
          if(!q)continue;
          var button=document.createElement('button');button.type='button';button.className='family-option secondary';
          button.textContent=key.replace(/-/g,'.')+'  ·  '+q;
          button.dataset.question=q;button.onclick=function(){openWeeklyAnswer(this.dataset.question,null,false,this);};
          calendar.appendChild(button);
        }
        if(calendar.childElementCount>1)box.appendChild(calendar);
        renderMomentChoices(box);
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
      function openWeeklyAnswer(question,existingPost,checked,source){
        if(existingPost){ openEditComposer(findPost(existingPost.id)||existingPost,source); return; }
        if(!checked){
          if(!state.session||state.questionAnswerBusy) return;
          var token=state.session.token;state.questionAnswerBusy=true;
          return pagedRequest('question_groups',{questionKey:questionKey(question),offset:0,limit:1}).then(function(page){
            if(!state.session||state.session.token!==token) return;
            var mine=answerFor((page.groups||[])[0],currentUserId());
            openWeeklyAnswer(question,mine&&mine.post,true,source);
          }).catch(function(error){if(state.session&&state.session.token===token) toast(errorMessage(error));}).then(function(){if(state.session&&state.session.token===token) state.questionAnswerBusy=false;});
        }
        if(state.saving) return;
        var body=el('postBody');
        if(state.composerMode==='create'&&question&&String(body.value||'').startsWith('Q. '+question+'\nA.')){
          openComposer(source);return;
        }
        if(state.composerMode==='edit'||String(body.value||'').trim()||String(el('postTitle').value||'').trim()||(state.images||[]).length||composerDraftLocked()){
          openComposer(source); toast('작성 중인 기록을 먼저 마무리해 줘. 질문 답변은 그다음에 남길 수 있어.'); return;
        }
        if(question)body.value='Q. '+question+'\nA. ';
        openComposer(source);
        if(question)scheduleDraftSave();
      }
      function syncQuestionDraftAction(){
        var box=el('questionHead'),button=box.querySelector('#answerQuestionBtn'),title=box.querySelector('#weeklyQuestionTitle');
        if(!button||!title||button.dataset.existing==='yes')return;
        var same=state.composerMode==='create'&&el('postBody').value.startsWith('Q. '+title.textContent+'\nA.');
        text(button,same?'내 답변 이어 쓰기':'이 질문에 답하기 ✍️');
      }
      function renderQuestionHead(){
        var box=el('questionHead'); if(!box) return;
        var cache=pagedCache('question'), q=weeklyQuestion();
        var ready=cache&&cache.signature===pagedSignature('question')&&!cache.loading&&!cache.error;
        var mine=ready&&answerFor(cache.weekly,currentUserId());
        var refresh='<button id="refreshQuestions" class="home-text-button" type="button">질문 새로고침</button>';
        box.innerHTML=q?'<div class="question-eyebrow">💬 이번 주 질문'+refresh+'</div><h2 id="weeklyQuestionTitle">'+escapeHtml(q)+'</h2>'
          +'<button id="answerQuestionBtn" class="save" type="button">'+(mine?'내 답변 수정하기':'이 질문에 답하기 ✍️')+'</button>'
          :'<h2>지난 질문과 답변</h2><p class="upload-note">이번 주에 준비된 새 질문은 없어.</p>';
        if(!q)box.insertAdjacentHTML('beforeend',refresh);
        if(q&&!ready)box.insertAdjacentHTML('beforeend','<p class="upload-note" role="status">'+(cache&&cache.error?'내 답변 확인 실패 · 질문 새로고침을 눌러 줘.':'기존 답변을 확인하고 있어.')+'</p>');
        if(q){
          var button=box.querySelector('#answerQuestionBtn');
          button.disabled=!ready;
          if(ready){
            button.dataset.existing=mine?'yes':'no';
            syncQuestionDraftAction();
          }
          button.addEventListener('click',function(){
            if(q!==weeklyQuestion()){ refreshDateContext(); return; }
            openWeeklyAnswer(q,mine&&mine.post,false,this);
          });
        }
        box.querySelector('#refreshQuestions').addEventListener('click',refreshPagedFeed);
        renderQuestionCalendar(box);
      }
      function questionGroupCard(group,cache,isWeekly){
        var card=document.createElement('section');card.className='question-group';
        if(isWeekly) card.setAttribute('aria-labelledby','weeklyQuestionTitle');
        else {
          var title=document.createElement('h2');title.textContent=group.questionText;card.appendChild(title);
        }
        var total=document.createElement('p');total.className='question-progress';
        var partners=questionPartners(cache), answered=partners.filter(function(partner){return !!answerFor(group,partner.id);}).length;
        var moment=String(group.questionText||'').includes('우리의 한 장면');
        if(moment)card.appendChild(reactionButton('home-text-button','사진과 두 사람의 한 줄 보기 ›',function(){openPair(group.questionText);}));
        total.textContent=moment?'우리의 한 장면':answered+' / '+partners.length+'명 답변';card.appendChild(total);
        var pair=document.createElement('div');pair.className='question-pair';card.appendChild(pair);
        partners.forEach(function(partner){
          var answer=answerFor(group,partner.id), panel=document.createElement('div');panel.className='question-answer';
          var status=document.createElement('p');status.className='answer-status'+(answer?' answered':'');status.textContent=partner.emoji+' '+partner.name+' · '+(moment?'한 줄':answer?'답변 완료':'아직 답변 없음');panel.appendChild(status);
          if(answer&&answer.post){
            var post=postCard(answer.post), body=post.querySelector('.post-text');
            if(body) body.textContent=String(answer.post.body||'').replace(/^Q\.[ \t]+[^\r\n]+\r?\n?/,'').replace(/^A\.[ \t]*/,'');
            panel.appendChild(post);
          }else if(partner.id===currentUserId()){
            var empty=document.createElement('p');empty.className='answer-empty';empty.textContent='편하게 한 줄만 적어도 돼.';panel.appendChild(empty);
          }
          if(!isWeekly&&partner.id===currentUserId()){
            var action=document.createElement('button');action.className='secondary answer-action';action.type='button';action.textContent=moment?'사진 보며 한 줄 쓰기':answer?'내 답변 수정':'답변 남기기';
            action.addEventListener('click',function(){if(moment)openPair(group.questionText);else openWeeklyAnswer(group.questionText,answer&&answer.post,false,this);});panel.appendChild(action);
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
