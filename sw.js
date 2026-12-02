// sw.js — Service worker: permite instalar la app y abrirla sin conexión.
// Estrategia "red primero": siempre se intenta la versión más reciente y la copia
// guardada solo se usa si no hay conexión, así una actualización nunca queda atrás.

const CACHE_NAME = 'finper-v1';

const APP_SHELL = [
  './',
  'index.html',
  'styles.css',
  'manifest.webmanifest',
  'icons/icon-192.png',
  'icons/icon-512.png',
  'icons/icon-maskable-512.png',
  'icons/apple-touch-icon.png',
  'js/store.js',
  'js/ui.js',
  'js/auth.js',
  'js/dashboard.js',
  'js/table.js',
  'js/search.js',
  'js/editor.js',
  'js/importer.js',
  'js/archivo.js',
  'js/recurrentes.js',
  'js/sync.js',
  'js/app.js',
];

// Librerías y fuentes externas que la app necesita para arrancar.
// Supabase (datos y sesión) no está aquí: siempre va directo a la red.
const CDN_HOSTS = ['cdn.jsdelivr.net', 'fonts.googleapis.com', 'fonts.gstatic.com'];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then(cache => cache.addAll(APP_SHELL))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then(names => Promise.all(names.filter(name => name !== CACHE_NAME).map(name => caches.delete(name))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  const isOwnFile = url.origin === self.location.origin;
  if (!isOwnFile && !CDN_HOSTS.includes(url.hostname)) return;

  event.respondWith(networkFirst(request));
});

async function networkFirst(request) {
  const cache = await caches.open(CACHE_NAME);
  try {
    const response = await fetch(request);
    if (response.ok || response.type === 'opaque') cache.put(request, response.clone());
    return response;
  } catch (err) {
    const cached = await cache.match(request);
    if (cached) return cached;
    if (request.mode === 'navigate') {
      const shell = await cache.match('index.html');
      if (shell) return shell;
    }
    throw err;
  }
}
