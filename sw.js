/* Service worker A.R.M
   - Réseau d'abord, cache en secours (le site reste consultable hors ligne).
   - Garde aussi la mise en forme (Tailwind, polices, bibliothèques) pour que
     la page hors ligne reste lisible.
   - Ne touche JAMAIS aux requêtes Supabase (temps réel, connexion admin).
   - Changer CACHE à chaque mise en ligne force les téléphones à prendre
     la nouvelle version. */
const CACHE = 'arm-cache-v14';
const ASSETS = ['./', 'index.html', 'app.js', 'videos.js', 'photos.js', 'membre.html', 'membre.js', 'documents.js', 'data.js', 'utils.js', 'supabase-client.js', 'video-embed.js', 'infinite-scroll.js',
                'modernes.js', 'modernes.css', 'partage-qr.png', 'manifest.json', 'logo.png', 'icon-192.png', 'icon-512.png'];
const EXTERNES = ['cdn.tailwindcss.com', 'cdn.jsdelivr.net', 'fonts.googleapis.com', 'fonts.gstatic.com'];

self.addEventListener('install', (e) => {
  self.skipWaiting();
  e.waitUntil(caches.open(CACHE).then(c => Promise.all(ASSETS.map(a => c.add(a).catch(() => {})))));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k)))));
  self.clients.claim();
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  const externe = EXTERNES.includes(url.hostname);
  if (url.origin !== self.location.origin && !externe) return;   // Supabase, vidéos… : on laisse passer
  if (/\/admin[^/]*$/.test(url.pathname)) return; // admin toujours à jour

  e.respondWith(
    fetch(req).then(res => {
      if (res.ok || (externe && res.type === 'opaque')) {
        const copie = res.clone();
        caches.open(CACHE).then(c => c.put(req, copie)).catch(() => {});
      }
      return res;
    }).catch(() => caches.match(req).then(r => r || (req.mode === 'navigate' ? caches.match('index.html') : Response.error())))
  );
});
