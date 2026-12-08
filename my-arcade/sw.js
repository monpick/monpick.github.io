/* MY ARCADE — service worker
   네트워크 우선 + 캐시 폴백. 새 배포는 버전이 바뀌면 이전 캐시를 지우고
   곧바로 새 파일을 받아 쓴다 (index.html의 ?v= 쿼리와 함께 동작). */
var V = 'arcade-v20261209d';
var CORE = [
  './',
  './index.html',
  './manifest.webmanifest',
  './css/style.css',
  './js/assets.js',
  './js/art.js',
  './js/audio.js',
  './js/ads.js',
  './js/store.js',
  './js/input.js',
  './js/ui.js',
  './js/core.js',
  './js/data.js',
  './assets/art/manifest.json'
];

self.addEventListener('install', function (e) {
  e.waitUntil(
    caches.open(V).then(function (c) {
      return Promise.all(CORE.map(function (u) {
        return c.add(new Request(u, { cache: 'reload' })).catch(function () { });
      }));
    }).then(function () { return self.skipWaiting(); })
  );
});

self.addEventListener('activate', function (e) {
  e.waitUntil(
    caches.keys().then(function (keys) {
      return Promise.all(keys.map(function (k) { return k === V ? null : caches.delete(k); }));
    }).then(function () { return self.clients.claim(); })
  );
});

self.addEventListener('fetch', function (e) {
  var req = e.request;
  if (req.method !== 'GET') return;
  var url;
  try { url = new URL(req.url); } catch (err) { return; }
  if (url.origin !== self.location.origin) return;
  e.respondWith(
    fetch(req).then(function (res) {
      if (res && res.status === 200 && res.type === 'basic') {
        var copy = res.clone();
        caches.open(V).then(function (c) { c.put(req, copy); }).catch(function () { });
      }
      return res;
    }).catch(function () {
      return caches.match(req, { ignoreSearch: true }).then(function (hit) {
        return hit || caches.match('./index.html');
      });
    })
  );
});
