// App-owned, explicit complete-release storage. Install never downloads or activates early.
const RELEASE = /* RELEASE */null;
const BASE = '/oh-my-band/', PREFIX = 'omb-samul-offline-v1-', CONTROL = 'omb-samul-offline-control-v1';
const STATE = new URL(BASE + '.offline-complete', self.location.origin).href;
const MARKER = STATE + '/';
const jobs = new Map(), modes = new Map();
let commitTail = Promise.resolve();
const url = path => new URL(BASE + path, self.location.origin).href;
const hex = bytes => [...new Uint8Array(bytes)].map(n => n.toString(16).padStart(2, '0')).join('');
const digest = async bytes => hex(await crypto.subtle.digest('SHA-256', bytes));
const json = value => new Response(JSON.stringify(value), { headers: { 'Content-Type': 'application/json' } });
const allowedPath = path => ['index.html','favicon.svg','app.webmanifest','offline-icon.svg'].includes(path)
  || /^assets\/(?:index|samul-entry)-[A-Za-z0-9_-]+\.(?:js|css)$/.test(path);
function validRelease(release) {
  return release?.protocol === 'omb-samul-offline-v1' && /^[a-f0-9]{64}$/.test(release.version)
    && /^[a-f0-9]{64}$/.test(release.workerHash) && Array.isArray(release.files) && release.files.length >= 7 && release.files.length <= 16
    && new Set(release.files.map(x => x.path)).size === release.files.length
    && ['index.html','app.webmanifest','offline-icon.svg'].every(path => release.files.some(x => x.path === path))
    && release.files.some(x => /^assets\/samul-entry-.*\.js$/.test(x.path))
    && release.files.every(x => allowedPath(x.path) && Number.isInteger(x.bytes) && x.bytes > 0 && /^[a-f0-9]{64}$/.test(x.sha256));
}
async function verifyRelease(release) {
  if (!validRelease(release)) throw Error('Invalid release');
  const { protocol, workerHash, files } = release;
  if (await digest(new TextEncoder().encode(JSON.stringify({ protocol, workerHash, files }))) !== release.version) throw Error('Invalid version');
}
async function verifyBody(response, file) {
  if (!response || !response.ok || response.type === 'opaque' || response.redirected) throw Error('Missing asset');
  const body = await response.clone().arrayBuffer();
  if (body.byteLength !== file.bytes || await digest(body) !== file.sha256) throw Error('Asset integrity');
  return response;
}
async function readState() {
  const cache = await caches.open(CONTROL), response = await cache.match(STATE);
  if (!response) return { versions: [] };
  const { active } = await response.json(), versions = [];
  for (const key of await cache.keys()) {
    if (!key.url.startsWith(MARKER)) continue;
    const item = await (await cache.match(key)).json();
    if (!item.cache?.startsWith(PREFIX) || !/^[a-zA-Z0-9-]+$/.test(item.cache) || key.url !== MARKER + item.cache) throw Error('Invalid cache owner');
    await verifyRelease(item.release); versions.unshift(item);
  }
  versions.sort((a, b) => Number(b.cache === active) - Number(a.cache === active));
  return { versions };
}
async function complete(item) {
  const cache = await caches.open(item.cache);
  const keys = await cache.keys();
  if (keys.length !== item.release.files.length || keys.some(x => !item.release.files.some(f => url(f.path) === x.url))) throw Error('Invalid cache contents');
  for (const file of item.release.files) await verifyBody(await cache.match(url(file.path)), file);
  return cache;
}
async function latestComplete() {
  const state = await readState();
  for (const item of state.versions) { try { return { item, cache: await complete(item) }; } catch { /* Previous complete version remains a fallback. */ } }
  return null;
}
async function save(client, id) {
  const key = client.id + ':' + id;
  if (jobs.has(key)) throw Error('Already saving');
  const cacheName = PREFIX + RELEASE.version + '-' + crypto.randomUUID();
  const job = { abort: new AbortController(), cacheName, committed: false }; jobs.set(key, job);
  const cancelled = () => { if (job.abort.signal.aborted) throw Error('Cancelled'); };
  try {
    await verifyRelease(RELEASE); cancelled();
    const state = await readState(); cancelled();
    for (const item of state.versions.filter(x => x.release.version === RELEASE.version)) {
      try { await complete(item); } catch { continue; }
      cancelled();
      // A local match is not proof that connectivity or the deployed version recovered.
      const response = await fetch(url('offline-inventory.json'), { cache: 'no-store', credentials: 'same-origin', redirect: 'error', signal: job.abort.signal });
      if (!response.ok || response.type === 'opaque' || response.redirected || response.url && response.url !== url('offline-inventory.json')) throw Error('Unconfirmed release');
      const online = await response.json(); await verifyRelease(online); cancelled();
      if (online.version !== RELEASE.version) throw Error('Different online release');
      const commit = commitTail.catch(() => {}).then(async () => {
        cancelled(); await (await caches.open(CONTROL)).put(STATE, json({ active: item.cache }));
        job.committed = true;
      });
      commitTail = commit; await commit; modes.set(client.id, false);
      return { ready: true, version: RELEASE.version, files: RELEASE.files.length, bytes: RELEASE.files.reduce((s, x) => s + x.bytes, 0), offline: false, reused: true };
    }
    const cache = await caches.open(cacheName);
    for (const file of RELEASE.files) {
      cancelled();
      const response = await fetch(url(file.path), { cache: 'no-store', credentials: 'same-origin', redirect: 'error', signal: job.abort.signal });
      if (response.url && response.url !== url(file.path)) throw Error('Unexpected response URL');
      await verifyBody(response, file); cancelled(); await cache.put(url(file.path), response);
    }
    const item = { cache: cacheName, release: RELEASE }; await complete(item); cancelled();
    const commit = commitTail.catch(() => {}).then(async () => {
      cancelled(); const control = await caches.open(CONTROL);
      // Two tabs can finish this worker's same release together. Publish it only once.
      for (const prior of (await readState()).versions.filter(x => x.release.version === RELEASE.version)) {
        try { await complete(prior); } catch { continue; }
        cancelled(); await control.put(STATE, json({ active: prior.cache })); return;
      }
      // Separate immutable completion records avoid losing older versions across workers.
      await control.put(MARKER + cacheName, json(item)); cancelled();
      // One pointer put publishes a whole verified unit; never reload or activate early.
      await control.put(STATE, json({ active: cacheName }));
      job.committed = true;
    });
    commitTail = commit; await commit; modes.set(client.id, false);
    return { ready: true, version: RELEASE.version, files: RELEASE.files.length, bytes: RELEASE.files.reduce((s, x) => s + x.bytes, 0), offline: false };
  } finally {
    jobs.delete(key);
    if (!job.committed) { await caches.delete(cacheName); await (await caches.open(CONTROL)).delete(MARKER + cacheName); }
  }
}
async function status(client) {
  const result = await latestComplete();
  let offline = modes.get(client.id);
  if (offline === undefined) {
    try { offline = !(await fetch(url('offline-worker.js'), { method: 'HEAD', cache: 'no-store', redirect: 'error' })).ok; }
    catch { offline = true; }
    modes.set(client.id, offline);
  }
  return { ready: !!result, offline, version: result?.item.release.version || null };
}
self.addEventListener('message', event => {
  const { type, id } = event.data || {}, client = event.source, port = event.ports?.[0];
  if (!client?.id || new URL(client.url).origin !== self.location.origin || !new URL(client.url).pathname.startsWith(BASE)
      || !/^[a-zA-Z0-9-]{1,80}$/.test(id || '')) return;
  if (type === 'CANCEL') { jobs.get(client.id + ':' + id)?.abort.abort(); return; }
  if (!port || !['SAVE', 'STATUS'].includes(type)) return;
  event.waitUntil((type === 'SAVE' ? save(client, id) : status(client)).then(value => port.postMessage({ id, ok: true, ...value }), async error => { let previousReady = false; try { previousReady = !!await latestComplete(); } catch {} port.postMessage({ id, ok: false, previousReady, error: error?.name === 'QuotaExceededError' ? 'storage' : 'save' }); }));
});
self.addEventListener('fetch', event => {
  const request = event.request, target = new URL(request.url);
  if (request.method !== 'GET' || target.origin !== self.location.origin || target.search || target.hash || request.headers.has('Range')) return;
  if (request.mode === 'navigate' && [BASE, BASE + 'index.html'].includes(target.pathname)) {
    event.respondWith((async () => {
      try {
        const response = await fetch(request, { cache: 'no-store', redirect: 'error' });
        if (!response.ok) throw Error('Unavailable'); modes.set(event.resultingClientId || event.clientId, false); return response;
      } catch {
        const stored = await latestComplete(); if (!stored) return new Response('저장된 사물놀이가 없습니다.', { status: 503 });
        modes.set(event.resultingClientId || event.clientId, true);
        return stored.cache.match(url('index.html'));
      }
    })()); return;
  }
  if (!target.pathname.startsWith(BASE) || !allowedPath(target.pathname.slice(BASE.length)) || target.pathname.endsWith('index.html')) return;
  event.respondWith((async () => {
    const state = await readState();
    // Exact hashed request can belong to an older open page. Its own verified body remains available.
    for (const item of state.versions) {
      const file = item.release.files.find(x => url(x.path) === target.href);
      if (!file) continue;
      try { return await verifyBody(await (await caches.open(item.cache)).match(target.href), file); } catch { /* Try another complete version. */ }
    }
    return fetch(request);
  })());
});
