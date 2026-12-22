      // Paged library state is separate from the home feed and is never persisted.
      function libraryFilters(){
        var segment=state.recordSegment||'ALL', category=state.catFilter||'';
        return {query:state.searchQuery||'',author:segment==='JISU'||segment==='HAKONG'?segment:'',favorite:segment==='FAVORITE',photo:state.recordView==='photos'||segment==='PHOTO'||category==='PHOTO',trip:segment==='TRIP',category:category.indexOf('CAT:')===0?category.slice(4):'',mood:category.indexOf('MOOD:')===0?category.slice(5):'',month:state.monthFilter||'',from:state.rangeFrom||'',to:state.rangeTo||''};
      }
      function syncLibraryView(){
        var photos=state.recordView==='photos';
        el('libraryListView').setAttribute('aria-pressed',photos?'false':'true');
        el('libraryPhotosView').setAttribute('aria-pressed',photos?'true':'false');
      }
      function selectLibraryView(view){
        state.recordView=view==='photos'?'photos':'list';
        syncLibraryView();
        renderPosts(state.home&&state.home.posts||[]);
      }
      function openMemories(){
        if(!state.session) return;
        hide(el('moreSheet'));
        if(typeof startPhotoSearch==='function')startPhotoSearch();
        if(state.activeTab==='records') selectLibraryView('photos');
        else { state.recordView='photos'; activateTab('records'); syncLibraryView(); }
        scrollFeedTop();
        el('libraryPhotosView').focus({preventScroll:true});
      }
      function photosByRecordMonth(posts){
        var months=new Map(), seen=new Set();
        posts.forEach(function(post){
          var date=String(post.recordDate||''), month=date.slice(0,7);
          if(!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) month='';
          (Array.isArray(post.images)?post.images:[]).forEach(function(photo,index){
            var id=photo&&photo.id!=null?String(photo.id):'';
            if(!id||seen.has(id)) return;
            seen.add(id);
            if(!months.has(month)) months.set(month,[]);
            months.get(month).push({post:post,photoId:id,date:date,index:index});
          });
        });
        return months;
      }
      function renderRecordPhotos(feed,months){
        months.forEach(function(items,month){
          var section=document.createElement('section'); section.className='memory-month';
          var title=document.createElement('h2'); title.textContent=month?month.slice(0,4)+'년 '+Number(month.slice(5))+'월':'날짜 미상';
          var grid=document.createElement('div'); grid.className='memory-grid';
          items.forEach(function(item){
            var button=document.createElement('button'); button.type='button'; button.className='memory-card';
            button.setAttribute('aria-label',[item.date,item.post.authorName,'사진 '+(item.index+1)+' 크게 보기'].filter(Boolean).join(' · '));
            var imageBox=document.createElement('span'); imageBox.className='memory-image';
            imageBox.innerHTML='<span class="photo-fail">사진 준비 중…</span>';
            var caption=document.createElement('span'); caption.className='memory-meta';
            caption.textContent=item.date.length===10?item.date.slice(5).replace('-','.'):'';
            var tile=document.createElement('div');tile.className='memory-tile';
            tile.append(imageBox,button);button.appendChild(caption);
            button.addEventListener('click',function(){openPhotoViewer(item.post.images,item.index,item.post);});
            grid.appendChild(tile);
            observeImage(item.photoId,imageBox,'thumbnail');
          });
          section.append(title,grid);
          feed.appendChild(section);
        });
      }
      function pagedSignature(kind){
        return JSON.stringify([state.session&&state.session.token||'',state.revision||'',state.homeApplyGeneration||0,kind,kind==='records'?libraryFilters():weeklyQuestion()]);
      }
      function pagedRequest(op,values){
        return ensureSupabaseSession().then(function(token){ return supabaseRequest(Object.assign({op:op,token:token},values),24000); }).then(unwrap);
      }
      function pagedCache(kind){
        return state.pagedFeeds&&state.pagedFeeds[kind];
      }
      function refreshPagedFeed(){
        return fetchPagedFeed(state.activeTab,false,true);
      }
      function pagedResponseIsCurrent(kind,cache,token){
        return !!(state.session&&state.session.token===token&&pagedCache(kind)===cache&&cache.signature===pagedSignature(kind));
      }
      function fetchPagedFeed(kind,append,refresh){
        if(!state.session) return Promise.resolve(false);
        state.pagedFeeds=state.pagedFeeds||{};
        var signature=pagedSignature(kind), cache=pagedCache(kind);
        append=!!(append&&cache&&cache.signature===signature);
        var previous=refresh&&cache&&cache.signature===signature?cache:null;
        if(previous&&previous.loading)return previous.promise;
        if(!append&&!previous){
          cache={signature:signature,posts:[],groups:[],partners:[],histories:{},offset:0,total:0,hasMore:false,loading:false,error:'',weekly:null};
          state.pagedFeeds[kind]=cache;
        }
        if(cache.loading) return cache.promise;
        var token=state.session.token, offset=append?cache.offset:0;
        cache.loading=true; cache.error=''; cache.refreshing=!!previous;
        if(previous&&state.activeTab===kind)renderPosts(state.home&&state.home.posts||[]);
        var request=kind==='records'?pagedRequest('search_posts',{filters:libraryFilters(),offset:offset,limit:20}):pagedRequest('question_groups',{offset:offset,limit:10});
        var question=kind==='question'&&!append?weeklyQuestion():'';
        if(question){
          request=Promise.all([request,pagedRequest('question_groups',{questionKey:questionKey(question),offset:0,limit:1})]).then(function(pages){
            var page=pages[0]; page.weekly=(pages[1].groups||[])[0]||null;
            if(page.revision!==pages[1].revision) throw new Error('답변이 바뀌었어. 다시 불러와 줘.');
            return page;
          });
        }
        cache.promise=request.then(function(page){
          if(!pagedResponseIsCurrent(kind,cache,token)) return false;
          if(append&&cache.revision&&page.revision!==cache.revision){
            delete state.pagedFeeds[kind];
            if(state.activeTab===kind) renderPosts(state.home&&state.home.posts||[]);
            return false;
          }
          var field=kind==='records'?'posts':'groups';
          cache[field]=(append?cache[field]:[]).concat(page[field]||[]);
          cache.offset=Number(page.nextOffset||0); cache.total=Number(page.total||0); cache.hasMore=!!page.hasMore; cache.revision=page.revision;
          if(kind==='question') { cache.partners=page.partners||[]; if(!append) cache.weekly=page.weekly||null; }
          return true;
        }).catch(function(error){
          if(pagedResponseIsCurrent(kind,cache,token)) cache.error=errorMessage(error);
          return false;
        }).then(function(ok){
          cache.loading=false;
          if(pagedResponseIsCurrent(kind,cache,token)&&state.activeTab===kind) renderPosts(state.home&&state.home.posts||[]);
          return ok;
        });
        return cache.promise;
      }
      function renderPagedFeed(){
        hide(el('feedStatus'));
        var kind=state.activeTab, cache=pagedCache(kind);
        if(!cache||cache.signature!==pagedSignature(kind)){ fetchPagedFeed(kind,false); cache=pagedCache(kind); }
        if(!cache) return false;
        var feed=el('feed'); captureLoadedImageSources(feed); feed.innerHTML='';
        var refresh=el('loadAllRecords'); refresh.disabled=cache.loading; text(refresh,cache.loading?'검색 중…':'결과 새로고침');
        if(kind==='records'){
          syncLibraryView();
          var photos=state.recordView==='photos';
          if(photos){
            var months=photosByRecordMonth(cache.posts);
            var visiblePhotos=0;
            months.forEach(function(items){ visiblePhotos+=items.length; });
            text(el('libraryCount'),libraryResultText(cache,visiblePhotos));
            renderRecordPhotos(feed,months);
          }else{
            text(el('libraryCount'),libraryResultText(cache));
            var lastGroup=null;
            cache.posts.forEach(function(post){
              var group=feedGroupLabel(post.recordDate);
              if(group&&group!==lastGroup){var head=document.createElement('div');head.className='feed-daygroup';head.textContent=group;feed.appendChild(head);lastGroup=group;}
              feed.appendChild(postCard(post));
            });
          }
        }else{
          renderQuestionHead();
          var question=weeklyQuestion(), key=questionKey(question);
          if(question&&(cache.weekly||(!cache.loading&&!cache.error))){
            var weekly=cache.weekly||{questionKey:key,questionText:question,authors:[],totalAnswers:0};
            feed.appendChild(questionGroupCard(weekly,cache,true));
          }
          cache.groups.forEach(function(group){
            if(group.questionKey!==key) feed.appendChild(questionGroupCard(group,cache,false));
          });
        }
        if(cache.error){
          var message=document.createElement('div');message.className='status-card';message.setAttribute('role','status');
          var detail=document.createElement('p');detail.textContent='불러오지 못했어: '+cache.error;message.appendChild(detail);
          var retry=document.createElement('button');retry.className='secondary';retry.type='button';retry.textContent='다시 불러오기';
          retry.addEventListener('click',function(){ if(cache.offset&&!cache.refreshing) fetchPagedFeed(kind,true); else refreshPagedFeed(); });message.appendChild(retry);feed.appendChild(message);
        }else if(!feed.children.length){
          if(cache.loading) { var loading=document.createElement('p');loading.className='status-card';loading.textContent=kind==='question'?'질문과 두 사람의 답변을 불러오는 중…':'검색 결과를 불러오는 중…';feed.appendChild(loading); }
          else if(kind==='records'&&state.recordView==='photos'&&!cache.hasMore){
            feed.innerHTML='<div class="status-card"><p>조건에 맞는 사진이 없어.</p><button id="resetEmptyFilters" class="secondary" type="button">검색·필터 초기화</button></div>';
          }else feed.innerHTML=emptyStateHtml();
        }
        renderLoadMore();
        return true;
      }

      function libraryResultText(cache,photoCount){
        var photos=typeof photoCount==='number';
        if(cache.loading&&!cache.posts.length) return photos?'사진이 있는 기록을 찾는 중…':'전체 기록에서 검색 중…';
        if(cache.error&&!cache.posts.length&&!cache.revision) return '검색 결과를 확인하지 못했어. 다시 불러와 줘.';
        var count=photos?'사진 기록 '+cache.total+'개 · 불러온 사진 '+photoCount+'장':'전체 '+cache.total+'개 중 '+cache.posts.length+'개 표시';
        return count+(cache.loading?' · 더 불러오는 중…':'');
      }
      function recordSearchQuery(){
        return state.activeTab==='records'?String(state.searchQuery||'').trim():'';
      }
      function searchHighlightedHtml(value,query){
        var source=String(value||''), needle=String(query||'').trim();
        if(!needle) return escapeHtml(source);
        var pattern=new RegExp(needle.replace(/[.*+?^${}()|[\]\\]/g,'\\$&'),'gi');
        var output='', cursor=0, match;
        while((match=pattern.exec(source))!==null){
          output+=escapeHtml(source.slice(cursor,match.index))+'<mark class="search-hit">'+escapeHtml(match[0])+'</mark>';
          cursor=match.index+match[0].length;
        }
        return output+escapeHtml(source.slice(cursor));
      }
      function searchCommentMatches(post,query){
        var needle=String(query||'').trim().toLowerCase();
        if(!needle) return [];
        return (Array.isArray(post.comments)?post.comments:[]).filter(function(comment){
          return !comment.deleted&&String(comment.content||'').toLowerCase().indexOf(needle)!==-1;
        });
      }
      function searchSnippet(value,query){
        var source=String(value||''), needle=String(query||'').trim();
        var index=source.toLowerCase().indexOf(needle.toLowerCase());
        if(index<0||!needle) return source;
        var start=Math.max(0,index-28), end=Math.min(source.length,index+needle.length+60);
        // Do not split an emoji surrogate pair at the excerpt boundaries.
        if(start>0&&source.charCodeAt(start)>=0xDC00&&source.charCodeAt(start)<=0xDFFF) start--;
        if(end<source.length&&source.charCodeAt(end-1)>=0xD800&&source.charCodeAt(end-1)<=0xDBFF) end++;
        return (start?'…':'')+source.slice(start,end)+(end<source.length?'…':'');
      }
      function searchCommentSummaryHtml(post,query){
        var matches=searchCommentMatches(post,query);
        if(!matches.length) return '';
        var first=matches[0];
        return '<button class="search-comment-jump" type="button" aria-label="검색어와 일치하는 댓글 '+matches.length+'개 보기"><span class="search-match-label">댓글 '+matches.length+'개에서 찾았어 <span aria-hidden="true">↗</span></span><span class="search-match-snippet">'+escapeHtml(first.authorName||'댓글')+' · '+searchHighlightedHtml(searchSnippet(first.content,query),query)+'</span></button>';
      }
      function revealSearchComments(card){
        var toggle=card.querySelector('.comment-toggle');
        if(toggle&&toggle.getAttribute('aria-expanded')!=='true') toggle.click();
        var match=card.querySelector('.search-comment-match');
        if(!match) return;
        try { match.scrollIntoView({block:'center',behavior:window.matchMedia&&window.matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth'}); }
        catch(error){ match.scrollIntoView(); }
        try { match.focus({preventScroll:true}); } catch(error){ match.focus(); }
      }
