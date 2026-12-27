// The app always runs from one complete saved version, so old and new files can never mix.
// Made by make-sw.py: FILES holds the fingerprint of every file. An update is used only when all of them match;
// otherwise the phone keeps its current version and tries again the next time the app opens.
// Other apps can live on the same web address, so only touch caches starting with PREFIX.
const PREFIX = 'expenses-', VERSION = '0e254eafc8', SHELL = PREFIX + VERSION;
const FILES = {
  './': 'cd7274d9afa6c487a171a1f4a946a7652f0bfd139b99e18e3b6974481b398b35',
  'app.css': 'e433743564f674869c8a5d7ba025af1a67303239125c113087cd947b99d0e8ec',
  'app.js': '512d1bf9d0e134742fe3843b9c14512b785e17b13e0da58fbefe1a9f07697837',
  'core.js': '1599ba9a814a214292438cce7b58e809d8658baa17e2fa2a914abdb6eedfaaf5',
  'lang.js': '91e366893ffe6b8eb1a822d274835eb6d15b5ed71e4c10948b9be78345212e16',
  'icons.js': 'd97c1046b3f591c56537e86b89c011aa3d14e4e08b9c2c5c9c01902d9aed0f3b',
  'icon-180.png': '098d3217d94e790253d25fc22e220eb85dda6aed9297806f2ca55e162ed588bd',
  'icon-192.png': '1a2f881c0fcd3907402f8fe096102942f472c114ee5b5af3b47e11e74ce62e00',
  'icon-512.png': 'a021763b1152309846dcb6585cf11ff307169cb7e99cac9a46e66e05c38c84da',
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
