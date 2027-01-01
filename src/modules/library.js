      // Paged library state is separate from the home feed and is never persisted.
      function libraryFilters(){
        var segment=state.recordSegment||'ALL', category=state.catFilter||'';
        return {query:state.searchQuery||'',author:segment==='JISU'||segment==='HAKONG'?segment:'',favorite:!!state.recordFavorite||segment==='FAVORITE',photo:state.recordView==='photos'||segment==='PHOTO'||category==='PHOTO',trip:!!state.recordTrip||segment==='TRIP',category:category.indexOf('CAT:')===0?category.slice(4):'',mood:category.indexOf('MOOD:')===0?category.slice(5):'',month:state.monthFilter||'',from:state.rangeFrom||'',to:state.rangeTo||''};
      }
      function syncLibraryView(){
        var question=state.activeTab==='question',photos=state.recordView==='photos';
        el('libraryListView').setAttribute('aria-pressed',photos||question?'false':'true');
        el('libraryPhotosView').setAttribute('aria-pressed',photos&&!question?'true':'false');
        el('pastQuestions645').setAttribute('aria-pressed',question?'true':'false');
      }
      function selectLibraryView(view){
        if(state.recordFilterDraft)closeLibraryDraft();
        var saved=state.tabViews&&state.tabViews.records,same=state.recordView===view;
        state.recordView=view==='photos'?'photos':'list';
        if(state.activeTab==='question'){
          if(saved&&!same)delete state.tabViews.records;
          if(saved&&same&&saved.scrollY)document.querySelector('.tab[data-tab="records"]').focus({preventScroll:true});
          activateTab('records');
          return;
        }
        syncLibraryView();
        renderPosts(state.home&&state.home.posts||[]);
      }
      function openMemories(day){
        if(!state.session)return;
        hide(el('moreSheet'));
        startPhotoSearch();
        // Build one final search before drawing. A click event is not a date.
        resetLibraryFilters({defer:true});
        if(typeof day==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(day))state.rangeFrom=state.rangeTo=day;
        if(state.tabViews)delete state.tabViews.records;
        if(state.activeTab==='records')selectLibraryView('photos');
        else {state.recordView='photos';activateTab('records');syncLibraryView();}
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
        // 한 장씩 넘길 순서는 지금 필터에 맞춰 그린 월별 격자 순서와 같다.
        var album={signature:pagedSignature('records'),rows:[],images:[]},last,description;
        months.forEach(function(items,month){
          var section=document.createElement('section'); section.className='memory-month';
          var title=document.createElement('h2'); title.textContent=month?month.slice(0,4)+'년 '+Number(month.slice(5))+'월':'날짜 미상';
          var grid=document.createElement('div'); grid.className='memory-grid';
          items.forEach(function(item){
            var button=document.createElement('button'); button.type='button'; button.className='memory-card';
            var position=album.rows.length;
            if(last!==item.post){
              last=item.post;
              description=previewText(titleForDisplay(last.title,last.body)||postStickerText(last.body).trim().split('\n')[0],36);
            }
            button.setAttribute('aria-label',[(position+1)+'번째 사진',item.date,last.authorName,description,'크게 보기'].filter(Boolean).join(' · '));
            var imageBox=document.createElement('span'); imageBox.className='memory-image';
            imageBox.innerHTML='<span class="photo-fail">사진 준비 중…</span>';
            var caption=document.createElement('span'); caption.className='memory-meta';
            caption.textContent=(item.date.length===10?item.date.slice(5).replace('-','.')+' · ':'')+(position+1);
            var tile=document.createElement('div');tile.className='memory-tile';tile.dataset.photo=item.photoId;
            tile.append(imageBox,button);button.appendChild(caption);
            album.rows.push({postId:item.post.id,photoId:item.photoId});
            album.images.push(item.post.images[item.index]);
            button.addEventListener('click',function(){
              if(!button.isConnected)return;
              var post=albumPhotoPost(album,position);
              if(post)openPhotoViewer(album.images,position,post,album);
            });
            grid.appendChild(tile);
            observeImage(item.photoId,imageBox,'thumbnail');
          });
          section.append(title,grid);
          feed.appendChild(section);
        });
        if(state.viewerAlbum)refreshAlbum644(album);
      }
      function pagedSignature(kind){
        // 기록 목록은 계정과 검색 조건이 같으면 유지한다. 질문은 두 사람의 답을 짝지어 보여 주므로 버전까지 맞춘다.
        var owner=state.session&&state.session.token||'';
        return JSON.stringify(kind==='records'?[owner,kind,libraryFilters()]:[owner,state.revision||'',state.homeApplyGeneration||0,kind,weeklyQuestion()]);
      }
      function pagedRequest(op,values){
        var label=op==='search_posts'&&values.filters&&stickerCandidate635(values.filters.query);
        if(label)values=Object.assign({},values,{filters:Object.assign({},values.filters,{query:label})});
        return ensureSupabaseSession().then(function(token){ return supabaseRequest(Object.assign({op:op,token:token},values),24000); }).then(unwrap);
      }
      function pagedCache(kind){
        return state.pagedFeeds&&state.pagedFeeds[kind];
      }
      function refreshPagedFeed(){
        var records=state.activeTab==='records'&&pagedCache('records');
        if(records&&records.retryRange&&records.signature===pagedSignature('records'))return reloadRecords(records.retryRange.count,records.retryRange.toTop);
        if(records&&records.restorePoint&&records.signature===pagedSignature('records'))return reloadRecords(records.restorePoint.count);
        if(records&&records.revision&&records.signature===pagedSignature('records'))return reloadRecords(records.posts.length);
        return fetchPagedFeed(state.activeTab,false,true);
      }
      function pagedResponseIsCurrent(kind,cache,token){
        return !!(state.session&&state.session.token===token&&pagedCache(kind)===cache&&cache.signature===pagedSignature(kind));
      }
      function fetchPagedFeed(kind,append,refresh,restorePoint){
        if(!state.session) return Promise.resolve(false);
        state.pagedFeeds=state.pagedFeeds||{};
        var signature=pagedSignature(kind), cache=pagedCache(kind);
        append=!!(append&&cache&&cache.signature===signature);
        var previous=refresh&&cache&&cache.signature===signature?cache:null;
        if(previous&&previous.loading)return previous.promise;
        if(!append&&!previous){
          cache={signature:signature,posts:[],groups:[],partners:[],histories:{},offset:0,total:0,hasMore:false,loading:false,error:'',weekly:null};
          state.pagedFeeds[kind]=cache;
          // This new request already replaces the previous record set.
          if(kind==='records')state.recordsStale=false;
          if(kind==='records'&&restorePoint){cache.restorePoint=restorePoint;return reloadRecords(restorePoint.count);}
        }
        if(cache.loading) return cache.promise;
        var token=state.session.token, offset=append?cache.offset:0;
        if(kind==='records')cache.wanted=offset+20;
        var reloaded=false;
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
          // 그 사이 목록이 바뀌었으면 이어 붙이지 않고 같은 범위를 다시 읽어 중복과 누락을 막는다.
          if(append&&kind==='records'&&page.revision!==cache.revision){
            reloaded=true;cache.loading=false;return reloadRecords(cache.posts.length+20);
          }
          if(append&&cache.revision&&page.revision!==cache.revision){
            delete state.pagedFeeds[kind];
            if(state.activeTab===kind) renderPosts(state.home&&state.home.posts||[]);
            return false;
          }
          var field=kind==='records'?'posts':'groups';
          cache[field]=(append?cache[field]:[]).concat(page[field]||[]);
          cache.offset=Number(page.nextOffset||0); cache.total=Number(page.total||0); cache.hasMore=!!page.hasMore; cache.revision=cache.checked=page.revision;
          if(kind==='question') { cache.partners=page.partners||[]; if(!append) cache.weekly=page.weekly||null; }
          return true;
        }).catch(function(error){
          if(pagedResponseIsCurrent(kind,cache,token)) cache.error=errorMessage(error);
          return false;
        }).then(function(ok){
          if(reloaded)return ok;
          cache.loading=false;
          if(pagedResponseIsCurrent(kind,cache,token)&&state.activeTab===kind) renderPosts(state.home&&state.home.posts||[]);
          return ok;
        });
        return cache.promise;
      }
      function revisionNumber(value){return Number((String(value||'').match(/live-(\d+)/)||[])[1])||0;}
      // 댓글을 고치면 검색에 들거나 빠지는 글이 생긴다. 공감은 그 자리에서만 바꾼다.
      function noteOwnRevision(value,commentChange){
        if(value)state.revision=value=String(value);
        var cache=pagedCache('records');
        if(commentChange){
          if(state.yearJob&&state.yearJob.refreshSearch)state.yearJob.refreshSearch();
          if(cache&&state.searchQuery&&cache.signature===pagedSignature('records')){
            var count=cache.loading?cache.wanted:cache.retryRange?cache.retryRange.count:cache.posts.length;
            // 이전 페이지·새로고침·버전 확인 응답은 원래 캐시에만 도착한다.
            state.pagedFeeds.records=Object.assign({},cache,{loading:false,reloading:false,checking:false});
            if(state.activeTab==='records'||cache.loading||cache.retryRange||!cache.revision){
              state.recordsStale=false;
              reloadRecords(count||20);
            }else state.recordsStale=true;
            return;
          }
        }
        if(value&&cache&&cache.revision&&revisionNumber(value)===revisionNumber(cache.revision)+1)cache.revision=cache.checked=value;
      }
      function recordKey(post){
        return JSON.stringify([post.id,post.recordDate,post.title,post.body,post.category,post.mood,(post.images||[]).map(function(i){return i.id;}),
          (post.comments||[]).map(function(c){return [c.id,c.content,!!c.deleted];}),post.reactions&&post.reactions.counts,!!post.favorite]);
      }
      function showRecordsFresh(cache,on){
        cache.fresh=on;
        el('recordsFresh').classList.toggle('hidden',!on||state.activeTab!=='records');
      }
      // 보고 있던 범위를 같은 버전으로 다시 읽는다. 글이 사라지거나 더해져도 기준 글의 위치는 그대로 둔다.
      function reloadRecords(count,toTop){
        var cache=pagedCache('records');
        if(!state.session||!cache)return Promise.resolve(false);
        if(cache.reloading)return cache.promise;
        var token=state.session.token,wanted=Math.max(20,count),tries=0;
        cache.wanted=wanted;cache.loading=cache.reloading=cache.refreshing=true;cache.error='';
        if(state.activeTab==='records')renderLoadMore();
        function valid(){return pagedResponseIsCurrent('records',cache,token);}
        function changed(){
          if(tries<3)return read();
          cache.error='목록이 바뀌었어. 같은 조건으로 다시 불러와 줘.';
          return null;
        }
        function read(){
          var posts=[],ids=new Set(),revision='',generation=state.homeApplyGeneration;tries++;
          function page(offset){
            return pagedRequest('search_posts',{filters:libraryFilters(),offset:offset,limit:Math.min(50,Math.max(1,wanted-posts.length))}).then(function(data){
              if(!valid())return null;
              if(generation!==state.homeApplyGeneration||(offset&&data.revision!==revision))return changed();
              var rows=data.posts||[];
              for(var i=0;i<rows.length;i++){
                if(ids.has(rows[i].id))return changed();
                ids.add(rows[i].id);
              }
              revision=data.revision;posts=posts.concat(rows);
              if(data.hasMore&&posts.length<wanted){
                var next=Number(data.nextOffset);
                if(!rows.length||next!==posts.length)return changed();
                return page(next);
              }
              return {posts:posts,last:data,revision:revision};
            });
          }
          return page(0);
        }
        cache.promise=read().then(function(result){
          if(!result||!valid())return false;
          cache.posts=result.posts;
          cache.offset=Number(result.last.nextOffset||0);cache.total=Number(result.last.total||0);cache.hasMore=!!result.last.hasMore;
          cache.revision=cache.checked=result.revision;showRecordsFresh(cache,false);
          return true;
        }).catch(function(error){if(valid())cache.error=errorMessage(error);return false;}).then(function(ok){
          cache.loading=cache.reloading=cache.refreshing=false;
          if(valid()){
            if(ok)delete cache.retryRange;
            else cache.retryRange={count:wanted,toTop:toTop};
            var restored=ok&&cache.restorePoint&&cache.restorePoint.view;
            if(ok)delete cache.restorePoint;
            if(state.activeTab==='records'){
              var view=restored||captureFeedView(),drawn=renderPosts(state.home&&state.home.posts||[]);
              if(ok&&toTop)scrollFeedTop();else if(drawn)restoreFeedView(view,'records');
            }else if(restored&&state.tabViews)state.tabViews.records=restored;
          }
          return ok;
        });
        return cache.promise;
      }
      // 서버 버전이 바뀌면 첫 화면만 조용히 비교한다. 상대가 읽기만 했다면 안내하지 않는다.
      function syncRecords(){
        var cache=pagedCache('records');
        if(state.activeTab!=='records'||!state.session||!cache||cache.loading||cache.retryRange||!cache.revision||cache.signature!==pagedSignature('records'))return;
        if(state.recordsStale){state.recordsStale=false;reloadRecords(cache.posts.length);return;}
        if(!state.revision||state.revision===cache.checked||cache.fresh||cache.checking)return;
        var token=state.session.token;cache.checking=true;
        pagedRequest('search_posts',{filters:libraryFilters(),offset:0,limit:20}).then(function(page){
          if(!pagedResponseIsCurrent('records',cache,token)||cache.loading)return;
          cache.checked=page.revision;
          showRecordsFresh(cache,(page.posts||[]).map(recordKey).join()!==cache.posts.slice(0,20).map(recordKey).join()||Number(page.total||0)!==cache.total);
        }).catch(function(){}).then(function(){cache.checking=false;});
      }
      function renderPagedFeed(){
        hide(el('feedStatus'));
        var kind=state.activeTab, cache=pagedCache(kind);
        if(!cache||cache.signature!==pagedSignature(kind)){ fetchPagedFeed(kind,false); cache=pagedCache(kind); }
        if(!cache) return false;
        var focused=kind==='records'&&state.recordView==='photos'&&document.activeElement&&document.activeElement.closest('.memory-tile');
        var feed=el('feed'); captureLoadedImageSources(feed); feed.innerHTML='';
        var refresh=el('loadAllRecords'); refresh.disabled=cache.loading; text(refresh,cache.loading?'검색 중…':'결과 새로고침');
        if(kind==='records'){
          syncLibraryView();
          var photos=state.recordView==='photos',visible=searchVisiblePosts(cache.posts,recordSearchQuery());
          var shown=visible.length===cache.posts.length&&!stickerCandidate635(recordSearchQuery())?cache:Object.assign({},cache,{posts:visible,total:visible.length,filtered:true});
          if(photos){
            var months=photosByRecordMonth(visible);
            var visiblePhotos=0;
            months.forEach(function(items){ visiblePhotos+=items.length; });
            text(el('libraryCount'),libraryResultText(shown,visiblePhotos));
            renderRecordPhotos(feed,months);
            if(focused){
              var back=feed.querySelector('.memory-tile[data-photo="'+cssEscape(focused.dataset.photo)+'"] .memory-card');
              if(back)back.focus({preventScroll:true});
            }
          }else{
            text(el('libraryCount'),libraryResultText(shown));
            var lastGroup=null;
            visible.forEach(function(post){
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
          retry.addEventListener('click',function(){ if(cache.offset&&!cache.refreshing&&!cache.retryRange) fetchPagedFeed(kind,true); else refreshPagedFeed(); });message.appendChild(retry);feed.appendChild(message);
        }else if(!feed.children.length){
          if(cache.loading) { var loading=document.createElement('p');loading.className='status-card';loading.textContent=kind==='question'?'질문과 두 사람의 답변을 불러오는 중…':'검색 결과를 불러오는 중…';feed.appendChild(loading); }
          else if(kind==='records'&&cache.hasMore&&shown.filtered){
            feed.innerHTML='<div class="status-card">여기까지는 일치하는 기록이 없어. 아래에서 더 불러올 수 있어.</div>';
          }else if(kind==='records'&&state.recordView==='photos'&&!cache.hasMore){
            feed.innerHTML='<div class="status-card"><p>조건에 맞는 사진이 없어.</p><button id="resetEmptyFilters" class="secondary" type="button">검색·필터 초기화</button></div>';
          }else feed.innerHTML=emptyStateHtml();
        }
        renderLoadMore();
        if(kind==='records'){showRecordsFresh(cache,!!cache.fresh);syncRecords();}
        return true;
      }

      function libraryResultText(cache,photoCount){
        var photos=typeof photoCount==='number';
        if(cache.loading&&!cache.posts.length) return photos?'사진이 있는 기록을 찾는 중…':'전체 기록에서 검색 중…';
        if(cache.error&&!cache.posts.length&&!cache.revision) return '검색 결과를 확인하지 못했어. 다시 불러와 줘.';
        var n=cache.posts.length,partial=cache.hasMore&&cache.filtered;
        var count=partial?'지금까지 찾은 글 '+n+'개':photos?'글 '+(cache.hasMore?cache.total+'개 중 ':'')+n+'개':'전체 '+cache.total+'개 중 '+n+'개 표시';
        if(photos)count+=' · 사진 '+photoCount+'장'+(cache.hasMore?' 불러옴':'');
        return count+(cache.loading?' · 더 불러오는 중…':'');
      }
      function recordSearchQuery(){
        return state.activeTab==='records'?String(state.searchQuery||'').trim():'';
      }
      function searchSpans(source,query){
        var needle=String(query||'').trim(),hits=[],match;
        if(!needle)return hits;
        var pattern=new RegExp(needle.replace(/[.*+?^${}()|[\]\\]/g,'\\$&'),'gi');
        while((match=pattern.exec(source)))hits.push([match.index,pattern.lastIndex]);
        return hits;
      }
      function searchHighlightedHtml(value,query,hits,offset,icon){
        var source=String(value||''),output='',cursor=0;
        offset=offset||0;
        (hits||searchSpans(source,query)).forEach(function(hit){
          var left=hit[0]-offset,right=hit[1]-offset;
          if(right<=0||left>=source.length+(icon?2:0))return;
          // The art replaces both brackets. A bracket-only hit marks its visible label.
          if(icon){left--;right--;if(right<=0||left>=source.length){left=0;right=source.length;}}
          left=Math.max(0,left,cursor);right=Math.min(source.length,right);
          if(left>=right)return;
          output+=escapeHtml(source.slice(cursor,left))+'<mark class="search-hit">'+escapeHtml(source.slice(left,right))+'</mark>';
          cursor=right;
        });
        return output+escapeHtml(source.slice(cursor));
      }
      // Skip records matched only by a sticker's storage prefix, keeping server paging intact.
      function searchVisiblePosts(posts,query){
        var bracket=stickerCandidate635(query);
        if(!bracket&&(!query||!/[〔〕일콩·\u2063]/.test(query)))return posts;
        var needle=query.trim().toLowerCase();
        return posts.filter(function(post){
          if(!bracket&&!needle.includes('\u2063')&&!(post.comments||[]).some(function(c){
            var raw=String(c.content||'');
            return raw.includes('〔일콩·')&&raw.toLowerCase().includes(needle)&&!stickerText(raw).toLowerCase().includes(needle);
          }))return true;
          return [post.title,postStickerText(post.body),post.category,post.authorName,post.recordDate].join(' ').toLowerCase().includes(needle)||searchCommentMatches(post,query).length>0;
        });
      }
      function searchCommentMatches(post,query){
        var needle=String(query||'').trim().toLowerCase();
        if(!needle) return [];
        return (Array.isArray(post.comments)?post.comments:[]).filter(function(comment){
          return !comment.deleted&&stickerText(comment.content).toLowerCase().indexOf(needle)!==-1;
        });
      }
      function searchSnippet(value,query){
        var source=String(value||''), needle=String(query||'').trim();
        var index=source.toLowerCase().indexOf(needle.toLowerCase());
        if(index<0||!needle) return source;
        return previewText(source,index+needle.length+60,Math.max(0,index-28));
      }
      function searchCommentSummaryHtml(post,query){
        var matches=searchCommentMatches(post,query);
        if(!matches.length) return '';
        var first=matches[0];
        return '<button class="search-comment-jump" type="button" aria-label="검색어와 일치하는 댓글 '+matches.length+'개 보기"><span class="search-match-label">댓글 '+matches.length+'개에서 찾았어 <span aria-hidden="true">↗</span></span><span class="search-match-snippet">'+escapeHtml(first.authorName||'댓글')+' · '+searchHighlightedHtml(searchSnippet(stickerText(first.content),query),query)+'</span></button>';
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
