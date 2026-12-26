// Nondelegating metadata-only Web Audio substitute. No samples, PCM or native APIs.
export function samulAudioRig({ initial = 'running', now = () => 1000, fault = null } = {}) {
  const trace = [], pending = []; let created = 0, serial = 0;
  const record = (method, id, args = []) => trace.push({ method, id, args, docAt: now(), contextAt: now() / 1000 });
  const param = id => ({ setValueAtTime(...args) { record('set', id, args); }, exponentialRampToValueAtTime(...args) { record('ramp', id, args); } });
  const ctx = { state: initial, destination: Object.freeze({}), get currentTime() { return now() / 1000; },
    resume() { record('resume'); return new Promise((resolve, reject) => pending.push({ resolve() { ctx.state = 'running'; resolve(); }, reject })); },
    createOscillator() { if (fault === 'oscillator') throw Error('fake oscillator failure'); const id = 'osc-' + ++serial; record('oscillator', id);
      return { frequency: param(id + ':frequency'), type: '', connect() { record('connect', id); }, disconnect() { record('disconnect', id); }, start(...args) { record('start', id, args); }, stop(...args) { record('stop', id, args); } }; },
    createGain() { if (fault === 'gain') throw Error('fake gain failure'); const id = 'gain-' + ++serial; record('gain', id); return { gain: param(id + ':gain'), connect() { record('connect', id); }, disconnect() { record('disconnect', id); } }; }
  };
  return { now, trace, ctx, pending, contextFactory() { created++; record('context'); return ctx; }, get created() { return created; } };
}
