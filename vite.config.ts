import react from '@vitejs/plugin-react'
import { defineConfig, type Plugin } from 'vite'
import { viteSingleFile } from 'vite-plugin-singlefile'

/** Writes sw.js, which keeps the built files so the browser version opens offline. */
function offline(): Plugin {
  return {
    name: 'offline',
    apply: 'build',
    generateBundle(_, bundle) {
      const files = ['./', './manifest.webmanifest', './icon.svg', './icon-192.png', './icon-512.png', ...Object.keys(bundle).filter((f) => /\.(js|css|woff2)$/.test(f)).map((f) => `./${f}`)]
      const version = files.join('|').split('').reduce((n, c) => (n * 31 + c.charCodeAt(0)) >>> 0, 7).toString(36)
      this.emitFile({
        type: 'asset',
        fileName: 'sw.js',
        source: `const CACHE = 'planner-${version}'
const FILES = ${JSON.stringify(files)}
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
`,
      })
    },
  }
}

export default defineConfig(({ mode }) => ({
  base: './',
  plugins: [react(), mode === 'single' ? viteSingleFile() : offline()],
  build: { outDir: mode === 'single' ? 'dist-single' : 'dist' },
}))
