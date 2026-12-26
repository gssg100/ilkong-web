// SW 로직을 실제 소스에서 VM에 로드해 설치/캐시 범위/오프라인 홈을 검증한다.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const source = readFileSync(new URL('../sw.js', import.meta.url), 'utf8');
const activeCache = source.match(/var CACHE = '([^']+)'/)?.[1];
assert.ok(activeCache && activeCache.startsWith('ilkong-shell-v'), 'service worker cache version missing');
const listeners = {};
const calls = [];
let failInstall = false;
let offline = false;
const scope = 'https://gssg100.github.io/ilkong-web/';
const activeVersion = activeCache.slice('ilkong-shell-v'.length);
const cacheResponse = { from: 'offline-shell', headers: new Headers({'X-Ilkong-Release':activeVersion}) };
let saved = cacheResponse;
const screen = version => ({ status: 200, type: 'basic', redirected: false, version,
  clone() { return { text: async () => version ? `<html><head><meta name="ilkong-release-version" content="${version}"></head><body></body></html>` : '<h1>Wi-Fi login</h1>' }; } });
let network = async () => screen('9.9.9');
const runtime = {
  URL,
  Promise,
  Request: class { constructor(url) { this.url = new URL(url, scope).href; } },
  setTimeout: (fn, ms) => setTimeout(fn, ms / 100),
  clearTimeout,
  Response: class { constructor(body, init) { this.body = body; this.status = init.status; this.headers = new Headers(init.headers); } },
  self: {
    location: { origin: new URL(scope).origin },
    registration: { scope },
    addEventListener: (name, callback) => { listeners[name] = callback; },
    skipWaiting: () => { calls.push('skipWaiting'); },
    clients: { claim: () => { calls.push('claim'); } },
  },
  caches: {
    open: async () => ({
      async add(request) {
        calls.push(`add:${request.url}`);
        if (failInstall && request.url.endsWith('icon-192.png')) throw new Error('offline asset missing');
      },
      async put(key, value) { calls.push(`put:${key}`); if (key === scope + 'index.html') saved = value; },
      async match(key) { return key === scope + 'index.html' ? saved : undefined; },
    }),
    keys: async () => ['other-app-cache', 'ilkong-shell-v4.8.7', 'ilkong-shell-v4.8.8', activeCache],
    async delete(key) { calls.push(`delete:${key}`); },
    async match(request) {
      const value = typeof request === 'string' ? request : request.url;
      calls.push(`match:${value}`);
      return value === scope + 'index.html' ? cacheResponse : undefined;
    },
  },
  fetch: async request => {
    if (offline) throw new Error('network unavailable');
    if (request instanceof runtime.Request) return screen(activeVersion);
    return network();
  },
};
vm.runInNewContext(source, runtime);
assert.deepEqual(Object.keys(listeners).sort(), ['activate', 'fetch', 'install', 'notificationclick', 'push']);

let job;
failInstall = true;
listeners.install({ waitUntil(promise) { job = promise; } });
await assert.rejects(job, /offline asset missing/);
assert.ok(!calls.includes('skipWaiting'), 'broken offline shell must not activate');
failInstall = false;
calls.length = 0;
listeners.install({ waitUntil(promise) { job = promise; } });
await job;
assert.ok(calls.includes('skipWaiting'), 'complete offline shell may activate');

calls.length = 0;
listeners.activate({ waitUntil(promise) { job = promise; } });
await job;
assert.ok(calls.includes('delete:ilkong-shell-v4.8.7'));
assert.ok(!calls.includes('delete:other-app-cache'), 'SW must not remove another app cache');
assert.ok(!calls.includes(`delete:${activeCache}`));

offline = true;
saved = cacheResponse;
const request = { method: 'GET', url: scope + '?updated=' + activeCache.slice('ilkong-shell-v'.length), mode: 'navigate' };
const waits = [];
const settled = async () => { for (let i = 0; i < waits.length; i++) await waits[i]; };
const open = url => { listeners.fetch({ request: { method: 'GET', url, mode: 'navigate' }, respondWith(promise) { job = promise; }, waitUntil(promise) { waits.push(promise); } }); return job; };
assert.equal(await open(request.url), cacheResponse, 'deep-link navigation should find cached offline shell');

// Root and index.html share one saved screen; either address refreshes both.
offline = false;
for (const [from, other] of [['', 'index.html'], ['index.html', '']]) {
  saved = cacheResponse; offline = false;
  assert.equal((await open(scope + from)).version, '9.9.9'); await settled();
  offline = true;
  assert.match((await open(scope + other)).body, /content="9\.9\.9"/, 'both addresses must open the same version');
}
// A login page from public Wi-Fi or an error must never replace the saved screen.
offline = false; saved = cacheResponse;
network = async () => screen(''); await open(scope); await settled(); assert.equal(saved, cacheResponse);
network = async () => ({ status: 503 }); assert.equal(await open(scope), cacheResponse);
// Connected but unanswered: open the saved screen, keep the late screen for next time and tell the page.
const told = []; runtime.self.clients.matchAll = async () => [{ url:scope, postMessage: data => told.push(data) }];
let answer; network = () => new Promise(resolve => { answer = resolve; });
const began = Date.now(); assert.equal(await open(scope), cacheResponse); assert.ok(Date.now() - began < 300);
answer(screen('9.9.8')); await settled(); assert.match(saved.body, /9\.9\.8/);
assert.deepEqual(told.map(data => [data.kind, data.version]), [['ilkong-shell', '9.9.8']]);
// First run without a saved screen: explain and offer a retry instead of a browser error.
saved = undefined; network = async () => { throw new Error('offline'); };
const first = await open(scope); assert.equal(first.status, 503); assert.match(first.body, /다시 열기/);
saved = cacheResponse; network = async () => screen('9.9.9');

// Exercise notification clicks against the actual worker. In particular, './'
// must resolve inside the app even when no existing window can hide a bad URL.
async function clickNotification(url, windows = [], dataPresent = true) {
  const actions = [];
  runtime.self.clients.matchAll = async (options) => {
    assert.equal(options.type, 'window');
    assert.equal(options.includeUncontrolled, true);
    return windows.map((window) => ({
      url: window,
      async focus() { actions.push(['focus', window]); },
      async navigate(target) { actions.push(['navigate', target]); },
    }));
  };
  runtime.self.clients.openWindow = async (target) => { actions.push(['open', target]); };
  let clickJob;
  listeners.notificationclick({
    notification: {
      ...(dataPresent ? { data: { url } } : {}),
      close() { actions.push(['close']); },
    },
    waitUntil(promise) { clickJob = promise; },
  });
  assert.ok(clickJob, 'notification navigation must extend the event lifetime');
  await clickJob;
  assert.deepEqual(actions[0], ['close']);
  return actions.slice(1);
}

assert.deepEqual(await clickNotification('./'), [['open', scope]], 'closed app must open its folder, never the GitHub user root');
assert.deepEqual(await clickNotification(undefined, [], false), [['open', scope]], 'old notifications without data must open the app');
assert.deepEqual(await clickNotification('?from=notification#record'), [['open', scope + '?from=notification#record']]);
assert.deepEqual(await clickNotification('./', [scope]), [['focus', scope]], 'an existing app window should be reused');
assert.deepEqual(await clickNotification('./', [scope + '?old=1']), [['focus', scope + '?old=1'], ['navigate', scope]]);
assert.deepEqual(await clickNotification('./', ['https://gssg100.github.io/']), [['open', scope]], 'another GitHub Pages window must not be focused');
for (const outside of [
  '../',
  '/',
  'https://example.com/',
  '//example.com/ilkong-web/',
  'https://gssg100.github.io/another-app/',
  'https://gssg100.github.io/ilkong-web-lookalike/',
]) {
  assert.deepEqual(await clickNotification(outside), [['open', scope]], `outside target must fall back to app scope: ${outside}`);
}
assert.deepEqual(await clickNotification('./', ['https://gssg100.github.io/another-app/', scope]), [['focus', scope]]);

// A transient HTTP failure must not replace a working offline application.
runtime.fetch=async()=>({status:503});
assert.equal(await open(request.url),cacheResponse);

// Reuse a live editor without a page navigation when the app acknowledges a link.
runtime.URLSearchParams=URLSearchParams;
runtime.setTimeout=setTimeout;
runtime.clearTimeout=clearTimeout;
runtime.MessageChannel=class {
  constructor(){
    this.port1={close(){}};
    this.port2={postMessage:value=>this.port1.onmessage({data:value})};
  }
};
const routed=[];
runtime.self.clients.matchAll=async()=>[{
  url:scope,focus:async()=>routed.push('focus'),
  navigate:async()=>assert.fail('must not reload the open editor'),
  postMessage(data,ports){
    routed.push(data.kind,data.postId,data.commentId);
    ports[0].postMessage('ok');
  }
}];
listeners.notificationclick({
  notification:{data:{url:'./#conversation=demo&comment=reply2'},close(){}},
  waitUntil(promise){job=promise;}
});
await job;
assert.deepEqual(routed,['focus','ilkong-conversation','demo','reply2']);

console.log('[sw-check] passed: incomplete-install rejection, owned caches only, offline and unanswered navigation fallback, one saved screen for both addresses, notification scope and window reuse, live conversation routing and HTTP fallback');
