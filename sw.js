// Keeps the app shell (this page, icons) on the phone so the app opens even on a weak network.
// The app's data always comes live from Google; nothing about vendors or supply is stored here.
const CACHE = 'blr-supply-v13';
const SHELL = ['./', 'index.html', 'admin.html', 'manifest.webmanifest', 'manifest-admin.webmanifest', 'icon-192.png', 'icon-512.png', 'apple-touch-icon.png', 'favicon-32.png', 'admin-icon-192.png', 'admin-icon-512.png', 'admin-apple-touch-icon.png', 'admin-favicon-32.png'];
self.addEventListener('install', e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return;      // Google pages pass straight through
  e.respondWith(fetch(e.request).then(r => { const c = r.clone(); caches.open(CACHE).then(x => x.put(e.request, c)); return r; })
    .catch(() => caches.match(e.request).then(r => r || caches.match(u.pathname.endsWith('admin.html') ? 'admin.html' : 'index.html'))));
});

// Phone notifications sent by the app (Firebase Cloud Messaging, data messages): show them, even when the app is closed
self.addEventListener('push', e => {
  let d = {};
  try { const j = e.data ? e.data.json() : {}; d = j.data || j.notification || j; } catch (x) { d = { body: e.data ? e.data.text() : '' }; }
  const admin = d.admin === '1';
  e.waitUntil(self.registration.showNotification(d.title || 'Zepto Supply 360', {
    body: d.body || '', icon: admin ? 'admin-icon-192.png' : 'icon-192.png', badge: 'favicon-32.png',
    tag: d.tag || undefined, renotify: !!d.tag, requireInteraction: d.urgent === '1' || d.call === '1', data: { url: d.url || './' },
    silent: false, vibrate: d.call === '1' ? [600, 300, 600, 300, 600, 300, 600] : [200, 100, 200]
  }));
});
// Tap on a notification: bring the app to the front (or open it)
self.addEventListener('notificationclick', e => {
  e.notification.close();
  const url = new URL((e.notification.data && e.notification.data.url) || './', self.registration.scope).href;
  const page = url.split('?')[0];
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(list => {
    const w = list.find(c => c.url.split('?')[0] === page);
    if (w) return w.focus();
    return self.clients.openWindow(url);
  }));
});
