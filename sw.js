importScripts('donnees.js');
const CACHE = 'stock-6';
const FICHIERS = ['./', 'index.html', 'style.css', 'app.js', 'donnees.js', 'demo.js', 'manifest.webmanifest', 'icone-180.png', 'icone-192.png', 'icone-512.png',
  'barlow-latin-400-normal.woff2', 'barlow-latin-600-normal.woff2',
  'barlow-semi-condensed-latin-600-normal.woff2', 'barlow-semi-condensed-latin-700-normal.woff2'];

self.addEventListener('install', e => e.waitUntil(caches.open(CACHE).then(c => c.addAll(FICHIERS)).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(
  caches.keys().then(l => Promise.all(l.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())));

// Réseau d'abord pour recevoir les mises à jour, copie locale si hors ligne.
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  e.respondWith(fetch(e.request).then(r => {
    if (r.ok) { const c = r.clone(); caches.open(CACHE).then(k => k.put(e.request, c)); }
    return r;
  }).catch(() => caches.match(e.request, { ignoreSearch: true }).then(r => r || caches.match('./'))));
});

self.addEventListener('push', e => e.waitUntil((async () => {
  let liste = [];
  try {
    const c = await Memoire.lire('connexion');
    const vu = (await Memoire.lire('dernierVu')) || 0;
    const { notifs } = await appelServeur(c, 'notifs');
    liste = notifs.filter(n => n.t > vu).slice(0, 3);
    if (liste.length) await Memoire.ecrire('dernierVu', liste[0].t);
  } catch (_) {}
  if (!liste.length) liste = [{ id: 'stock', titre: 'Ton stock a changé', texte: 'Ouvre l\'app pour voir le détail.' }];
  await Promise.all(liste.map(n => self.registration.showNotification(n.titre, {
    body: n.texte, icon: 'icone-192.png', tag: n.id, data: { vue: n.type === 'ecart' ? 'ecarts' : 'activite' }
  })));
})()));

self.addEventListener('notificationclick', e => {
  e.notification.close();
  const vue = (e.notification.data || {}).vue || 'activite';
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(l => {
    if (l.length) { l[0].postMessage({ vue }); return l[0].focus(); }
    return self.clients.openWindow('./#' + vue);
  }));
});
