/* Offline cache for DAL CCO (generated at build) */
const VERSION = 'dalcco-379c189c4e';
const FILES = ["./404/","./404.html","./_next/static/chunks/117-d2499508b17d8ccb.js","./_next/static/chunks/164f4fb6.231e825f147a6d50.js","./_next/static/chunks/267.2138a4eb63ba5824.js","./_next/static/chunks/305-b59df657ce22170f.js","./_next/static/chunks/400-cd68b46092910910.js","./_next/static/chunks/411.234bd1bd65a2d36f.js","./_next/static/chunks/458.130367d3b3f90ee9.js","./_next/static/chunks/466.35dc895b4d4f17e5.js","./_next/static/chunks/578.bd67d6fa0591a584.js","./_next/static/chunks/648-67381661f683f989.js","./_next/static/chunks/676.04c8fd7d1f9374c0.js","./_next/static/chunks/7a49ec60.267a882800469226.js","./_next/static/chunks/969.65d1bdd0b1d2f41d.js","./_next/static/chunks/98.89774dc8263e818e.js","./_next/static/chunks/ad2866b8.a1343deb0eef8820.js","./_next/static/chunks/app/_not-found/page-2465080dd2edb00a.js","./_next/static/chunks/app/cabin/page-9ed6069e7d23eb20.js","./_next/static/chunks/app/flights/page-7ed780480b20a0f0.js","./_next/static/chunks/app/layout-0d578743b2b998e7.js","./_next/static/chunks/app/page-eb662bb1478917e0.js","./_next/static/chunks/app/pilots/page-80d47ed3760ad446.js","./_next/static/chunks/app/planning/page-e29ef4e012536e36.js","./_next/static/chunks/app/positioning/page-f804b0116a91a331.js","./_next/static/chunks/app/settings/page-b2e33badaaeaf13e.js","./_next/static/chunks/app/treatment/page-ad54be0b7e790179.js","./_next/static/chunks/app/update/page-fdc8c0e2abc4531b.js","./_next/static/chunks/bc98253f.1fc75cbf78960dcb.js","./_next/static/chunks/fd9d1056-a9394cb017d46d98.js","./_next/static/chunks/framework-f66176bb897dc684.js","./_next/static/chunks/main-app-4cad7ca419d02eca.js","./_next/static/chunks/main-f8f9e03ed19635aa.js","./_next/static/chunks/pages/_app-72b849fbd24ac258.js","./_next/static/chunks/pages/_error-7ba65e1336b92748.js","./_next/static/chunks/polyfills-42372ed130431b0a.js","./_next/static/chunks/webpack-416a9fc0894df9c4.js","./_next/static/css/180ad6d57aaea725.css","./_next/static/fUjoVjfUptFdwEzI_KGsP/_buildManifest.js","./_next/static/fUjoVjfUptFdwEzI_KGsP/_ssgManifest.js","./_next/static/media/ibm-plex-mono-latin-400-normal.0176f30d.woff2","./_next/static/media/ibm-plex-sans-latin-400-normal.13a15bcd.woff2","./_next/static/media/ibm-plex-sans-latin-600-normal.1cdb9a2c.woff2","./brand/domestic-airlines.png","./cabin/","./cabin/index.txt","./flights/","./flights/index.txt","./icons/apple-touch-icon.png","./icons/icon-192.png","./icons/icon-512.png","./","./index.txt","./manifest.webmanifest","./pdf.worker.min.js","./pilots/","./pilots/index.txt","./planning/","./planning/index.txt","./positioning/","./positioning/index.txt","./settings/","./settings/index.txt","./treatment/","./treatment/index.txt","./update/","./update/index.txt"];
self.addEventListener('install', e => { e.waitUntil(caches.open(VERSION).then(c => c.addAll(FILES)).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x !== VERSION).map(x => caches.delete(x)))).then(() => self.clients.claim())); });
const fromCache = req => caches.match(req, { ignoreSearch: true, ignoreVary: true }).then(r => r || (req.mode === 'navigate' ? caches.match(new URL('./', self.registration.scope).href) : undefined));
self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return;
  const url = new URL(req.url);
  // hashed build files, fonts, icons and the PDF reader never change between versions: cache first
  const P = url.pathname, STATIC = P.includes('/_next/static/') || P.includes('pdf.worker') || ['.woff2', '.png', '.svg', '.ico', '.webmanifest'].some(x => P.endsWith(x));
  if (STATIC) { e.respondWith(fromCache(req).then(r => r || fetch(req))); return; }
  // pages, page data and the roster file: network first (to get updates) but never wait more than 4 s
  // on a weak connection; offline or too slow -> the copy saved on this device
  e.respondWith(new Promise(resolve => {
    let done = false;
    const fallback = () => fromCache(req).then(r => { if (!done && r) { done = true; resolve(r); } return r; });
    const timer = setTimeout(fallback, 4000);
    fetch(req).then(res => {
      clearTimeout(timer);
      if (res.ok) { const c = res.clone(); caches.open(VERSION).then(x => x.put(req, c)); }
      if (!done) { done = true; resolve(res); }
    }).catch(() => { clearTimeout(timer); fallback().then(r => { if (!done) { done = true; resolve(r || new Response('Offline: this page is not saved on this device yet.', { status: 503, headers: { 'Content-Type': 'text/plain; charset=utf-8' } })); } }); });
  }));
});
