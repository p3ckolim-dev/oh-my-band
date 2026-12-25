import { readFileSync } from 'node:fs';
import vm from 'node:vm';

export function cueRig({ notes = ['A', 'B'], sources = {}, frameDelay = Infinity } = {}) {
  const load = (name, url) => sources[name] ?? readFileSync(new URL(url, import.meta.url), 'utf8');
  let now = 1000, serial = 0, phase = 'prepare';
  const jobs = new Map(), trace = [], results = [];
  const record = (kind, data = {}) => trace.push({ at: now, phase, kind, ...data });
  const add = (kind, fn, delay) => { const id = ++serial; jobs.set(id, { kind, fn, due: now + delay }); record('reserve', { job: kind, id, due: now + delay }); return id; };
  function classes(name) {
    const values = new Set();
    return { add(...xs) { xs.forEach(x => values.add(x)); record('class add', { name, xs }); },
      remove(...xs) { xs.forEach(x => values.delete(x)); record('class remove', { name, xs }); },
      contains: x => values.has(x), values: () => [...values] };
  }
  const styles = name => new Proxy({}, { set(obj, key, value) { obj[key] = value; record('style write', { name, key, value }); return true; } });
  const text = name => { let value = '', className = ''; return { style: styles(name), get textContent() { return value; },
    set textContent(next) { value = next; record('text write', { name, value: next }); },
    get className() { return className; }, set className(next) { className = next; record('className write', { name, value: next }); } }; };
  const ui = Object.fromEntries(['target-note-caption', 'target-note-name', 'target-note-info', 'stat-accuracy', 'stat-progress', 'played-note-name'].map(n => [n, text(n)]));
  let scoreScroll = 0;
  const card = { scrollLeft: 0, get scrollTop() { record('layout read', { name: 'score scrollTop' }); return scoreScroll; },
    set scrollTop(v) { scoreScroll = v; record('scroll write', { name: 'score', value: v }); },
    getBoundingClientRect() { record('layout read', { name: 'score rect' }); return { left: 0, top: 0, bottom: 200 }; } };
  const svg = notes.map((_, i) => ({ classList: classes('svg' + i), closest: () => card,
    getBoundingClientRect() { record('layout read', { name: 'svg rect', index: i }); const top = (i === 1 ? 240 : 60) - scoreScroll; return { left: 100 + 100 * i, top, bottom: top + 30, width: 20, height: 30 }; } }));
  const cursor = { classList: classes('cursor'), style: styles('cursor'),
    get offsetWidth() { record('layout read', { name: 'cursor width' }); return 36; },
    get offsetHeight() { record('layout read', { name: 'cursor flush' }); return 40; } };
  const keys = ['A', 'B'].map((name, i) => ({ name, classList: classes('key' + name),
    get offsetLeft() { record('layout read', { name: 'key left', key: name }); return i * 600; },
    get offsetWidth() { record('layout read', { name: 'key width', key: name }); return 44; } }));
  let keyScroll = 0;
  const keyboard = { get clientWidth() { record('layout read', { name: 'keyboard width' }); return 250; },
    get scrollLeft() { record('layout read', { name: 'keyboard scrollLeft' }); return keyScroll; },
    set scrollLeft(v) { keyScroll = v; record('scroll write', { name: 'keyboard', value: v }); },
    querySelector(selector) { record('key query', { selector }); return selector === '.piano-key.target' ? keys.find(k => k.classList.contains('target')) : keys.find(k => selector.includes(`"${k.name}"`)); },
    querySelectorAll() { record('keys query'); return keys.filter(k => k.classList.contains('target')); } };
  const document = { getElementById: id => id === 'playback-cursor' ? cursor : ui[id] ?? { closest: () => card },
    querySelectorAll(selector) { record('svg query', { selector }); return selector.endsWith('.abcjs-target') ? svg.filter(n => n.classList.contains('abcjs-target')) : svg; } };
  const context = { document, performance: { now: () => now }, setTimeout: (fn, delay) => add('timer', fn, delay), clearTimeout: id => jobs.delete(id),
    requestAnimationFrame: fn => add('frame', fn, frameDelay), cancelAnimationFrame: id => jobs.delete(id),
    getComputedStyle: () => ({ ...cursor.style }),
    window: { AudioContext: class { constructor() { throw Error('Audio forbidden in cue models'); } } } };
  const strip = s => s.replace(/^import[^\n]*\n/gm, '');
  const P = vm.runInNewContext(strip(load('piano', './pianoRoll.js')).replace('export class', 'class') + '\nPianoRoll', context);
  const C = vm.runInNewContext(strip(load('sheet', './sheetMusic.js')).replace('export class', 'class') + '\nSheetMusicController', context);
  const mainSource = load('main', '../main.js');
  const App = vm.runInNewContext(strip(mainSource).replace(/new App\(\);/, '') + '\nApp', { ...context, PianoRoll: P });
  const piano = Object.create(P.prototype); piano.container = keyboard;
  const app = Object.create(App.prototype);
  Object.assign(app, { currentInstrument: 'piano', pianoRoll: piano, targetNoteName: ui['target-note-name'], targetNoteInfo: ui['target-note-info'],
    statAccuracy: ui['stat-accuracy'], statProgress: ui['stat-progress'], progressBar: { style: styles('progress bar') }, playedNoteName: ui['played-note-name'] });
  const actualTarget = app.handleTargetNoteChanged.bind(app), actualStats = app.handleStatsChanged.bind(app);
  app.handleTargetNoteChanged = (target, options) => { record('target callback', { name: target?.name ?? null, options }); actualTarget(target, options); };
  app.handleStatsChanged = (...args) => { record('stats callback', { args }); actualStats(...args); };
  app.handleSongFinished = stats => results.push({ at: now, ...stats }); // Modal/hardware shutdown is outside this DOM model.
  app.handleMetronomeTick = () => {};
  app.handleDemoPlayNote = () => { throw Error('Demo playback forbidden'); };
  const optionLiteral = mainSource.match(/new SheetMusicController\('sheet-music-container', (\{[\s\S]*?\n        \})\)/)?.[1];
  if (!optionLiteral) throw Error('Read the actual main callback wiring before using the fixture');
  const options = vm.runInNewContext('(function(){return (' + optionLiteral + ');})', context).call(app);
  const c = new C('score', options);
  c.mode = 'tempo'; c.tempoBPM = 100;
  c.notes = notes.map(name => ({ midi: name, name, duration: .25 })); // Symbolic identifiers, no music or audio.
  c.playClickSound = strong => record('fake click', { index: c.currentIndex, strong });
  c.highlightTargetNote(); c.publishStats();
  ui['played-note-name'].textContent = 'held input'; piano.highlightPlay('A', 'correct');
  const snapshot = () => ({ at: now, index: c.currentIndex, attempts: c.notesPlayed, correct: c.correctNotesPlayed, accuracy: c.accuracy,
    deadline: c.tempoWindowEnd, timer: c.tempoTimer, frame: c.tempoFrame, playing: c.isTempoPlaying,
    progress: ui['stat-progress'].textContent, name: ui['target-note-name'].textContent, played: ui['played-note-name'].textContent,
    orange: keys.filter(k => k.classList.contains('target')).map(k => k.name), keys: keys.map(k => ({ name: k.name, classes: k.classList.values() })),
    svgTarget: svg.flatMap((n, i) => n.classList.contains('abcjs-target') ? [i] : []), scroll: keyScroll });
  return { c, app, piano, jobs, trace, results, keys, ui, cursor, snapshot,
    phase: name => { phase = name; }, jump: at => { now = at; }, now: () => now,
    run(until, frames = false) { for (;;) { const next = [...jobs].filter(([, j]) => frames || j.kind !== 'frame').sort((a, b) => a[1].due - b[1].due || a[0] - b[0])[0]; if (!next || next[1].due > until) break; jobs.delete(next[0]); now = Math.max(now, next[1].due); next[1].fn(); } now = Math.max(now, until); },
    flushFrame() { const next = [...jobs].find(([, j]) => j.kind === 'frame'); if (next) { jobs.delete(next[0]); next[1].fn(); } },
    setScroll: value => { keyScroll = value; } };
}
