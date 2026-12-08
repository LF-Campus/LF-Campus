const SHELL_CACHE = 'ec-app-shell-v5';
const SHELL_FILES = [
  './index.html',
  './manifest.webmanifest',
  './connexion.html',
  './inscription.html',
  './accueil.html',
  './ressources.html',
  './favoris.html',
  './telechargements.html',
  './profil.html',
  './epreuve.html',
  './admin.html',
  './css/style.css',
  './css/style.css?v=12',
  './js/config.js?v=1',
  './js/data.js?v=6',
  './js/ui.js?v=11',
  './js/pages.js?v=10',
  './js/theme-init.js',
  './js/landing-loader.js',
  './assets/img/logo.svg',
  './assets/img/icon-192.png',
  './assets/img/icon-512.png',
  './assets/img/apple-touch-icon.png'
];

self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(SHELL_CACHE)
      .then(cache => cache.addAll(SHELL_FILES))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const names = await caches.keys();
    await Promise.all(names
      .filter(name => name.startsWith('ec-app-shell-') && name !== SHELL_CACHE)
      .map(name => caches.delete(name)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', event => {
  const request = event.request;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== self.location.origin) return;

  if (request.mode === 'navigate') {
    event.respondWith((async () => {
      try {
        const response = await fetch(request);
        if (response.ok) {
          const cache = await caches.open(SHELL_CACHE);
          await cache.put(request, response.clone());
        }
        return response;
      } catch {
        const cache = await caches.open(SHELL_CACHE);
        return await cache.match(request) || await cache.match('./telechargements.html');
      }
    })());
  } else if (['script', 'style', 'image', 'manifest'].includes(request.destination)) {
    event.respondWith((async () => {
      const cache = await caches.open(SHELL_CACHE);
      return await cache.match(request) || fetch(request);
    })());
  }
});
