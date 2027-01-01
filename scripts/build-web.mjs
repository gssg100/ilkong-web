// Keep one self-contained HTML delivery for GitHub Pages, PWA and Android OTA.
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { beanStyles, stickerStyles } from './bean-art.mjs';
import { packGuides } from './pack-guides.mjs';
import { fileURLToPath } from 'node:url';
const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const read = file => readFileSync(resolve(root, file), 'utf8').replace(/\r\n/g, '\n');

// Keep line breaks where JavaScript can insert a semicolon or end a comment.
// Only join after explicit punctuation, never on lines that could contain //.
// Reject multi-line tokens and legacy HTML comments before trimming or joining.
export function compactScript(source) {
  if (source.includes('`')) throw new Error('Template literals are not supported by the compact build.');
  if (/\\\n/.test(source)) throw new Error('Line continuations are not supported by the compact build.');
  if (source.includes('/*')) throw new Error('Block comments are not supported by the compact build.');
  if (/<!--|-->|^#!|[\r\u2028\u2029]/.test(source)) throw new Error('Unsupported comment or line separator in script.');
  const lines = source.split('\n').map(line => line.trimStart()).filter(line => line && !line.startsWith('//'));
  let script = '', separator = '';
  for (const line of lines) {
    script += separator + line;
    separator = /[;{,]$/.test(line) && !line.includes('/') ? '' : '\n';
  }
  return script;
}
// The shipped IIFE reuses constant property names. Computed access keeps
// the original receiver and lookup timing for reads, writes and method calls.
// Only allowlisted names are eligible. Leave release guard expressions (such
// as state.session, document.querySelectorAll and bridge.target) readable.
// This runs before line joining and before insertion of the opaque HEIF blob.
const properties=[
  'addEventListener','appendChild','createElement','setAttribute',
  'querySelector','replaceChildren','getAttribute','removeAttribute',
  'getBoundingClientRect','scrollIntoView','preventDefault','removeEventListener',
  'classList','textContent','className','disabled','forEach','value','onclick',
  'logoutBusy','revision','saving','images','stringify','recordDate','saveAttempt',
  'composerClosing','compositionTarget','dataset','composerMode','offlineQueued',
  'resolve','loading','append','offlineFlushBusy','then','innerHTML','activeTab',
  'isConnected','activeElement','filter','isArray','editExistingImages',
  'engagementBusy','discussion','slice','checked','sheetReturn','homeApplyGeneration',
  'postId','recordDateManual','length',
  'contains','toggle','composerMutationGeneration','checkupDate','indexOf',
  'pregnancy','includes','editAttempt','commentDrafts','replyTargets',
  'viewerPost','loginAttemptGeneration','editExpectedImageIds','toUpperCase','recordFavorite',
  'composerOriginDay','nextOffset','homeSummaryChecklistError','pendingPersistChain','pendingFeedRenderTimer',
  'comments','dialogReturnFocus','requestId','newsSummary','isSafeInteger',
  'signature','checkinAttempt','remaining','selectedMood','toISOString',
  'prepState','homeSummaryChecklistLoading','uploadedImageId','pastPhotos','commentComposing',
  'checkinCondition','visualViewport','recordFilterDraft','pendingSaveStatus','lastInteractionAt',
  'hasMore','imagePersistentKnown','recordSegment','homeSummaryChecklistAt','pendingRestored',
  'focus','searchApplyTimer','scrollTop','pendingEngagementUpdates','pendingComment',
  'newsFilter','authorName','checkupBusy','compositionSerial','onchange',
  'conflict','uploadedPostId','reactions','posts','homeFingerprint',
  'composerBackup','checklistSerial','thumbnailDataUrl','nursery','openComments',
  'answerPrompt','recordTrip','currentQuantity','viewFilter','homeFromSnapshot',
  'baseline','commentId','catFilter','assign','content',
  'toLowerCase','startWeight','searchQuery','monthFilter','targetQuantity',
  'editingPostId','editingId','nativeCacheCleanupWarning','isComposing','draftSavePending',
  'checkinWish','checkinMood','authorId','drafts','profileSaving',
  'localeCompare','letterAttempt','dispatchEvent','changedFields','visibleMarks',
  'loadError','imagePersistentReads','homeSummaryChecklist','compositionWatchdogTimer','commentState',
  'category','pendingFeedRender','offlineFlushTimer','imageCache','closest',
  'viewerAlbum','imageCacheOrder','checkinBusy','pendingConversation',
  'childElementCount','comparison','owner','editStartGeneration','careFlush',
  'error','requestSignature','payload','parentNode','editQueueTime',
  'threadStore','planDraft','itemDraft','pending','remove',
  'onLine','revokeObjectURL','retryRange','recordView','loadingAll',
  'hidden','taskDraft','rangeFrom','dateRefreshNeeded','careFlushFailures',
  'viewerImages','recordsStale','monthJob','heroExpanded','dirty',
  'concat','composerControlState','profileEdited','profileBase','persist',
  'imageObserver','explanation','viewerRecordOpen','remoteThumbFetching','favorites',
  'autoRefreshFailures','touches','imageId','viewerIndex','tabViews',
  'searchApplyPending','scheduleBase','placeholder','markRequest','fromSnapshot',
  'unreadableFetal','showModal','saveError','prototype','gainRange',
  'conflicts','confirmed','birthDate','settingsGroup','refreshing',
  'imageInFlight','expenseJob','selected','loadingAllPromise','imageQueueRunning',
  'questions','newsPages','imageLoadQueue','getClientRects','duplicate',
  'createdAt','loadedCount','IlkongFiles','supersededBy','pagedFeeds',
  'localStorage','imageDataApiName','featuredNews','deleted','count',
  'checkinDay','attempt','IlkongDisk','resumeWriting','phase',
  'homeRecordPublished','finally','diastolic','stopPropagation','saveToDownloads',
  'nextCheckupDate','newPostPhotoJob','imageLoadActive','checkingUpdates','amount',
  'stickerBox','savedAt','questionKey','questionAnswerBusy','photoId',
  'onerror','matchMedia','imageCount','failed','entries',
  'viewerSequence','verification','tripBaseline','toLocaleString','taskChanging',
  'selectedUser','restorePoint','restoreFilters','refreshPromise','pushLocalError',
  'lastTapAt','hasOwnProperty','fillStyle','draftSaveTimer','rangeTo',
  'lastPlanErrorCode','imageBatchSupport','dueDate',
  'message','title','status','items','children',
  'newsJob','expiring','height','homeSnapshotPersistChain','careHome',
  'start','parse','imagePersistChain','loaded','close',
  'systolic','startAt','requestedDate','reason','promise',
  'parentElement','letterInfo','lastSyncError','getPropertyValue','focusedCommentId',
  'editExistingPhotoCount','dataUrl','confirmedBase','autoRefreshTimer','supplements',
  'removeChild','planPromise','pinsVersion','loadingMore','lastGuide',
  'checkupEdit','beginPath','yearJob','variant','oninput',
  'missing','getSubscription','topics','sections','questionText',
  'pullDistance','planRevision','parent','changeReturn','autocomplete',
  'unshift','startsWith','seenPosts','screen','scheduleFailed',
  'replaceImageId','queuedView','planError','pinning','newsPaging',
  'maxLength','index','imageFallbackTimers','histories','getUTCDate',
  'expiredComment','enabled','clientY','clientX','changedTouches',
  'careFlushTimer','caption','baseFields','strokeStyle','shiftJob',
  'photoSearch','parentId','openDate','milkMissing','innerHeight',
  'getUTCMonth','foodMissing','checkupDday','baseVersion','arrayBuffer',
  'selectedIndex','saveEditDraft','reverse','profileLatest','lastRefreshAt',
  'getUTCMinutes','getTime','draft','bloodPressure','ageDays',
  'replace','home','push','type','trim',
  'selectionStart','body','date','open','selectionEnd',
  'busy','join','editor','data',
  'commentOperations','kind','from','createObjectURL','some',
  'round','notes','find','label','split',
  'width','total','stickerSource','ready','code',
  'post','isTypeSupported','valid','every','favorite',
  'setSelectionRange','multiUntil','weekGuideOpen','touched','rows',
  'priorToJisu','finishSticker','weight','posted','offset',
  'labor','floor','toFixed','style','sourceUrl',
  'photos','operation','limit','keys','fromCharCode',
  'bottom','bodySaved','plan','name','fetal',
  'result','reduce','planLoading','getUTCHours','comment',
  'back','timing','snapshot','shiftKey','questionsOpen',
  'pushBusy','otherFeed','observer','notifyJob','newsOwner',
  'month','measured','lines','letterSeq','insertAdjacentHTML',
  'image','heightCm','findIndex','fillText','dateOnly',
  'clipboardData','checking','viewerReturnFocus','taskNotice','sort',
  'retryCount','request','prepend','lastUsedAt','laborTimer',
  'firstChild','faultTimes','checkupSuggestion','changed','replaceState',
  'pairQuestion','opened','imeComposing','favoriteBusy','days',
  'anchor','week','user','subarray','scrollTo',
  'question','pins','pastPost','eligible',
  'stickerScope','stickerRaw','lastIndexOf','unavailable','transaction','tasks',
  'startDist','splice','shotDay','setProperty','series','seenJob','scrollY','scale',
  'session','querySelectorAll','token','version','pendingCleanup629','draft629',
  'lastMark631','whatsNew633','validate638','temporary','renewedSession','choice'
];
const letters='abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ';
// Use a second letter for additional frequent names, keeping existing aliases stable.
function propertyAlias(i){
  const n=letters.length;
  return '$'+(i<n?'':letters[Math.floor(i/n)-1])+letters[i%n];
}
// Two suffix positions also allow a digit next to a letter. These names
// are distinct from the all-letter property aliases and the decimal ids.
function valueAlias(index,free){
  if(index<10)return '$'+index;
  if(index-10<free.length)return free[index-10];
  index-=free.length;
  if(index<100)return '$'+index;
  const n=index-100,slot=Math.floor(n/letters.length);
  if(slot>=20)return '$'+(index-20*letters.length);
  const digit=String(slot%10),letter=letters[n%letters.length];
  return '$'+(slot<10?digit+letter:letter+digit);
}
// A mixed-case pair or a letter followed by a digit can never be a keyword,
// a property alias or a dollar-prefixed fallback. Reserve names even when
// found only in comments or strings so source expansion stays unambiguous.
function freeValueNames(source){
  if(/\\u(?:00[34567][\da-fA-F]|\{0*[34567][\da-fA-F]\})/.test(source))return [];
  const used=new Set(source.match(/\b[a-zA-Z][a-zA-Z0-9]\b/g)),free=[];
  for(const a of letters){
    const other=a<'a'?letters.slice(0,26):letters.slice(26);
    for(const b of other+'0123456789')if(!used.has(a+b))free.push(a+b);
  }
  return free;
}
if(properties.length>letters.length*(letters.length+1)||new Set(properties).size!==properties.length)throw Error('Invalid property alias table');
// Keep the first 52 names. Use a shorter constant for later properties only
// when absent as a whole word anywhere in the source, even quoted or nested.
// Escaped A-Z can hide an identifier. Fall back to the reserved names then
// and whenever the unused two-letter pool runs out.
function propertyNames(source){
  const free=[];
  if(!/\\u(?:00[45][\da-fA-F]|\{0*[45][\da-fA-F]\})/.test(source)){
    const used=new Set(source.match(/\b[A-Z]{2}\b/g));
    const caps='ABCDEFGHIJKLMNOPQRSTUVWXYZ';
    for(const a of caps)for(const b of caps)if(!used.has(a+b))free.push(a+b);
  }
  return new Map(properties.map((name,i)=>[name,free[i-letters.length]||propertyAlias(i)]));
}
const scope="    (function () {\n      'use strict';";
// Alias only the app's single, stable state object. A member read or
// mutation is still performed at the original point. Unknown uses (including
// a parameter, rebinding, or an escaped identifier) disable the shortcut.
// Standalone code, comments and release guards still use their own names.
function sharedState(source){
  if(source.includes('$_')||/\\u(?:00[4567]|\{0*[4567])/.test(source))return false;
  const declaration='      var state = {';
  if(source.split('\n'+declaration+'\n').length!==2)return false;
  const rest=source.replace(declaration,'').replace(/^\s*\/\/.*$/gm,'');
  if(/\.\.\.state\b|\.\s+state\.|\. *\/\/[^\n]*\n\s*state\./.test(rest))return false;
  // A bare occurrence may be a new binding. Only accept known reads.
  const uses=/(?<![.$\u200c\u200d\p{ID_Continue}])state(?![$\u200c\u200d\p{ID_Continue}])/gu;
  for(const {index:i} of rest.matchAll(uses)){
    const next=rest.slice(i+5,i+8);
    if(/^(?:\.|\[|!==|\|\||")/.test(next))continue;
    if(next[0]===','&&rest.endsWith('||',i))continue;
    if(next.startsWith(');')&&/\w\($/.test(rest.slice(i-2,i)))continue;
    return false;
  }
  return true;
}
// Alias direct calls to a small set of hoisted, private app helpers. Keep
// the original declarations (including their names) and all method calls.
// A second declaration, an assignment, a parameter, or another bare use
// disqualifies the name. Never capture a global or alter the worker scope.
const helpers=[
  'currentUserId','reactionButton','errorMessage','calendarDay','closeOverlaySheet',
  'isImeComposing','renderNoteFormState','duoButton','hide','escapeHtml',
  'openOverlaySheet','composerDraftLocked','reportCurrent628','renderPreparationItemEditor',
  'markComposerMutation','openDiscussion','expenseMoney','closeFamilyEditor','stickerText',
  'fillNoteForm','pagedSignature','noteFormDirty','scheduleOfflineFlush','familyDraftKey',
  'formatKoreanDate','careCurrent','renderHealthFormState','looksLikeImageUrl','careBirth623',
  'invalidateHomeResponses','cssEscape','restoreDialogFocus','imageRequestKey','cancelDraftSave',
  'renderHomeRecord','pagedResponseIsCurrent','pagedRequest','pagedCache','scheduleDraftSave',
  'renderPosts','pushOwner','storeNoteDraft','isPersistentImageDataUrl','checkinDraftKey',
  'rememberCommentDraft','previewText','paintNewsSummary','checkPushSubscriptionStatus',
  'persistPendingSave','readCareQueue','setEngagementBusy','renderHomeSummary','shortcutPreferences',
  'loadPreparationPlan','editPreparationTask','refreshHome','postStickerText','idbRemove',
  'yearIsActive','validClientRequestId','guideActive626','scheduleCareFlush','renderMoodChoices',
  'renderCareQueue','renderBirthPlan','writeThreadDraft','renderLaborTimer','photoTargetReady',
  'reportFresh628','renderPreviews','pastActive','isPhotoDay','hasComposerContent','findPost',
  'context638','searchHighlightedHtml','formatOperationalTime','fillHealthFormForDate',
  'renderPreparationCareForm','renderChecklist','fingerprintHome','overlayOpen','askDraftExit',
  'stopLapsePlay','monthDraftKey','markPushIssue','clearCompositionWatchdog','weeklyQuestion',
  'updateEngagement','reportReady628','renderPastRows','pendingSaveKey','noteForDate',
  'persistentImageKey','persistKickSession','observeImage','noteFormData','pendingSnapshot',
  'reloadRecords','openMonth','renderCheckupSettings','configureComposerMode','renderReplyTarget',
  'renderLaborResume','renderKickCounter','recordSearchQuery','renderLoadMore','openAIGuide626',
  'completedLabor','checklistMoney','openWeeklyAnswer','careQueueKey','setViewerRecordMode',
  'rememberImageMemory','persistLaborSession','viewReport628','reactionQuote','monthCanLeave'
];
function helperAliases(source){
  const out=new Map();
  if(/\\u(?:00[34567]|\{0*[34567])/.test(source))return out;
  const available=new Set(helpers),declared=new Set(),used=new Set();
  // Reject method shorthand, split declarations and spaced member access.
  for(const m of source.matchAll(/(?:\bfunction(?:\s{2,}|[\t\n]|\s*\*+\s*)|\.\s+)([a-zA-Z]\w*)\s*\(/g))available.delete(m[1]);
  for(const m of source.matchAll(/[$\u200c\u200d\p{ID_Continue}]+/gu)){
    const name=m[0];
    if(/^(?:_[a-zA-Z0-9]|[a-zA-Z]_)$/.test(name))used.add(name);
    if(!available.has(name))continue;
    if(source[m.index+name.length]!=='('){available.delete(name);continue;}
    if(source.endsWith('function ',m.index)){
      if(declared.has(name)||!source.endsWith('\n      function ',m.index))available.delete(name);
      declared.add(name);
    }else if(/^\([^()]*\)\s*\{/.test(source.slice(m.index+name.length,m.index+name.length+240)))available.delete(name);
  }
  const free=Array.from(letters+'0123456789',c=>'_'+c)
    .concat(Array.from(letters,c=>c+'_')).filter(x=>!used.has(x));
  for(const name of available)if(declared.has(name)&&out.size<free.length)out.set(name,free[out.size]);
  return out;
}
export function compactDomCalls(source){
  if(!source.trimStart().startsWith(scope.trimStart()))throw Error('Expected strict app scope');
  if(/\$(?:[a-zA-Z]{1,2}\b|\\u)|\\u(?:0024|\{0*24\})/.test(source))throw Error('Reserved DOM alias');
  // Pool plain quoted values only where the adjacent punctuation already
  // requires an expression. Leave keys, directives, API names and release
  // guards literal. Nothing here evaluates a string or retains a DOM node.
  if(/\$(?:[2-9]|[01](?:[\da-zA-Z]|\\u)|[a-zA-Z]\d)/.test(source))throw Error('Reserved id alias');
  const shared=sharedState(source),direct=helperAliases(source);
  const pattern=/(?<![.$\u200c\u200d\p{ID_Continue}])state(?=\.[A-Za-z])|(?<![$.\u200c\u200d\p{ID_Continue}])el\('([a-zA-Z][a-zA-Z0-9_-]*)'\)|'(?:[^'\\]|\\.)*'|"(?:[^"\\]|\\.)*"|(?<=[\w$)\]])\.([a-zA-Z][a-zA-Z0-9]*)(?![$\u200c\u200d\p{ID_Continue}]|\?\.)|(?<![.$\u200c\u200d\p{ID_Continue}])([a-zA-Z][a-zA-Z0-9]*)(?=\()/gu;
  const lines=source.split('\n'),counts=new Map(),values=new Map();
  const reserved=new Set(['call','MODE','logout','loading','#moodChoices .mood-btn']);
  function literal(token,line,i){
    if(token[0]!=="'"||line.endsWith('el(',i)||line.endsWith('callApi(',i))return;
    if(!'[(,=:!?+|&<>-'.includes(line[i-1])||!')],;.?+!=|&-'.includes(line[i+token.length]))return;
    const value=token.slice(1,-1);
    if(/^[A-Za-z0-9가-힣. #?!:_·…()-]+$/u.test(value)&&!/^api/i.test(value)&&!reserved.has(value))return value;
  }
  // The release object and the serialised HEIF worker are both evaluated
  // separately from the main IIFE. Keep their source independent of aliases.
  let end;
  const eligible=lines.map(line=>{
    if(/^\s*var RELEASE_INFO\s*=/.test(line))end=/^\s*};\s*$/;
    if(/^\s*async function decodeHeifBitmap\(/.test(line))end=/^\s*async function runHeifWorker\(/;
    // Only quoted slashes are safe. Opening regex, comment and division
    // tokens remain visible even when their bodies contain quote marks.
    // Keep the entire lines containing session exchange, sign-out and mood
    // scoping checks readable in the built file, including member accesses.
    const guard=/upgradedSession|oldSession|#moodChoices/.test(line);
    const ok=!guard&&!end&&(!/[\/\\]/.test(line)||
      !/['"\/\\]/.test(line.replace(/'(?:[^'\\]|\\.)*'|"(?:[^"\\]|\\.)*"/g,'')));
    if(end&&end.test(line))end=null;
    return ok;
  });
  if(end)throw Error('Unclosed standalone source');
  lines.forEach((line,i)=>{
    if(!eligible[i])return;
    for(const match of line.matchAll(pattern)){
      const value=match[1]||literal(match[0],line,match.index);
      if(value)counts.set(value,(counts.get(value)||0)+1);
    }
  });
  const aliases=propertyNames(source),free=freeValueNames(source);
  let constants='const '+properties.map(name=>aliases.get(name)+"='"+name+"'").join(',');
  for(const [value,n] of [...counts].sort((a,b)=>b[1]-a[1])){
    const alias=valueAlias(values.size+2,free);
    const entry=','+alias+"='"+value+"'";
    if((Buffer.byteLength(value)+2-alias.length)*n<=Buffer.byteLength(entry))continue;
    values.set(value,alias);constants+=entry;
  }
  const usedHelpers=new Set();
  const result=lines.map((line,i)=>{
    if(!eligible[i])return line;
    if(shared&&line==='      var state = {')return '      var $_,state = $_ = {';
    return line.replace(pattern,(token,id,name,call,at)=>{
      if(call){
        if(!direct.has(call)||line.endsWith('function ',at)||/\.\s*$/.test(line.slice(0,at)))return token;
        usedHelpers.add(call);
        return direct.get(call);
      }
      if(token==='state')return shared?'$_':token;
      if(id)return values.has(id)?'el('+values.get(id)+')':token;
      if(name)return aliases.has(name)?'['+aliases.get(name)+']':token;
      return values.get(literal(token,line,at))||token;
    });
  }).join('\n');
  if(usedHelpers.size)constants+=';const '+Array.from(usedHelpers,name=>direct.get(name)+'='+name).join(',');
  return result.replace("'use strict';",()=>"'use strict';"+constants+';');
}

const compactLines = source => source.split('\n').map(line => line.trimStart()).filter(Boolean).join('\n');

// Static markup only. Keep quoted content, metadata, ids and self-closing tags intact.
export function compactAttributes(html) {
  return html.replace(/<!--[\s\S]*?-->|<[a-zA-Z](?:[^"'<>]|"[^"]*"|'[^']*')*>/g, tag => {
    if (/^<(?:!|meta\b|link\b|details\b|input\b|textarea\b|select\b)|\/>$/.test(tag)) return tag;
    return tag.replace(/(\s[\w:-]+=)("[^"]*"|'[^']*')/g, (match, name, value) =>
      name.trim() !== 'id=' && /^"[a-zA-Z0-9_-]+"$/.test(value) ? name + value.slice(1,-1) : match
    );
  });
}

// Static CSS only. Look up earlier occurrences of each three-code-unit prefix.
// A literal uses eight bits (127 escapes one UTF-16 code unit). A copy uses
// a flag, three bits for log2(length - 2), its low bits, then the distance.
// Closer sources cost no more, so price each match length only once.
const widths=[7,11,15,18];
function distanceClass(d){return d<=128?0:d<=2048?1:d<=32768?2:3;}
export function styleMatches(body) {
  const size=body.length;
  if(size>=262144)throw new Error('Style dictionary is full');
  const previous=new Int32Array(size),seen=new Map();
  for(let i=0;i+3<=size;i++){
    const key=body.slice(i,i+3);
    previous[i]=seen.get(key)??-1;
    seen.set(key,i);
  }
  // Minimize the sum of the next token and the best remaining suffix.
  // Cap both the history walk and the copy length on repetitive input.
  const cost=new Uint32Array(size+1),lengths=new Uint16Array(size),distances=new Uint32Array(size);
  for(let i=size-1;i>=0;i--){
    cost[i]=cost[i+1]+(body.charCodeAt(i)<127?8:24);
    lengths[i]=1;
    let matched=2,depth=128;
    const limit=Math.min(257,size-i);
    for(let j=previous[i];j>=0&&matched<limit&&depth-- > 0;j=previous[j]){
      if(body[j+matched]!==body[i+matched])continue;
      let n=3;
      while(n<limit&&body[j+n]===body[i+n])n++;
      const fixed=1+3+2+widths[distanceClass(i-j)];
      while(matched<n){
        const k=++matched,bits=fixed+(31-Math.clz32(k-2))+cost[i+k];
        if(bits<cost[i]){cost[i]=bits;lengths[i]=k;distances[i]=i-j;}
      }
    }
  }
  return {lengths,distances};
}

function encodeStyles(body) {
  const {lengths,distances}=styleMatches(body);
  const bytes=[];
  let buffer=0,available=0;
  function put(value,width){
    buffer|=value<<available;
    available+=width;
    while(available>=8){bytes.push(buffer&255);buffer>>>=8;available-=8;}
  }
  for(let i=0;i<body.length;i+=lengths[i]){
    if(lengths[i]===1){
      const code=body.charCodeAt(i);
      put(Math.min(127,code)<<1,8);
      if(code>=127)put(code,16);
    }else{
      const n=lengths[i]-2,k=31-Math.clz32(n),d=distances[i],type=distanceClass(d);
      put(1|(k<<1),4);
      put(n-(1<<k),k);
      put(type,2);
      put(d-1,widths[type]);
    }
  }
  if(available)bytes.push(buffer);
  return pack85(bytes);
}

// Runs synchronously before the app. Only stylesheet text is restored, and
// neither literals nor references can escape into HTML or executable code.
function restoreStyles(s,d,widths,size,style){
  if(!/^[0-3]/.test(s)||(s.length-1)%5)throw Error("CSS");
  var data=new Uint8Array((s.length-1)/5*4),out=new Uint16Array(size);
  var i=1,p=0,b=0,left=0,at=0;
  while(i<s.length){
    var n=0;
    for(var j=0;j<5;j++){
      var v=d.indexOf(s.charAt(i++));
      if(v<0)throw Error("CSS");
      n=n*85+v;
    }
    if(n>4294967295)throw Error("CSS");
    data[p++]=n>>>24;data[p++]=n>>>16;data[p++]=n>>>8;data[p++]=n;
  }
  var end=p-Number(s[0]);
  p=0;
  function take(k){
    while(left<k){
      if(p>=end)throw Error("CSS");
      b|=data[p++]<<left;left+=8;
    }
    var x=b&((1<<k)-1);
    b>>>=k;left-=k;
    return x;
  }
  while(at<size){
    if(take(1)){
      var k=take(3),len=2+(1<<k)+take(k),distance=1+take(widths[take(2)]);
      if(distance>at||at+len>size)throw Error("CSS");
      for(var q=0;q<len;q++,at++)out[at]=out[at-distance];
    }else{
      var code=take(7);
      out[at++]=code===127?take(16):code;
    }
  }
  if(p!==end||b)throw Error("CSS");
  var t="";
  for(i=0;i<size;i+=8192)t+=String.fromCharCode.apply(null,out.subarray(i,i+8192));
  style.textContent+=t;
}

// Leave the login and hidden states available even without JavaScript.
export function packStyles(css) {
  const split=css.indexOf('\n.topbar{position:sticky');
  if(split<=0)throw new Error('Missing login style boundary');
  const prefix=css.slice(0,split),body=css.slice(split);
  const args=[encodeStyles(body),String.fromCharCode(...alphabet),widths,body.length].map(x=>JSON.stringify(x)).join(',');
  const restore=compactLines(restoreStyles.toString().replace(/\r\n/g,'\n'));
  return '<style>'+prefix+'</style><script data-css>('+restore+')('+args+',document.currentScript.previousElementSibling);</script>';
}

// Four bytes per five digits. Omit quotes, backslash and HTML/script delimiters.
const alphabet = Array.from({length:94},(_,i)=>i+33)
  .filter(n=>![34,36,38,39,47,60,62,92,96].includes(n));
export function pack85(bytes) {
  const packed = Buffer.alloc(Math.ceil(bytes.length / 4) * 5 + 1);
  packed[0] = 48 + (4 - bytes.length % 4) % 4;
  for(let i=0,k=1;i<bytes.length;i+=4,k+=5){
    let n=bytes[i]*16777216+(bytes[i+1]||0)*65536+(bytes[i+2]||0)*256+(bytes[i+3]||0);
    for(let j=4;j>=0;j--){packed[k+j]=alphabet[n%85];n=Math.floor(n/85);}
  }
  return packed.toString('ascii');
}

// HEIF only. 90^2 pairs hold 92 short codes and 4004 pairs of long codes.
// The low 12 bits determine the code width, so no bit is lost at the split.
const heifDigits=Array.from({length:95},(_,i)=>i+32)
  .filter(n=>![39,47,60,92,96].includes(n));
export function pack90(bytes) {
  const packed=Buffer.alloc(1+2*Math.ceil(bytes.length*8/12));
  let i=0,p=1,bits=0,held=0;
  while(i<bytes.length||held>0){
    while(i<bytes.length&&held<13){
      bits|=bytes[i++]<<held;
      held+=8;
    }
    const width=(bits&4095)<92?12:13;
    const value=bits&((1<<width)-1),code=value>=4096?value-92:value;
    packed[p++]=heifDigits[Math.floor(code/90)];
    packed[p++]=heifDigits[code%90];
    bits>>>=width;
    held-=width;
  }
  // The last word may contain up to eleven zero bits beyond the payload.
  packed[0]='0123456789AB'.charCodeAt(-held);
  return packed.toString('ascii',0,p);
}

// compact:false는 검사에서 기능 단위로 코드를 꺼낼 때 쓴다. 두 결과가 같은 코드인지는 verify-build.mjs가 확인한다.
export function buildPage({ compact = true } = {}) {
  const heif = pack90(readFileSync(resolve(root, 'src/vendor/libheif-1.23.7.js.gz')));
  let app = read('src/app.js').replace(/^      \/\/ @include (modules\/[a-z]+\.js)\n/gm, (_, file) => read('src/' + file));
  if (app.includes('// @include ')) throw new Error('Unresolved source module');
  app = packGuides(app, pack85, alphabet);
  let styles = read('src/styles.css') + '\n' + beanStyles() + '\n' + stickerStyles(), page = read('src/index.template.html');
  if (compact) {
    if (/<(pre|textarea)\b[^>]*>[^<]*\n/.test(page)) throw new Error('Preformatted HTML is not supported by the compact build.');
    app = compactScript(compactDomCalls(app)); styles = compactLines(styles); page = compactAttributes(compactLines(page));
  }
  return page
    .replace(/<style>[\s\S]*?<\/style>/, () => compact ? packStyles(styles) : '<style>' + styles + '</style>')
    .replace(/<script>[\s\S]*?<\/script>/, () => '<script>' + (compact ? '\n' : '') + app.trimEnd().replace('__LIBHEIF_GZIP__', () => heif) + '\n</script>');
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const output = buildPage();
  if (Buffer.byteLength(output) > 2_000_000) throw new Error('HTML exceeds the Android OTA limit');
  if (process.argv.includes('--check')) {
    if (read('index.html') !== output) throw new Error('index.html is stale. Run npm run build.');
    console.log('Generated HTML matches feature sources.');
  } else {
    writeFileSync(resolve(root, 'index.html'), output);
    console.log('Built self-contained index.html. ' + Buffer.byteLength(output) + ' bytes');
  }
}
