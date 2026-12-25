/*
 * 일콩 기록 서비스워커 v6.12.0 (업데이트 기준일 2026-12-25 KST)
 * 화면(껍데기)을 기기에 저장해 인터넷이 없어도 앱이 열리게 한다.
 * 백그라운드 Web Push 알림 수신 및 탭 이동 지원.
 */
var CACHE = 'ilkong-shell-v6.12.0';
var CACHE_PREFIX = 'ilkong-shell-';
var SHELL = ['./index.html', './manifest.json', './icon-192.png', './icon-512.png', './apple-touch-icon.png'];

self.addEventListener('install', function (event) {
  event.waitUntil(
    caches.open(CACHE).then(function (cache) {
      // 오프라인 화면이 불완전한 상태로 새 SW가 활성화되면 예전 정상
      // 셸마저 잃을 수 있다. 필수 자산 하나라도 실패하면 설치를 거부한다.
      return Promise.all(SHELL.map(function (url) {
        return cache.add(new Request(url, { cache: 'reload' }));
      }));
    }).then(function () { return self.skipWaiting(); })
  );
});

self.addEventListener('activate', function (event) {
  event.waitUntil(
    caches.keys().then(function (keys) {
      return Promise.all(keys.map(function (key) {
        // 같은 origin의 다른 앱 캐시에는 손대지 않는다.
        return key !== CACHE && key.indexOf(CACHE_PREFIX) === 0 ? caches.delete(key) : null;
      }));
    }).then(function () { return self.clients.claim(); })
  );
});

// 루트('./')와 index.html은 같은 화면이다. 저장본도 하나만 두어 버전이 엇갈리지 않게 한다.
function shellUrl() { return new URL('./index.html', self.registration.scope).href; }
function savedScreen() {
  return caches.open(CACHE).then(function (cache) { return cache.match(shellUrl()); }).catch(function () {});
}
function retryScreen() {
  return new Response('<!doctype html><html lang="ko"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>일콩 기록</title><body style="margin:0;min-height:100vh;display:grid;place-items:center;background:#f5efe6;color:#332d27;font-family:system-ui,sans-serif;text-align:center"><main style="padding:32px"><h1 style="font-size:20px">화면을 불러오지 못했어</h1><p>이 기기에 저장된 화면이 아직 없어. 연결을 확인하고 다시 열어 줘.</p><button onclick="location.reload()" style="min-height:48px;padding:0 24px;border:0;border-radius:24px;background:#55684e;color:#fff;font:inherit">다시 열기</button></main></body></html>',
    { status: 503, headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' } });
}
// 정상 화면만 저장한다. 오류 페이지나 중간 안내 페이지가 저장본을 덮으면 오프라인에서 앱을 열 수 없다.
function keepScreen(response) {
  var copy = response.clone();
  return copy.text().then(function (html) {
    var version = (html.match(/<meta name="ilkong-release-version" content="([^"]+)"/) || [])[1];
    if (!version) return '';
    return caches.open(CACHE).then(function (cache) {
      return cache.put(shellUrl(), new Response(html, { status: 200, headers: { 'Content-Type': 'text/html; charset=utf-8' } }));
    }).then(function () { return version; });
  }).catch(function () { return ''; });
}
function openScreen(event, request, url) {
  var home = new URL('./', self.registration.scope).pathname;
  var isHome = url.pathname === home || url.pathname === home + 'index.html';
  var late = false;
  var network = fetch(request).then(function (response) {
    if (!response || response.status >= 500) throw new Error('Temporary server error');
    if (isHome && response.status === 200 && response.type === 'basic' && !response.redirected) {
      event.waitUntil(keepScreen(response).then(function (version) {
        if (!late || !version) return;
        return self.clients.matchAll({ type: 'window' }).then(function (windows) {
          windows.forEach(function (client) { client.postMessage({ kind: 'ilkong-shell', version: version }); });
        });
      }));
    }
    return response;
  });
  var settled = network.then(function (response) { return response; }, function () { return null; });
  event.waitUntil(settled);
  function wait(ms) { return new Promise(function (resolve) { setTimeout(function () { resolve('late'); }, ms); }); }
  return savedScreen().then(function (saved) {
    // 저장본이 없으면 더 기다린 뒤 다시 열기 안내를 보인다. 갱신 화면은 스스로 시간을 재므로 조금 더 기다린다.
    return Promise.race([settled, wait(saved ? (isHome ? 3000 : 8000) : 20000)]).then(function (result) {
      if (result && result !== 'late') return result;
      late = true;
      return saved || retryScreen();
    });
  });
}

self.addEventListener('fetch', function (event) {
  var request = event.request;
  if (request.method !== 'GET') return;
  var url = new URL(request.url);
  // 서버 통신(브리지 및 Supabase)은 항상 네트워크로 — 오래된 데이터를 보여주지 않는다.
  if (url.origin !== self.location.origin) return;

  // 화면 진입은 네트워크 우선이다. 3초 안에 답이 없으면 저장된 정상 화면을 먼저 열고,
  // 늦게 도착한 새 화면은 저장해 두었다가 다음 실행에 쓴다.
  if (request.mode === 'navigate' || /\/ilkong-web\/(?:index\.html)?$/.test(url.pathname)) {
    event.respondWith(openScreen(event, request, url));
    return;
  }

  // 정적 아이콘 등 나머지 화면 자산은 캐시 우선으로 빠르게 연다.
  event.respondWith(
    caches.match(request, { ignoreSearch: true }).then(function (cached) {
      var network = fetch(request).then(function (response) {
        if (response && response.status === 200 && response.type === 'basic') {
          var copy = response.clone();
          caches.open(CACHE).then(function (cache) { cache.put(request, copy); }).catch(function () {});
        }
        return response;
      }).catch(function () { return cached; });
      return cached || network;
    })
  );
});

/*
 * Web Push 백그라운드 수신
 * 앱이 닫혀 있거나 화면이 꺼져 있어도 시스템 알림 배너를 띄운다.
 */
self.addEventListener('push', function (event) {
  var data = {};
  if (event.data) {
    try {
      data = event.data.json();
    } catch (parseError) {
      data = { title: '일콩 기록 🔔', body: event.data.text() };
    }
  }
  var title = data.title || '일콩 기록 🔔';
  var options = {
    body: data.body || '새로운 소식이 도착했어.',
    icon: './icon-192.png',
    badge: './icon-192.png',
    tag: data.tag || ('ilkong-push-' + Date.now()),
    data: {
      url: data.url || './'
    },
    renotify: true
  };
  event.waitUntil(self.registration.showNotification(title, options));
});

/*
 * 알림 터치 시 앱 열기 / 포커스
 */
self.addEventListener('notificationclick', function (event) {
  event.notification.close();
  // 기준은 사이트 루트(gssg100.github.io)가 아니라 앱 폴더(/ilkong-web/)다.
  // 루트 기준으로 './'를 풀면 깃허브 사용자 페이지로 빠져나가므로 scope를 쓴다.
  var scope = (self.registration && self.registration.scope) || self.location.href;
  var targetUrl = (event.notification.data && event.notification.data.url) || './';
  var targetAbsolute = scope;
  try { targetAbsolute = new URL(targetUrl, scope).href; } catch (ignore) {}
  // 서버가 보낸 주소라도 앱 밖으로는 절대 나가지 않는다.
  if (targetAbsolute.indexOf(scope) !== 0) targetAbsolute = scope;

  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(function (clientList) {
      for (var i = 0; i < clientList.length; i++) {
        var client = clientList[i];
        if (client.url && client.url.indexOf(scope) === 0 && 'focus' in client) {
          var hash = new URL(targetAbsolute).hash;
          if (hash && typeof MessageChannel !== 'undefined' && 'postMessage' in client) {
            var params = new URLSearchParams(hash.slice(1));
            var postId = hash.indexOf('#post-') === 0 ? hash.slice(6) : params.get('conversation');
            if (postId) {
              return Promise.resolve(client.focus()).then(function () {
                return new Promise(function (resolve) {
                  var channel = new MessageChannel();
                  var timer = setTimeout(function () {
                    channel.port1.close();
                    resolve(self.clients.openWindow ? self.clients.openWindow(targetAbsolute) : undefined);
                  }, 1500);
                  channel.port1.onmessage = function () {
                    clearTimeout(timer);
                    channel.port1.close();
                    resolve();
                  };
                  client.postMessage({kind:'ilkong-conversation', postId:postId, commentId:params.get('comment') || ''}, [channel.port2]);
                });
              });
            }
          }
          return Promise.resolve(client.focus()).then(function () {
            if ('navigate' in client && client.url !== targetAbsolute) return client.navigate(targetAbsolute);
          });
        }
      }
      if (self.clients.openWindow) {
        return self.clients.openWindow(targetAbsolute);
      }
    })
  );
});
