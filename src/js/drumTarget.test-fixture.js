import { readFileSync } from 'node:fs';
import vm from 'node:vm';
export function drumTargetRig({ mode = 'wait', notes = [{ beat: 0, type: 'A' }, { beat: 1, type: 'B' }], maxBeat = 2, padTypes = ['A', 'B', 'C', 'D', 'E'], sources = {} } = {}) {
  let now = 0, serial = 0, phase = 'prepare';
  const jobs = new Map(), trace = [], results = [], stack = [];
  const log = (kind, data = {}) => trace.push({ at: now, phase, scope: stack.at(-1) ?? '', kind, ...data });
  const add = (kind, fn, delay) => { const id = ++serial; jobs.set(id, { kind, fn, due: now + delay }); return id; };
  const classes = name => { const values = new Set(); return { contains(value) { log('class read', { name, value }); return values.has(value); },
    add(...xs) { xs.forEach(x => { const changed = !values.has(x); values.add(x); log('class add', { name, value: x, changed }); }); },
    remove(...xs) { xs.forEach(x => { const changed = values.delete(x); log('class remove', { name, value: x, changed }); }); },
    toggle(value, force) { const next = force ?? !values.has(value), changed = next !== values.has(value); if (next) values.add(value); else values.delete(value); log('class toggle', { name, value, changed }); return next; }, values: () => [...values] }; };
  const element = name => { let content = '', cls = ''; return { id: name, style: {}, classList: classes(name),
    get textContent() { return content; }, set textContent(value) { content = String(value); log('text write', { name, value: content }); },
    get className() { return cls; }, set className(value) { cls = value; log('className write', { name, value }); },
    get offsetWidth() { log('rating layout', { name }); return 1; } }; };
  let pads;
  function newPads() { return padTypes.map(type => { const pad = element('pad-' + type); let connected = true; return Object.assign(pad, { dataset: { drum: type },
    get isConnected() { return connected; }, disconnect() { connected = false; } }); }); }
  pads = newPads();
  // Define connection getters separately so every cache-lifetime check is counted.
  const instrumentPads = list => list.map(pad => { let connected = true; Object.defineProperty(pad, 'isConnected', { configurable: true, get() { log('pad connection read', { name: pad.id }); return connected; } }); pad.disconnect = () => { connected = false; }; return pad; });
  instrumentPads(pads);
  const nodes = new Map();
  const getNode = id => { if (!nodes.has(id)) nodes.set(id, element(id)); return nodes.get(id); };
  const canvas = { width: 600, height: 240, style: {}, parentElement: { getBoundingClientRect: () => ({ width: 600 }) },
    getContext: () => new Proxy({}, { get: () => () => {} }) };
  const document = { getElementById: id => id === 'drum-canvas' ? canvas : getNode(id),
    querySelectorAll(selector) {
      log('DOM list query', { selector });
      if (selector === '.piano-key.target') return [];
      const list = selector === '.drum-pad.active' ? pads.filter(p => p.classList.contains('active')) : pads;
      return new Proxy(list, { get(array, key, receiver) { if (/^\d+$/.test(String(key))) log('DOM list visit', { selector, index: Number(key) }); return Reflect.get(array, key, receiver); } });
    }, querySelector(selector) { log('DOM single query', { selector }); return pads.find(p => selector.endsWith('pad-' + p.dataset.drum)); }, body: { classList: classes('body') } };
  const context = { document, window: { devicePixelRatio: 1, addEventListener() {}, AudioContext: class { constructor() { throw Error('Audio forbidden'); } } },
    performance: { now: () => now }, getComputedStyle: () => ({ getPropertyValue: () => '' }),
    setTimeout: (fn, delay) => add('timer', fn, delay), clearTimeout: id => jobs.delete(id), requestAnimationFrame: fn => add('frame', fn, Infinity), cancelAnimationFrame: id => jobs.delete(id) };
  const engineSource = sources.engine ?? readFileSync(new URL('./drumEngine.js', import.meta.url), 'utf8');
  const mainSource = sources.main ?? readFileSync(new URL('../main.js', import.meta.url), 'utf8');
  const Engine = vm.runInNewContext(engineSource.replace('export class', 'class') + '\nDrumEngine', context);
  const App = vm.runInNewContext(mainSource.replace(/^import[^\n]*\n/gm, '').replace(/new App\(\);/, '') + '\nApp', context);
  const app = Object.create(App.prototype), audio = { ctx: { get currentTime() { return now / 1000; } },
    resume: () => log('fake resume'), play: type => log('fake strike', { type }), playMetronomeTick: (when, strong) => log('fake tick', { when, strong }), cancelMetronome: () => log('fake cancel') };
  const resultModal = element('result-modal'), changelogModal = element('changelog-modal'), practiceView = element('practice-view');
  resultModal.classList.add('hidden'); changelogModal.classList.add('hidden'); practiceView.classList.add('active');
  Object.assign(app, { currentInstrument: 'drum', drumAudio: audio, help: null, resultModal, changelogModal, practiceView,
    targetNoteName: getNode('target-note-name'), targetNoteInfo: getNode('target-note-info'), playedNoteName: getNode('played-note-name'), statAccuracy: getNode('stat-accuracy'), statProgress: getNode('stat-progress'), progressBar: { style: {} }, metroLight: getNode('metro-light'), midiNoteOffTimeouts: {}, pianoRoll: { stopAll() {}, highlightTarget() {}, clearTargets() {} } });
  const target = app.handleTargetNoteChanged.bind(app), stats = app.handleStatsChanged.bind(app);
  app.handleTargetNoteChanged = (...args) => { log('target callback', { target: args[0] }); target(...args); };
  app.handleStatsChanged = (...args) => { log('stats callback', { args }); stats(...args); };
  app.handleSongFinished = value => { results.push({ at: now, ...value }); log('result', { value }); };
  const literal = mainSource.match(/new DrumEngine\('drum-canvas', this\.drumAudio, (\{[\s\S]*?\n        \})\)/)?.[1];
  if (!literal) throw Error('Read actual drum callback wiring before running fixture');
  const options = vm.runInNewContext('(function(){return (' + literal + ');})', context).call(app);
  const e = new Engine('drum-canvas', audio, options); app.drumEngine = e;
  let noteList = [];
  Object.defineProperty(e, 'notesList', { get: () => noteList, set(list) { noteList = new Proxy(list, { get(array, key, receiver) { if (/^\d+$/.test(String(key))) log('note visit', { index: Number(key) }); return Reflect.get(array, key, receiver); } }); } });
  for (const method of ['loadSong', 'clockLoop', 'syncClock', 'update', 'updateTarget', 'scheduleMetronome', 'hit', 'draw', 'getOverallAccuracy', 'finish', 'stop']) {
    const original = e[method]; e[method] = function(...args) { stack.push(method); log('method', { method }); try { return original.apply(this, args); } finally { stack.pop(); } };
  }
  const load = (nextNotes = notes, nextMode = mode, end = maxBeat) => e.loadSong({ title: 'symbolic state', tempo: 60, maxBeat: end, notes: nextNotes }, nextMode, 60, true);
  load();
  const snapshot = () => ({ at: now, beat: e.currentBeat, playing: e.isPlaying, progress: e.playedNotesCount, total: e.totalNotesCount, score: e.score, combo: e.combo, maxCombo: e.maxCombo, accuracy: e.getOverallAccuracy(), nextName: app.targetNoteName.textContent, info: app.targetNoteInfo.textContent, playedName: app.playedNoteName.textContent, hud: {progress:app.statProgress.textContent,accuracy:app.statAccuracy.textContent,drumProgress:getNode('drum-stat-progress').textContent,score:getNode('drum-stat-score').textContent,combo:getNode('drum-stat-combo').textContent}, pads: pads.map(p => ({ type: p.dataset.drum, classes: p.classList.values() })), notes: e.notesList.map(n => ({ id: n.id, played: n.played, rating: n.rating })), timer: e.logicTimer, frame: e.frameId });
  return { e, app, audio, trace, jobs, results, snapshot, load, environment: context, phase: value => { phase = value; }, jump: value => { now = value; },
    hit: type => app.handleDrumHit(type), replacePads() { pads.forEach(p => p.disconnect()); pads = instrumentPads(newPads()); },
    run(until) { for (;;) { const next = [...jobs].filter(([, j]) => j.kind !== 'frame').sort((a, b) => a[1].due - b[1].due || a[0] - b[0])[0]; if (!next || next[1].due > until) break; jobs.delete(next[0]); now = Math.max(now, next[1].due); next[1].fn(); } now = Math.max(now, until); } };
}
