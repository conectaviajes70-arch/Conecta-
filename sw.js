/* ============================================================
   CONECTA — Service Worker
   Caché offline + notificaciones push / message / notificationclick
   ============================================================ */

const CACHE_NAME = 'conecta-v1.3.0';
const ASSETS = [
  './',
  './index.html',
  './css/styles.css',
  './js/config.js',
  './js/api.js',
  './js/mapbox.js',
  './js/tablet.js',
  './js/usuario.js',
  './js/conductor.js',
  './js/validacion.js',
  './js/app.js',
  './manifest.json'
];

/* ---------- Install ---------- */
self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then((cache) => cache.addAll(ASSETS))
      .then(() => self.skipWaiting())
  );
});

/* ---------- Activate ---------- */
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k))
      )
    ).then(() => self.clients.claim())
  );
});

/* ---------- Fetch (network-first for API, cache-first for assets) ---------- */
self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url);

  // No cachear llamadas a Google Apps Script ni Mapbox
  if (
    url.hostname.includes('script.google.com') ||
    url.hostname.includes('googleapis.com') ||
    url.hostname.includes('mapbox.com') ||
    url.hostname.includes('api.mapbox.com')
  ) {
    return; // network only
  }

  event.respondWith(
    caches.match(event.request).then((cached) => {
      const fetched = fetch(event.request)
        .then((response) => {
          if (response && response.status === 200 && event.request.method === 'GET') {
            const clone = response.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(event.request, clone));
          }
          return response;
        })
        .catch(() => cached);
      return cached || fetched;
    })
  );
});

/* ---------- Push (si se usa en el futuro con backend real) ---------- */
self.addEventListener('push', (event) => {
  let data = { title: 'Conecta', body: 'Nueva notificación', url: './?rol=conductor' };
  try {
    if (event.data) data = { ...data, ...event.data.json() };
  } catch (_) {}

  event.waitUntil(
    self.registration.showNotification(data.title, {
      body: data.body,
      icon: './icons/icon-192.png',
      badge: './icons/icon-192.png',
      vibrate: [200, 100, 200, 100, 200],
      tag: data.tag || 'conecta-trip',
      renotify: true,
      data: { url: data.url || './?rol=conductor' },
      actions: [
        { action: 'open', title: 'Ver viaje' },
        { action: 'dismiss', title: 'Cerrar' }
      ]
    })
  );
});

/* ---------- Message (desde la app: showNotification) ---------- */
self.addEventListener('message', (event) => {
  if (!event.data || event.data.type !== 'SHOW_NOTIFICATION') return;

  const { title, body, url, tag } = event.data.payload || {};
  event.waitUntil(
    self.registration.showNotification(title || 'Conecta', {
      body: body || 'Nueva solicitud de viaje',
      icon: './icons/icon-192.png',
      badge: './icons/icon-192.png',
      vibrate: [200, 100, 200, 100, 200],
      tag: tag || 'conecta-trip-' + Date.now(),
      renotify: true,
      requireInteraction: true,
      data: { url: url || './?rol=conductor' },
      actions: [
        { action: 'open', title: 'Abrir bandeja' },
        { action: 'dismiss', title: 'Cerrar' }
      ]
    })
  );
});

/* ---------- Notification click ---------- */
self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  if (event.action === 'dismiss') return;

  const targetUrl = (event.notification.data && event.notification.data.url) || './?rol=conductor';

  event.waitUntil(
    clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clientList) => {
      for (const client of clientList) {
        if (client.url.includes(self.location.origin) && 'focus' in client) {
          client.navigate(targetUrl);
          return client.focus();
        }
      }
      if (clients.openWindow) {
        return clients.openWindow(targetUrl);
      }
    })
  );
});
