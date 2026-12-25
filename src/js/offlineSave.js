const BASE = '/oh-my-band/', WORKER = BASE + 'offline-worker.js';
export function initOfflineSave(onModeChange = () => {}) {
  const button = document.getElementById('offline-save'), status = document.getElementById('offline-status');
  let epoch = 0, busy = null, offline = false;
  const owned = worker => worker && worker.scriptURL === new URL(WORKER, location.origin).href;
  const show = (text, label = '사물놀이 저장') => { status.textContent = text; button.textContent = label; };
  const mode = (value, ready) => { if (offline === value) return; offline = value; document.body.dataset.offlineSamul = String(value); onModeChange({ offline, ready: !!ready }); };
  const cancel = () => { ++epoch; if (busy) { busy.worker?.postMessage({ type: 'CANCEL', id: busy.id }); busy.port?.close(); busy.reject?.(Error('cancel')); busy = null; show('저장 취소'); } };
  const exchange = (worker, type, id, job) => new Promise((resolve, reject) => {
    const channel = new MessageChannel(); if (job) { job.port = channel.port1; job.reject = reject; }
    channel.port1.onmessage = event => { if (event.data?.id !== id) return; channel.port1.close(); if (event.data.ok) resolve(event.data); else { const error = Error(event.data.error); error.previousReady = !!event.data.previousReady; reject(error); } };
    worker.postMessage({ type, id }, [channel.port2]);
  });
  const readyWorker = (worker, hasActive) => new Promise((resolve, reject) => {
    const usable = () => worker.state === 'activated' || hasActive && worker.state === 'installed';
    if (usable()) { resolve(worker); return; }
    const change = () => { if (usable() || worker.state === 'redundant') { worker.removeEventListener('statechange', change); if (worker.state === 'redundant') reject(Error('registration')); else resolve(worker); } };
    worker.addEventListener('statechange', change);
  });
  button.addEventListener('click', async () => {
    if (busy) { cancel(); return; }
    if (!navigator.serviceWorker || !window.isSecureContext) { show('이 환경에서는 저장할 수 없어요', '저장 재시도'); return; }
    const version = ++epoch, id = crypto.randomUUID(), job = busy = { id, worker: null, port: null };
    show('저장 중', '저장 취소');
    try {
      const prior = await navigator.serviceWorker.getRegistration(BASE);
      if (prior && (prior.scope !== new URL(BASE, location.origin).href || !owned(prior.active || prior.waiting || prior.installing))) throw Error('owner');
      const registration = await navigator.serviceWorker.register(WORKER, { scope: BASE, updateViaCache: 'none' });
      const worker = await readyWorker(registration.installing || registration.waiting || registration.active, !!registration.active);
      if (!owned(worker) || registration.scope !== new URL(BASE, location.origin).href) throw Error('owner');
      if (version !== epoch) return;
      job.worker = worker;
      const value = await exchange(worker, 'SAVE', id, job);
      if (version !== epoch) return;
      if (!value.ready) throw Error('incomplete');
      if (typeof value.offline === 'boolean') mode(value.offline, value.ready);
      show('저장 완료 · 사물놀이 준비됨', '저장 갱신');
    } catch (error) {
      if (version === epoch) show(`${error.message === 'storage' ? '공간 부족' : '저장 실패'} · ${error.previousReady ? '이전 저장본 유지' : '다시 시도'}`, '저장 재시도');
    } finally { if (version === epoch) busy = null; }
  });
  window.addEventListener('pagehide', cancel);
  const controller = navigator.serviceWorker?.controller;
  const initialEpoch = epoch;
  if (owned(controller)) exchange(controller, 'STATUS', crypto.randomUUID()).then(value => {
    if (epoch !== initialEpoch) return;
    mode(!!value.offline, value.ready);
    show(value.ready ? (value.offline ? '저장본 · 사물놀이만 가능' : '사물놀이 저장본 준비됨') : '저장본 확인 필요', value.ready ? '저장 갱신' : '저장 재시도');
  }).catch(() => { if (epoch === initialEpoch) show('저장본 확인 실패', '저장 재시도'); });
  return { cancel, get offline() { return offline; } };
}
