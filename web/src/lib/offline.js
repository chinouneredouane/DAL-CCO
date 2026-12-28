const BASE = process.env.NEXT_PUBLIC_BASE_PATH || '';
let on = false;
/* one service worker for the whole app; also repairs its cache if another app of the same address removed it */
export function startOffline(toast) {
  if (on || !('serviceWorker' in navigator) || process.env.NODE_ENV !== 'production') return; on = true;
  const had = !!navigator.serviceWorker.controller; let done = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (had && !done) { done = true; location.reload(); } });
  navigator.serviceWorker.register(`${BASE}/sw.js`).then(r => { r.update().catch(() => {}); navigator.serviceWorker.ready.then(x => { if (!had) toast('Ready to use offline'); x.active && x.active.postMessage('repair'); }); }).catch(() => {});
}
