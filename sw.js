const CACHE = 'ga-store-v18';
const IMG_CACHE = 'ga-img-v1';
const SHELL = ['/', '/js/app.js', '/js/admin-inline.js', '/js/config.js', '/manifest.json', '/icon-192x192.png', '/logo.jpg', '/logo-mark.png'];
const MAX_IMGS = 90;

self.addEventListener('install', e => {
  // لو ملف واحد فشل ما نفشلش التثبيت كله
  e.waitUntil(caches.open(CACHE).then(c => Promise.all(SHELL.map(u => c.add(u).catch(() => {})))));
  self.skipWaiting();
});

self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys().then(keys => Promise.all(keys.filter(k => k !== CACHE && k !== IMG_CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

// صور المنتجات (أسماؤها فريدة وما بتتغيرش): من الكاش فوراً، ولو مش موجودة بتتحمّل وتتخزّن
async function imageCacheFirst(req) {
  try {
    const cache = await caches.open(IMG_CACHE);
    const hit = await cache.match(req.url);
    if (hit) return hit;
    const res = await fetch(req.url, { mode: 'cors', credentials: 'omit' });
    if (res.ok) {
      cache.put(req.url, res.clone()).then(async () => {
        const keys = await cache.keys();
        if (keys.length > MAX_IMGS) await Promise.all(keys.slice(0, keys.length - MAX_IMGS).map(k => cache.delete(k)));
      }).catch(() => {});
    }
    return res;
  } catch { return fetch(req); }
}

// ملف الـ CSS اسمه فيه نسخة (?v=hash) فمن الكاش فوراً
async function cacheFirst(req) {
  const cache = await caches.open(CACHE);
  const hit = await cache.match(req);
  if (hit) return hit;
  const res = await fetch(req);
  if (res && res.ok) cache.put(req, res.clone());
  return res;
}

self.addEventListener('fetch', e => {
  const req = e.request;
  const url = new URL(req.url);
  if (req.method !== 'GET') return;
  if (url.origin === location.origin && url.pathname.startsWith('/lookbook')) return;   // اللوك بوك تطبيق منفصل: الشبكة مباشرة من غير كاش المتجر

  if (url.hostname.endsWith('supabase.co')) {
    // بيانات Supabase الحيّة (API / auth) ما بتتخزّنش؛ بس صور التخزين العامة بتتخزّن
    if (url.pathname.startsWith('/storage/v1/object/public/') && req.destination === 'image') e.respondWith(imageCacheFirst(req));
    return;
  }
  if (url.origin === location.origin && url.pathname === '/tw.css') { e.respondWith(cacheFirst(req).catch(() => fetch(req))); return; }

  // الباقي: الشبكة أولاً (عشان التحديثات توصل فوراً) ثم الكاش كاحتياطي للأوفلاين
  e.respondWith(
    fetch(req).then(res => {
      if (res && res.ok && url.origin === location.origin) { const copy = res.clone(); caches.open(CACHE).then(c => c.put(req, copy)); }
      return res;
    }).catch(() => caches.match(req).then(r => r || (req.mode === 'navigate' ? caches.match('/') : undefined)))
  );
});
