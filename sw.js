/* 디테일링 셀프세차 타이머 — 오프라인 캐시
   앱을 고칠 때마다 CACHE 버전 숫자를 올려야 사용자 기기에 새 버전이 반영됩니다. */
var CACHE = 'dst-v20';
var CORE = ['./', './index.html', './manifest.webmanifest', './icons/icon-192.png', './icons/icon-512.png',
  './cars/lv01.webp', './cars/lv02.webp', './cars/lv03.webp', './cars/lv04.webp', './cars/lv05.webp', './cars/lv06.webp', './cars/lv07.webp', './cars/lv08.webp', './cars/lv09.webp', './cars/lv10.webp', './cars/lv11.webp', './cars/lv12.webp'];

self.addEventListener('install', function (e) {
  e.waitUntil(caches.open(CACHE).then(function (c) { return c.addAll(CORE); }).then(function () { return self.skipWaiting(); }));
});

self.addEventListener('activate', function (e) {
  e.waitUntil(caches.keys().then(function (keys) {
    return Promise.all(keys.filter(function (k) { return k !== CACHE; }).map(function (k) { return caches.delete(k); }));
  }).then(function () { return self.clients.claim(); }));
});

self.addEventListener('fetch', function (e) {
  var req = e.request;
  if (req.method !== 'GET') return;
  var url = new URL(req.url);

  /* 앱 화면: 네트워크 우선(새 버전 반영) → 실패 시 캐시 (세차장 신호 약할 때) */
  if (req.mode === 'navigate') {
    /* 개인정보처리방침 등 다른 페이지가 앱 화면(index.html) 캐시를 덮어쓰지 않도록 구분 */
    var isApp = /\/(index\.html)?$/.test(url.pathname);
    var key = isApp ? './index.html' : req;
    e.respondWith(fetch(req).then(function (res) {
      if (res && res.ok) { var copy = res.clone(); caches.open(CACHE).then(function (c) { c.put(key, copy); }); }
      return res;
    }).catch(function () {
      return caches.match(key).then(function (hit) { return hit || caches.match('./index.html'); });
    }));
    return;
  }

  /* 버전 정보: 항상 네트워크에서 확인 (캐시 저장 안 함) */
  if (url.origin === self.location.origin && /version\.json$/.test(url.pathname)) {
    e.respondWith(fetch(req, { cache: 'no-store' }).catch(function () { return new Response('{}', { headers: { 'Content-Type': 'application/json' } }); }));
    return;
  }

  /* 제품 카탈로그: 네트워크 우선(최신 목록) → 실패 시 캐시 */
  if (url.origin === self.location.origin && /catalog\.json$/.test(url.pathname)) {
    e.respondWith(fetch(req).then(function (res) {
      if (res && res.ok) { var copy = res.clone(); caches.open(CACHE).then(function (c) { c.put(req, copy); }); }
      return res;
    }).catch(function () { return caches.match(req); }));
    return;
  }

  /* 같은 출처 파일·웹 글꼴: 캐시 우선, 백그라운드 갱신 */
  var sameOrigin = url.origin === self.location.origin;
  var isFont = /fonts\.(googleapis|gstatic)\.com$/.test(url.hostname);
  if (sameOrigin || isFont) {
    e.respondWith(caches.match(req).then(function (hit) {
      var net = fetch(req).then(function (res) {
        if (res && (res.ok || res.type === 'opaque')) { var copy = res.clone(); caches.open(CACHE).then(function (c) { c.put(req, copy); }); }
        return res;
      }).catch(function () { return hit; });
      return hit || net;
    }));
  }
  /* 그 외 외부 링크(지도·쇼핑몰)는 브라우저 기본 동작 */
});

/* 워치·알림: 알림 버튼(완료/일시정지)을 앱 화면에 전달 */
self.addEventListener('notificationclick', function (e) {
  var act = e.action || 'open';
  /* 버튼을 눌렀을 때는 알림을 닫지 않음 → 앱이 같은 알림을 다음 단계 내용으로 바로 갱신 */
  if (act !== 'done' && act !== 'pause') e.notification.close();
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(function (list) {
    if (act === 'done' || act === 'pause') {
      list.forEach(function (c) { c.postMessage({ type: 'dt-noti', action: act }); });
      if (list.length) return;
      e.notification.close();
    }
    for (var i = 0; i < list.length; i++) { if ('focus' in list[i]) return list[i].focus(); }
    if (self.clients.openWindow) return self.clients.openWindow('./');
  }));
});
