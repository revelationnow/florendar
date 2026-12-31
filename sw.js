const CACHE = 'planner-2cmy40'
const FILES = ["./","./manifest.webmanifest","./icon.svg","./icon-192.png","./icon-512.png","./assets/index-ConwzvH4.js","./assets/esm-BNnEapsr.js","./assets/esm-DwvsKLKk.js","./assets/esm-KMI59UQR.js","./assets/esm-MvzPu38S.js","./assets/jsQR-dK-Iy7pD.js","./assets/pictures-BEA55Q-w.js","./assets/web-CNS5EmmT.js","./assets/web-DTUQt8UW.js","./assets/web-DoE-CLZG.js","./assets/web-Dobu4XCS.js","./assets/index-OHOsqFfR.css","./assets/inter-cyrillic-ext-wght-normal-BG0jYTdU.woff2","./assets/inter-cyrillic-wght-normal-D0yUc97B.woff2","./assets/inter-extra-wght-normal-CwWlnjR_.woff2","./assets/inter-greek-ext-wght-normal-C3crNfvN.woff2","./assets/inter-greek-wght-normal-BtSaepdR.woff2","./assets/inter-latin-ext-wght-normal-DZcvxkTI.woff2","./assets/inter-latin-wght-normal-CPo4TwZS.woff2","./assets/inter-vietnamese-wght-normal-DKY3fCyw.woff2","./assets/lora-cyrillic-ext-wght-normal-CZ8wXWH3.woff2","./assets/lora-cyrillic-wght-normal-DRKzfQ0F.woff2","./assets/lora-latin-ext-wght-normal-C6TyLuf4.woff2","./assets/lora-latin-wght-normal-BpxNguqv.woff2","./assets/lora-math-wght-normal-CDrZkDfa.woff2","./assets/lora-symbols-wght-normal-IreRqnbK.woff2","./assets/lora-vietnamese-wght-normal-DNxU1m1l.woff2"]
addEventListener('install', (e) => e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES)).then(() => skipWaiting())))
addEventListener('activate', (e) => e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k.startsWith('planner-') && k !== CACHE).map((k) => caches.delete(k)))).then(() => clients.claim())))
addEventListener('notificationclick', (e) => {
  e.notification.close()
  const taskId = e.notification.data?.taskId ?? null
  e.waitUntil(clients.matchAll({ type: 'window' }).then(async ([w]) => {
    if (!w) return clients.openWindow('./#tasks')
    await w.focus()
    w.postMessage({ type: 'open-task', taskId })
  }))
})
addEventListener('fetch', (e) => {
  const { request } = e
  if (request.method !== 'GET' || new URL(request.url).origin !== location.origin) return
  if (request.mode === 'navigate' && request.url.split(/[?#]/)[0] === registration.scope) {
    // Newest page when online, the kept one when not.
    e.respondWith(fetch(request).then((r) => { if (r.ok) { const copy = r.clone(); caches.open(CACHE).then((c) => c.put('./', copy)) } return r }).catch(() => caches.match('./', { ignoreVary: true })))
  } else e.respondWith(caches.match(request, { ignoreVary: true }).then((hit) => hit ?? fetch(request)))
})
