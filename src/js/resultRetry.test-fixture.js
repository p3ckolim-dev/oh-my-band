import { readFileSync } from 'node:fs';
import vm from 'node:vm';

// Actual App handlers/preparation + actual engine; tiny DOM, fake scheduler and non-audio component boundaries.
export function resultRetryRig({ loadSamul } = {}) {
  const trace = [], nodes = new Map(), jobs = new Map(); let serial = 0;
  const log = (kind, data = {}) => trace.push({ kind, ...data });
  const node = id => {
    if (nodes.has(id)) return nodes.get(id);
    const values = new Set(), listeners = new Map();
    const e = { id, style: {}, dataset: {}, textContent: '', className: '', hidden: false, inert: false, isConnected: true,
      classList: { add: (...xs) => xs.forEach(x => values.add(x)), remove: (...xs) => xs.forEach(x => values.delete(x)), contains: x => values.has(x), toggle(x, force) { const next = force ?? !values.has(x); if (next) values.add(x); else values.delete(x); return next; } },
      addEventListener(type, fn) { if (!listeners.has(type)) listeners.set(type, []); listeners.get(type).push(fn); },
      async fire(type, detail = {}) { for (const fn of listeners.get(type) ?? []) await fn({ target: e, ...detail }); },
      focus() { document.activeElement = e; log('normal product focus', { id }); },
      closest(selector) { for (let p = e; p; p = p.parentElement) if (selector === '[inert]' && p.inert) return p; return null; },
      querySelector(selector) {
        if (selector === 'button:not([hidden])') return [node('btn-modal-retry'), node('btn-modal-wait-retry'), node('btn-modal-lobby')].find(b => !b.hidden);
        if (selector === '.song-item') return node('first-song');
        return node(id + ':' + selector);
      },
      querySelectorAll(selector) {
        if (selector === '.selector-option') return (id === 'mode-selector' ? ['wait', 'tempo'] : ['mic', 'midi']).map(value => { const n = node(id + ':' + value); n.dataset[id === 'mode-selector' ? 'mode' : 'source'] = value; return n; });
        return [];
      }, setAttribute() {}, get offsetWidth() { return 1; }, getClientRects: () => [{ width: 44, height: 44 }] };
    nodes.set(id, e); return e;
  };
  const document = { getElementById: node, querySelector: node, querySelectorAll: () => [], addEventListener() {}, body: node('body'), activeElement: null };
  node('drum-canvas').parentElement = { getBoundingClientRect: () => ({ width: 600 }) };
  node('drum-canvas').getContext = () => new Proxy({}, { get: () => () => {} });
  const add = (fn, delay) => { const id = ++serial; jobs.set(id, { fn, delay }); return id; };
  const windowEvents = new Map();
  const context = { document, window: { devicePixelRatio: 1, addEventListener(type, fn) { if (!windowEvents.has(type)) windowEvents.set(type, []); windowEvents.get(type).push(fn); }, scrollTo: () => log('normal view scroll'), AudioContext: class { constructor() { throw Error('Native audio forbidden'); } } },
    __loadSamul: loadSamul,
    performance: { now: () => 0 }, getComputedStyle: () => ({ getPropertyValue: () => '' }), setTimeout: add, clearTimeout: id => jobs.delete(id), requestAnimationFrame: fn => add(fn, Infinity), cancelAnimationFrame: id => jobs.delete(id) };
  const main = readFileSync(new URL('../main.js', import.meta.url), 'utf8');
  const executable = loadSamul ? main.replace("import('./js/samul-entry.js')", '__loadSamul()') : main;
  const App = vm.runInNewContext(executable.replace(/^import[^\n]*\n/gm, '').replace('new App();', '') + '\nApp', context);
  const engine = readFileSync(new URL('./drumEngine.js', import.meta.url), 'utf8');
  const Engine = vm.runInNewContext(engine.replace('export class', 'class') + '\nDrumEngine', context);
  const app = Object.create(App.prototype); app.cacheElements();
  const song = { title: 'symbolic state', tempo: 90, maxBeat: 3, notes: [{ beat: 1, type: 'A' }, { beat: 2, type: 'B' }] };
  Object.assign(app, { currentSong: song, currentInstrument: 'drum', practiceMode: 'wait', isMetronomeSoundOn: false, sampleStatusEnabled: true, help: null, sheetController: null, audioDetector: null, midiNoteOffTimeouts: {},
    pianoRoll: { stopAll() {}, clearTargets() {} }, visualizer: { stop() {} }, drumAudio: { loaded: true, ctx: { currentTime: 0 }, resume() {}, play: type => log('fake strike', { type }), cancelMetronome: () => log('fake cancel') } });
  const literal = main.match(/new DrumEngine\('drum-canvas', this\.drumAudio, (\{[\s\S]*?\n        \})\)/)?.[1];
  if (!literal) throw Error('Actual engine callback wiring missing');
  const callbacks = vm.runInNewContext('(function(){return (' + literal + ');})', context).call(app);
  app.drumEngine = new Engine('drum-canvas', app.drumAudio, callbacks);
  const load = app.drumEngine.loadSong;
  app.drumEngine.loadSong = function(...args) { log('actual loadSong', { sameSong: args[0] === song, mode: args[1], targets: args[0].notes.length }); return load.apply(this, args); };
  app.ensureInstrument = async instrument => log('module/audio boundary', { instrument });
  for (const id of ['result-modal', 'changelog-modal']) node(id).classList.add('hidden');
  node('btn-play-pause-tempo').parentElement = app.practiceView;
  const html = readFileSync(new URL('../../index.html', import.meta.url), 'utf8');
  for (const id of ['btn-modal-retry', 'btn-modal-wait-retry']) node(id).textContent = html.match(new RegExp('id="' + id + '"[^>]*>([^<]+)'))[1];
  app.bindEvents();
  const snapshot = () => ({ sameSong: app.currentSong === song, mode: app.practiceMode, beat: app.drumEngine.currentBeat, judged: app.drumEngine.playedNotesCount, total: app.drumEngine.totalNotesCount,
    score: app.drumEngine.score, accuracySum: app.drumEngine.accuracySum, progress: app.statProgress.textContent, accuracy: app.statAccuracy.textContent,
    allUnplayed: app.drumEngine.notesList.every(n => !n.played), active: document.activeElement?.id, practiceInert: app.practiceView.inert, resultOpen: !app.resultModal.classList.contains('hidden'),
    review: node('modal-drum-review').textContent, waitRetryHidden: node('btn-modal-wait-retry').hidden, waitRetryText: node('btn-modal-wait-retry').textContent,
    playing: app.drumEngine.isPlaying, timer: app.drumEngine.logicTimer, frame: app.drumEngine.frameId });
  return { app, song, node, trace, jobs, environment: context, snapshot, fireWindow(type, event) { for (const fn of windowEvents.get(type) ?? []) fn(event); }, async prepare(mode) { app.practiceMode = mode; await app.startPractice(song); },
    show(mistakeMeasures = [1]) { app.showResultModal({ accuracy: 100, totalNotes: 2, playedCount: 2, hitCount: 2, score: 200, maxCombo: 2, mistakeMeasures }); } };
}
