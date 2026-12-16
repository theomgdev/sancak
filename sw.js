// One complete, immutable game per release. Keep the old worker until all its
// windows close. Saves live in separate browser storage, never in these caches.
importScripts('./offline.js');
const scope = self.registration.scope;
const prefix = 'sancak:' + scope + ':';
const name = prefix + self.release;
const paths = new Map(Object.entries(self.bundle).map(([file, hash]) => [new URL(file, scope).href, hash]));
const home = new URL('index.html', scope).href;
// Reuse verified files across updates. On first visit most modules are
// already in the HTTP cache under their stamped URL.
async function verified(url, hash, previous) {
  const stamped = url + '?v=' + hash.slice(0,10);
  for (let attempt = 0; attempt < 2; attempt++) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 25000);
    try {
      let response = !attempt && previous && await previous.match(url,{ignoreVary:true});
      if (!response || response.url !== stamped) {
        response = await fetch(stamped, {cache:attempt?'reload':'force-cache',redirect:'error',signal:controller.signal});
      }
      if (!response.ok) throw Error(url);
      const bytes = await response.clone().arrayBuffer();
      const sum = new Uint8Array(await crypto.subtle.digest('SHA-1', bytes));
      if (Array.from(sum, n => n.toString(16).padStart(2,'0')).join('') !== hash) throw Error('Mixed release '+url);
      return response;
    } catch (err) {
      if (attempt) throw err;
    } finally { clearTimeout(timer); }
  }
}

async function install() {
  const prior = (await caches.keys()).find(k => k.startsWith(prefix) && k !== name);
  const previous = prior && await caches.open(prior);
  const cache = await caches.open(name);
  const queue = [...paths];
  let failure;
  async function load() {
    while (queue.length && !failure) {
      const [url, hash] = queue.pop();
      try {
        await cache.put(url, await verified(url, hash, previous));
      } catch (err) { failure = err; }
    }
  }
  await Promise.all(Array.from({length:6}, load));
  if (failure) { await caches.delete(name); throw failure; }
}
self.addEventListener('install', e => e.waitUntil(install()));
self.addEventListener('activate', e => e.waitUntil((async () => {
  for (const key of await caches.keys()) if (key.startsWith(prefix) && key !== name) await caches.delete(key);
  await self.clients.claim();
})()));
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET') return;
  const url = new URL(e.request.url);
  const version = url.searchParams.get('v');
  url.search = url.hash = '';
  const key = url.href === scope ? home : url.href;
  const hash = paths.get(key);
  if (!hash || (key !== home && version && ![hash.slice(0,10),String(parseInt(hash.slice(0,10),16))].includes(version))) return;
  e.respondWith(caches.match(key,{cacheName:name,ignoreVary:true}).then(hit => hit || fetch(e.request)));
});
self.addEventListener('message', e => {
  if (e.data !== 'complete' || !e.ports[0]) return;
  e.waitUntil(caches.open(name).then(async cache => {
    const found = new Set((await cache.keys()).map(req => req.url));
    e.ports[0].postMessage([...paths.keys()].every(k => found.has(k)));
  }));
});
