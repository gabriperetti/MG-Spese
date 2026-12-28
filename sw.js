// The app always runs from one complete saved version, so old and new files can never mix.
// Made by make-sw.py: FILES holds the fingerprint of every file. An update is used only when all of them match;
// otherwise the phone keeps its current version and tries again the next time the app opens.
// Other apps can live on the same web address, so only touch caches starting with PREFIX.
const PREFIX = 'expenses-', VERSION = 'bbd9cc94ac', SHELL = PREFIX + VERSION;
const FILES = {
  './': 'cd7274d9afa6c487a171a1f4a946a7652f0bfd139b99e18e3b6974481b398b35',
  'app.css': 'ac26c4e9839391ebdf770af602698a73cff7774a3c0712e36c2f4b045f12da68',
  'app.js': 'd4f79d0e5b7c8cfd36e3402e9f68687dc2551b0ebdb8a64877b7f48008b8a2a2',
  'core.js': '64ff3390c820e6926b77a371d338dbdb4f68e0876400e607836423c330fa5d80',
  'lang.js': '8f2a5c7317318374bcce7c4a374b50c9e4afe67c4cdd9eb048a2278a98b1d694',
  'icons.js': 'd97c1046b3f591c56537e86b89c011aa3d14e4e08b9c2c5c9c01902d9aed0f3b',
  'icon-180.png': '874020ce9dc9d9ee55b911a96df77c38a7267d9dad90d12e1c42559dcb420832',
  'icon-192.png': '94bb7df35c843cb38903aad1b7a43416bdece940da6bdb56727ca95f83969424',
  'icon-512.png': '8d3147724a629bcc1401390460fa89ce1d2f8196e3ffc7c49ce4d8a12f36bbba',
  'manifest.webmanifest': '93ad0dced4bc41c34a657caed15751141c7e6b1ed9bce7e8282567ce2a3bbfd3',
};
const hex = buf => [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, '0')).join('');
async function fetched([path, hash]) {
  const r = await fetch(new Request(path, { cache: 'reload' }));
  if (!r.ok || hex(await crypto.subtle.digest('SHA-256', await r.clone().arrayBuffer())) !== hash) throw new Error('Incomplete update: ' + path);
  return [path, r];
}
self.addEventListener('install', e => e.waitUntil((async () => {
  const all = await Promise.all(Object.entries(FILES).map(fetched));
  const cache = await caches.open(SHELL);
  await Promise.all(all.map(([path, r]) => cache.put(path, r)));
  await self.skipWaiting();
})()));
self.addEventListener('activate', e => e.waitUntil((async () => {
  for (const k of await caches.keys()) if (k.startsWith(PREFIX) && k !== SHELL) await caches.delete(k);
  await self.clients.claim();
})()));
async function shell(req) {
  const cache = await caches.open(SHELL);
  return await cache.match(req.mode === 'navigate' ? './' : req, { ignoreSearch: true }) || fetch(req);
}
self.addEventListener('fetch', e => {
  if (e.request.method === 'GET' && e.request.url.startsWith(self.registration.scope)) e.respondWith(shell(e.request));
});
