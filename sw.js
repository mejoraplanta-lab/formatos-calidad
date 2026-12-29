// Service worker: guarda la app en la tableta para que abra sin internet.
// Cada vez que se publiquen cambios, sube la VERSION para que las tabletas tomen lo nuevo.
const VERSION = 'formatos-calidad-v3';
const ARCHIVOS = [
  "./",
  "./index.html",
  "./f001.html",
  "./f002.html",
  "./f007.html",
  "./f021.html",
  "./f029.html",
  "./f030.html",
  "./f031.html",
  "./pes.html",
  "./config.js",
  "./gs-shim.js",
  "./manifest.webmanifest",
  "./icono-192.png",
  "./icono-512.png"
];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(VERSION).then(c => c.addAll(ARCHIVOS)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys()
    .then(ks => Promise.all(ks.filter(k => k !== VERSION).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

// Páginas de la app: se abren desde la tableta al instante (con o sin internet) y, si hay
// conexión, se actualizan por detrás para la siguiente vez. Las llamadas a la API no se tocan.
self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== self.location.origin) return;
  e.respondWith(caches.open(VERSION).then(async cache => {
    const guardada = await cache.match(req, { ignoreSearch: true });
    const red = fetch(req).then(r => { if (r && r.ok) cache.put(req, r.clone()); return r; }).catch(() => null);
    if (guardada) { e.waitUntil(red); return guardada; }
    return (await red) || (await cache.match('./index.html')) || new Response('Sin conexión', { status: 503 });
  }));
});
