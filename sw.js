// The app always runs from one complete saved version, so old and new files can never mix.
// Made by make-sw.py: FILES holds the fingerprint of every file. An update is used only when all of them match;
// otherwise the phone keeps its current version and tries again the next time the app opens.
// Other apps can live on the same web address, so only touch caches starting with PREFIX.
const PREFIX = 'expenses-', VERSION = '1e89172263', SHELL = PREFIX + VERSION;
const FILES = {
  './': 'cd7274d9afa6c487a171a1f4a946a7652f0bfd139b99e18e3b6974481b398b35',
  'app.css': '7b486773a54a3e262952ddfeddaa7d205ba8f72ee564bb7fef49a9ff16d13ae4',
  'app.js': '941610168791e8f7bd00b2cca6877b75913355c1c31cb4654076c09a753d2c3d',
  'core.js': 'c5b7cea952cb702d71eadd9312e87fb1bc3b712dfdbefc406dc822101d4a2dcc',
  'lang.js': 'bc48d37248eac543f56e7b5e41b22ba519959f68f42a2041f1a124796cde151d',
  'icons.js': 'd291e2fffecd4d05649c269623ee760eb4d0e5f634b6c1d63707ca2838868435',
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
