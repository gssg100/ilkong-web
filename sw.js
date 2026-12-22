/*
 * 일콩 기록 서비스워커 v6.7.1 (업데이트 기준일 2026-12-22 KST)
 * 화면(껍데기)을 기기에 저장해 인터넷이 없어도 앱이 열리게 한다.
 * 백그라운드 Web Push 알림 수신 및 탭 이동 지원.
 */
var CACHE = 'ilkong-shell-v6.7.1';
var CACHE_PREFIX = 'ilkong-shell-';
var SHELL = ['./', './index.html', './manifest.json', './icon-192.png', './icon-512.png', './apple-touch-icon.png'];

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

self.addEventListener('fetch', function (event) {
  var request = event.request;
  if (request.method !== 'GET') return;
  var url = new URL(request.url);
  // 서버 통신(브리지 및 Supabase)은 항상 네트워크로 — 오래된 데이터를 보여주지 않는다.
  if (url.origin !== self.location.origin) return;

  // 화면 진입은 네트워크 우선이다. 이전 서비스워커가 오래된 index.html을 계속
  // 제공하면 전환 플래그와 API 경로가 엇갈릴 수 있으므로, 연결된 상태에서는 항상
  // 최신 운영 코드를 받는다. 오프라인일 때만 마지막 정상 화면으로 되돌린다.
  if (request.mode === 'navigate' || /\/ilkong-web\/(?:index\.html)?$/.test(url.pathname)) {
    event.respondWith(
      fetch(request).then(function (response) {
        if (response && response.status === 200 && response.type === 'basic') {
          var copy = response.clone();
          var home = new URL('./', self.registration.scope);
          if (url.pathname === home.pathname || url.pathname === home.pathname + 'index.html') {
            caches.open(CACHE).then(function (cache) {
              return cache.put(new URL(url.pathname, home).href, copy);
            }).catch(function () {});
          }
        }
        if (response && response.status >= 500) throw new Error('Temporary server error');
        return response;
      }).catch(function () {
        // 쿼리 문자열·경로가 달라도 오프라인 기본 화면으로 복귀한다.
        return caches.match(request, { ignoreSearch: true }).then(function (cached) {
          if (cached) return cached;
          return caches.match(new URL('./index.html', self.registration.scope).href)
            .then(function (shell) { return shell || Response.error(); });
        });
      })
    );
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
