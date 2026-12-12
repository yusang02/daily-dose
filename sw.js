const VERSION = 'v4';
const CACHE = `daily-dose-${VERSION}`;
const ASSETS = [
  './',
  './css/app.css',
  './css/tokens.css',
  './fonts/PretendardVariable.woff2',
  './icons/icon-180.png',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './index.html',
  './js/app.js',
  './js/backup.js',
  './js/config.js',
  './js/csv.js',
  './js/db.js',
  './js/deck.js',
  './js/dose.js',
  './js/html.js',
  './js/router.js',
  './js/screens/card.js',
  './js/screens/common.js',
  './js/screens/decks.js',
  './js/screens/icons.js',
  './js/screens/onboarding.js',
  './js/screens/quiz.js',
  './js/screens/settings.js',
  './js/screens/study.js',
  './js/store.js',
  './js/tts.js',
  './manifest.webmanifest',
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(ASSETS.map((u) => new Request(u, { cache: 'reload' })))));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(
    keys.filter((k) => k.startsWith('daily-dose-') && k !== CACHE).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  const url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== location.origin || url.pathname.includes('/decks/')) return;
  e.respondWith(caches.open(CACHE).then((c) => c.match(req.mode === 'navigate' ? './index.html' : req, { ignoreSearch: true }))
    .then((hit) => hit || fetch(req)));
});

self.addEventListener('message', (e) => {
  if (e.data === 'skipWaiting') self.skipWaiting();
  else if (e.data === 'version') e.source.postMessage({ version: VERSION });
});
