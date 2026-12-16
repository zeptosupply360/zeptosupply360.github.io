// Keeps the app shell (this page, icons) on the phone so the app opens even on a weak network.
// The app's data always comes live from Google; nothing about vendors or supply is stored here.
const CACHE = 'blr-supply-v15';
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
// Zepto AI call (call=1): rings like a phone call on the lock screen – the alert repeats (sound + long vibration)
// every 6 seconds for about 45 seconds, with Answer / Decline buttons, until answered, declined or the app is opened.
const RING_EVERY = 6000, RING_TIMES = 8, STOP = {};
const sleep = ms => new Promise(r => setTimeout(r, ms));
async function appOpen() {
  const list = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
  return list.some(c => c.visibilityState === 'visible' && c.focused !== false && c.url.indexOf('admin.html') < 0);
}
async function ringCall(d) {
  const id = 'AICALL', cid = String(d.cid || Date.now());
  STOP[cid] = false;
  for (let i = 0; i < RING_TIMES; i++) {
    if (STOP[cid]) break;
    if (i > 0 && await appOpen()) {            // the vendor opened the app: the call screen is there, clear the lock-screen ring
      STOP[cid] = true; (await self.registration.getNotifications({ tag: id })).forEach(n => n.close()); break;
    }
    await self.registration.showNotification('📞 ' + (d.title || 'Zepto AI is calling you'), {
      body: (d.body || 'Tap Answer') + (i ? '' : ''), icon: 'icon-192.png', badge: 'favicon-32.png',
      tag: id, renotify: true, requireInteraction: true, silent: false,
      vibrate: [1000, 400, 1000, 400, 1000, 400, 1000],
      actions: [{ action: 'answer', title: '📞 Answer' }, { action: 'decline', title: '✕ Decline' }],
      data: { url: './?tab=call', call: 1, cid: cid }
    });
    await sleep(RING_EVERY);
  }
  // not answered: leave a quiet "missed call" note
  if (!STOP[cid]) {
    const n = await self.registration.getNotifications({ tag: id });
    if (n.length) await self.registration.showNotification('📞 Missed call from Zepto AI', {
      body: (d.body || '') + ' Tap to call back.', icon: 'icon-192.png', badge: 'favicon-32.png', tag: id, renotify: false, silent: true,
      requireInteraction: false, data: { url: './?tab=call', call: 1, cid: cid } });
  }
  delete STOP[cid];
}
self.addEventListener('push', e => {
  let d = {};
  try { const j = e.data ? e.data.json() : {}; d = j.data || j.notification || j; } catch (x) { d = { body: e.data ? e.data.text() : '' }; }
  const admin = d.admin === '1';
  if (d.call === '1' && !admin) { e.waitUntil(ringCall(d)); return; }
  e.waitUntil(self.registration.showNotification(d.title || 'Zepto Supply 360', {
    body: d.body || '', icon: admin ? 'admin-icon-192.png' : 'icon-192.png', badge: 'favicon-32.png',
    tag: d.tag || undefined, renotify: !!d.tag, requireInteraction: d.urgent === '1', data: { url: d.url || './' },
    silent: false, vibrate: [200, 100, 200]
  }));
});
// Tap on a notification (or Answer): bring the app to the front (or open it). Decline: just stop ringing.
self.addEventListener('notificationclick', e => {
  const data = e.notification.data || {};
  e.notification.close();
  if (data.cid) STOP[data.cid] = true;
  if (data.call) self.registration.getNotifications({ tag: 'AICALL' }).then(l => l.forEach(n => n.close()));
  if (e.action === 'decline') return;
  const url = new URL(data.url || './', self.registration.scope).href;
  const page = url.split('?')[0];
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(list => {
    const w = list.find(c => c.url.split('?')[0] === page);
    if (w) { if (data.call) w.postMessage({ blr: 'callopen' }); return w.focus(); }
    return self.clients.openWindow(url);
  }));
});
// Swiped away = declined
self.addEventListener('notificationclose', e => { const d = e.notification.data || {}; if (d.cid) STOP[d.cid] = true; });
