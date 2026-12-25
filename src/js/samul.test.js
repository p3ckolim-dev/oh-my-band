import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { SamulController, SamulView, SAMUL_ROLES } from './samul.js';
import { resultRetryRig } from './resultRetry.test-fixture.js';

const evidence = {};
after(() => { if (process.env.SAMUL_EVIDENCE) writeFileSync(process.env.SAMUL_EVIDENCE, JSON.stringify(evidence, null, 2) + '\n'); });
function clock() {
  let time = 1000, id = 0; const jobs = new Map();
  return { now: () => time, jobs, schedule(fn, ms) { jobs.set(++id, { fn, due: time + ms }); return id; }, cancel: key => jobs.delete(key),
    run(until) { while (true) { const first = [...jobs].sort((a, b) => a[1].due - b[1].due)[0]; if (!first || first[1].due > until) break; jobs.delete(first[0]); time = Math.max(time, first[1].due); first[1].fn(); } time = Math.max(time, until); },
    late(until) { time = until; const first = [...jobs][0]; if (first) { jobs.delete(first[0]); first[1].fn(); } } };
}
function rig() { const c = clock(), changes = [], results = [], e = new SamulController({ ...c, onChange: s => changes.push(s), onFinish: s => results.push(s) }); return { c, e, changes, results }; }
const flush = async () => { for (let i = 0; i < 10; i++) await Promise.resolve(); };

for (const role of SAMUL_ROLES) test(`${role.name}: only four user signals count; twelve automatic cues never score`, () => {
  const r = rig(); r.e.load(role.id); r.e.start(); r.c.run(3400);
  assert.equal(r.e.phase, 'waiting'); assert.equal(r.e.autoCount, 3); assert.equal(r.e.correct, 0);
  r.c.run(5000); assert.equal(r.e.autoCount, 3); assert.equal(r.results.length, 0);
  r.e.press('◇'); assert.equal(r.e.wrong, 1); assert.equal(r.e.correct, 0); assert.equal(r.e.snapshot().score, 0);
  for (let i = 0; i < 4; i++) {
    r.e.press(r.e.snapshot().target); r.e.press(r.e.snapshot().target);
    if (i < 3) r.c.run(r.e.due);
  }
  assert.equal(r.results.length, 1); assert.equal(r.results[0].score, 400);
  assert.equal(r.results[0].accuracy, 80); assert.equal(r.results[0].totalNotes, 4);
  assert.equal(r.e.autoCount, 12); assert.equal(r.c.jobs.size, 0);
  evidence[role.id] = { final: r.e.snapshot(), result: r.results[0], changes: r.changes };
});

test('late preparation derives the original grid, one late transition preserves every user target', () => {
  const r = rig(); r.e.load('buk'); r.e.start(); r.c.late(2700);
  assert.equal(r.e.prep, 1); assert.equal(r.e.due, 3400);
  r.c.late(9000); assert.equal(r.e.phase, 'waiting'); assert.equal(r.e.cue, 1);
  r.e.press('●'); const due = r.e.due; assert.equal(due, 9800);
  r.c.late(14000); assert.equal(r.e.index, 1); assert.equal(r.e.correct, 1); assert.equal(r.e.autoCount, 6);
  assert.equal(r.c.jobs.size, 0); evidence.late = { due, state: r.e.snapshot() };
});

test('pause/resume preserves position and scores; load/stop invalidate captured old timers', () => {
  const r = rig(); r.e.load('jing'); r.e.start(); const old = [...r.c.jobs.values()][0].fn;
  r.c.run(1200); r.e.pause(); assert.equal(r.c.jobs.size, 0);
  r.c.run(5200); old(); assert.equal(r.e.phase, 'paused');
  r.e.start(); assert.equal(r.e.due, 5800); r.c.run(7400); assert.equal(r.e.phase, 'waiting');
  r.e.press('●'); const next = [...r.c.jobs.values()][0].fn; r.e.load('janggu'); next();
  assert.equal(r.e.phase, 'idle'); assert.equal(r.e.correct, 0); assert.equal(r.e.autoCount, 0);
  r.e.start(); const cancelled = [...r.c.jobs.values()][0].fn; r.e.stop(); cancelled();
  assert.equal(r.e.phase, 'idle'); assert.equal(r.c.jobs.size, 0); assert.equal(r.results.length, 0);
});

async function appRig({ pending = false } = {}) {
  const c = clock(); let resolve, reject;
  const module = new Promise((yes, no) => { resolve = yes; reject = no; });
  const r = resultRetryRig({ loadSamul: () => module }); delete r.app.ensureInstrument;
  globalThis.window = r.environment.window; globalThis.document = r.environment.document;
  let elementId = 0, listText = '';
  r.environment.document.createElement = tag => { const n = r.node(`created-${tag}-${++elementId}`); return n; };
  r.app.songsListContainer.children = [];
  r.app.songsListContainer.appendChild = n => { r.app.songsListContainer.children.push(n); n.parentElement = r.app.songsListContainer; };
  Object.defineProperty(r.app.songsListContainer, 'textContent', { get: () => listText, set(value) { listText = value; r.app.songsListContainer.children = []; } });
  const cards = SAMUL_ROLES.map(role => { const n = r.node('role-' + role.id); n.dataset.role = role.id; return n; });
  const pads = ['●', '◇'].map((shape, i) => { const n = r.node('samul-pad-' + i); n.dataset.shape = shape;
    const captures = new Set(); n.setPointerCapture = id => captures.add(id); n.hasPointerCapture = id => captures.has(id); n.releasePointerCapture = id => captures.delete(id); return n; });
  r.app.samulArea.querySelectorAll = selector => selector === '.samul-pad' ? pads : cards;
  r.app.samulArea.querySelector = selector => r.node(selector);
  class BoundController extends SamulController { constructor(options) { super({ ...options, ...c }); } }
  const exports = { SamulController: BoundController, SamulView, SAMUL_ROLES };
  r.app.currentInstrument = 'samul'; r.app.practiceMode = 'wait';
  r.app.handleInstrumentChanged();
  if (!pending) { resolve(exports); await flush(); }
  return { ...r, c, pads, cards, resolve: () => resolve(exports), reject, async prepare(role = 'buk') { await r.app.startPractice({ title: '무음 시각 연습', role, tempo: 90 }); },
    event: data => ({ preventDefault() {}, stopPropagation() {}, ...data }) };
}

test('actual App/controller/view route pointer correction, result and same-role retry without audio', async () => {
  const r = await appRig(); await r.prepare(); await r.node('btn-play-pause-tempo').fire('click'); r.c.run(3400);
  const event = r.event({ pointerType: 'mouse', button: 0, pointerId: 1 });
  await r.pads[1].fire('pointerdown', event); await r.pads[1].fire('pointerdown', event);
  assert.equal(r.app.samulController.wrong, 1); assert.equal(r.app.samulController.correct, 0);
  await r.pads[1].fire('pointercancel', event); assert.equal(r.app.samulView.held.size, 0);
  await r.pads[0].fire('pointerdown', event); assert.equal(r.app.samulController.correct, 1);
  assert.ok(r.pads[0].classList.contains('pressed')); await r.pads[0].fire('pointerup', event);
  await r.pads[0].fire('click', { detail: 1 }); assert.equal(r.app.samulController.correct, 1);
  for (let i = 1; i < 4; i++) { r.c.run(r.app.samulController.due); const pad = r.pads[i % 2]; await pad.fire('pointerdown', event); await pad.fire('pointerup', event); }
  assert.equal(r.app.modalProgress.textContent, '4 / 4'); assert.equal(r.app.modalAccuracy.textContent, '80%');
  assert.match(r.node('modal-drum-review').textContent, /오입력 1회/); assert.ok(r.node('btn-modal-wait-retry').hidden);
  assert.equal(r.c.jobs.size, 0); await r.node('btn-modal-retry').fire('click');
  assert.equal(r.app.currentSong.role, 'buk'); assert.equal(r.app.samulController.correct, 0);
  assert.equal(r.app.samulController.wrong, 0); assert.equal(r.app.samulController.phase, 'idle');
  assert.equal(r.environment.document.activeElement.id, 'btn-play-pause-tempo');
  evidence.appResultRetry = { state: r.app.samulController.snapshot(), audioCalls: r.trace.filter(x => x.kind === 'fake strike').length };
});

test('App keyboard mapping, native pad repeat and help gating never route to piano/drum or score on release', async () => {
  const r = await appRig(); await r.prepare(); r.app.toggleMetronome(); r.c.run(3400);
  const target = { closest: () => null }, event = code => r.event({ code, target, repeat: false });
  r.app.help = { isOpen: true, close() {} }; r.fireWindow('keydown', event('KeyF')); assert.equal(r.app.samulController.correct, 0);
  r.app.help.isOpen = false; r.fireWindow('keydown', event('KeyF'));
  r.fireWindow('keydown', { ...event('KeyF'), repeat: true }); assert.equal(r.app.samulController.correct, 1);
  r.fireWindow('keyup', event('KeyF')); assert.equal(r.app.samulView.held.size, 0);
  r.c.run(r.app.samulController.due); await r.pads[1].fire('keydown', r.event({ code: 'Enter', repeat: false }));
  await r.pads[1].fire('keydown', r.event({ code: 'Enter', repeat: true })); assert.equal(r.app.samulController.correct, 2);
  await r.pads[1].fire('keyup', r.event({ code: 'Enter' })); assert.equal(r.app.samulView.held.size, 0);
  r.app.handlePlayedNote(60); r.app.handleMidiNoteOn(60, 1); r.app.handleMidiNoteOff(60);
  assert.equal(r.app.samulController.correct, 2); assert.equal(r.trace.filter(x => x.kind === 'fake strike').length, 0);
  r.app.toggleMetronome(); assert.equal(r.c.jobs.size, 0); assert.equal(r.app.samulView.held.size, 0);
  r.app.stopPractice(); assert.equal(r.app.samulController.phase, 'idle');
});

test('late module success/rejection and queued role preparation cannot overwrite a newer instrument or home', async () => {
  for (const outcome of ['resolve', 'reject']) {
    const r = await appRig({ pending: true }); const oldMarkup = r.app.songsListContainer.textContent;
    r.app.currentInstrument = 'drum'; r.app.stopPractice(); r[outcome](Error('fake module failure')); await flush();
    assert.equal(r.app.currentInstrument, 'drum'); assert.equal(r.app.songsListContainer.textContent, oldMarkup);
    assert.equal(r.app.practiceView.classList.contains('active'), false);
  }
  const r = await appRig({ pending: true }); const preparation = r.app.startPractice({ title: 'shape', role: 'buk', tempo: 90 });
  r.app.stopPractice(); r.resolve(); await preparation; await flush();
  assert.equal(r.app.currentSong, null); assert.equal(r.app.practiceView.classList.contains('active'), false);
  assert.equal(r.app.samulController.phase, 'idle'); assert.equal(r.c.jobs.size, 0);
});

test('module failure exposes a user retry; no audio/device/network APIs or preload exist in the feature', async () => {
  const r = await appRig({ pending: true }); r.reject(Error('fake import failure')); await flush();
  assert.equal(r.app.samulModule, null);
  assert.equal(r.app.songsListContainer.children[0].textContent, '역할 준비 실패 · 다시 준비');
  const moduleSource = readFileSync(new URL('./samul.js', import.meta.url), 'utf8');
  assert.doesNotMatch(moduleSource, /\b(?:AudioContext|createOscillator|createBufferSource|getUserMedia|requestMIDIAccess|fetch)\b/);
  const main = readFileSync(new URL('../main.js', import.meta.url), 'utf8');
  assert.match(main, /instrument === 'samul'[\s\S]*?import\('\.\/js\/samul\.js'\)/);
});
