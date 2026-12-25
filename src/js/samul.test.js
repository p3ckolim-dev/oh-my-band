import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { SamulController, createSamul, SAMUL_ROLES } from './samul.js';
import { samulAudioRig } from './samulAudio.test-fixture.js';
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

function untilMine(r) {
  for (let i = 0; i < 20 && r.e.phase !== 'waiting' && r.e.phase !== 'finished'; i++) r.c.run(r.e.due);
}
function finishFlow(r) {
  for (let i = 0; i < 24 && r.e.phase !== 'finished'; i++) {
    if (r.e.phase === 'waiting') r.e.press(r.e.snapshot().target);
    else r.c.run(r.e.due);
  }
}

for (const role of SAMUL_ROLES) test(`${role.name}: common sixteen-turn handoff counts only this role's four replies`, () => {
  const r = rig(); r.e.load(role.id); r.e.start(); r.e.press('●'); assert.equal(r.e.snapshot().attempts, 0);
  r.c.run(3400);
  while (r.e.phase === 'automatic') {
    const before = r.e.snapshot(); r.e.press('●'); r.e.press('◇');
    assert.equal(r.e.snapshot().attempts, 0); assert.equal(r.e.snapshot().score, 0);
    assert.equal(r.e.autoCounts[before.currentRole.id], 1); r.c.run(r.e.due);
  }
  const firstTurn = r.e.turn; assert.equal(firstTurn, SAMUL_ROLES.indexOf(role));
  const first = r.e.snapshot(); r.c.run(r.c.now() + 1600); assert.equal(r.e.turn, firstTurn); assert.equal(r.c.jobs.size, 0);
  r.e.press(first.target === '●' ? '◇' : '●'); assert.equal(r.e.wrong, 1); assert.equal(r.e.correct, 0);
  finishFlow(r);
  assert.equal(r.results.length, 1); assert.equal(r.results[0].score, 400); assert.equal(r.results[0].accuracy, 80);
  assert.equal(r.e.cue, 16); assert.equal(r.e.snapshot().autoCount, 12); assert.equal(r.c.jobs.size, 0);
  for (const other of SAMUL_ROLES) assert.equal(r.e.autoCounts[other.id], other.id === role.id ? 0 : 4);
  assert.equal(r.e.snapshot().attempts, 5); assert.equal(new Set(Object.values(r.e.signals)).size, 2);
  evidence[role.id] = { firstTurn, first, final: r.e.snapshot(), result: r.results[0], changes: r.changes };
});

test('late callbacks preserve each handoff and user cue without a catch-up burst', () => {
  const r = rig(); r.e.load('buk'); r.e.start(); r.c.late(2700);
  assert.equal(r.e.prep, 1); assert.equal(r.e.due, 3400);
  r.c.late(9000); assert.equal(r.e.turn, 0); assert.equal(r.e.phase, 'automatic'); assert.equal(r.e.due, 9800);
  r.c.late(14000); assert.equal(r.e.turn, 1); assert.equal(r.e.due, 14600);
  r.c.late(20000); assert.equal(r.e.turn, 2); assert.equal(r.e.phase, 'waiting');
  assert.equal(r.e.cue, 3); assert.equal(r.e.autoCounts.kkwaenggwari, 1); assert.equal(r.e.autoCounts.janggu, 1);
  assert.equal(r.e.correct, 0); assert.equal(r.c.jobs.size, 0);
  r.e.press(r.e.snapshot().target); assert.equal(r.e.due, 20200);
  r.c.late(50000); assert.equal(r.e.turn, 3); assert.equal(r.e.autoCounts.jing, 1); assert.equal(r.c.jobs.size, 1);
  evidence.late = { state: r.e.snapshot(), nextDue: r.e.due };
});

test('pause in automatic or own turn freezes counts and invalidates old timers through retry/load/finish', () => {
  const r = rig(); r.e.load('jing'); r.e.start(); const old = [...r.c.jobs.values()][0].fn;
  r.c.run(1200); r.e.pause(); r.c.run(5200); old(); assert.equal(r.e.phase, 'paused');
  assert.doesNotMatch(r.e.snapshot().feedback, /누르/); r.e.start(); assert.equal(r.e.due, 5800);
  r.c.run(7400); const automatic = [...r.c.jobs.values()][0].fn; const counts = { ...r.e.autoCounts };
  r.e.pause(); r.c.run(10000); automatic(); assert.deepEqual(r.e.autoCounts, counts);
  r.e.start(); untilMine(r); assert.equal(r.e.turn, 3);
  r.e.pause(); r.e.press('◇'); assert.equal(r.e.snapshot().attempts, 0); r.e.start();
  r.e.press(r.e.snapshot().target); const next = [...r.c.jobs.values()][0].fn; r.e.load('janggu'); next();
  assert.equal(r.e.phase, 'idle'); assert.equal(r.e.correct, 0); assert.equal(r.e.snapshot().autoCount, 0);
  r.e.start(); const cancelled = [...r.c.jobs.values()][0].fn; r.e.stop(); cancelled(); assert.equal(r.c.jobs.size, 0);
  r.e.load('kkwaenggwari'); r.e.start(); finishFlow(r); const final = r.e.snapshot();
  cancelled(); r.e.press('●'); assert.deepEqual(r.e.snapshot(), final); assert.equal(r.results.length, 1);
});

async function appRig({ pending = false, audio } = {}) {
  const c = clock(); if (typeof audio === 'function') audio = audio(c); let resolve, reject;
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
  r.node('modal-song-label').textContent = '연주한 곡'; r.node('btn-modal-lobby').textContent = '곡 선택';
  const exports = { createSamul: app => createSamul(app, { ...c, audio }) };
  r.app.currentInstrument = 'samul'; r.app.practiceMode = 'wait';
  r.app.handleInstrumentChanged();
  if (!pending) { resolve(exports); await flush(); }
  return { ...r, c, pads, cards, untilMine() { untilMine({ c, e: r.app.samulController }); }, finishFlow() { finishFlow({ c, e: r.app.samulController }); }, resolve: () => resolve(exports), reject, async prepare(role = 'buk') { await r.app.startPractice({ title: '무음 시각 연습', role, tempo: 90 }); },
    event: data => ({ preventDefault() {}, stopPropagation() {}, ...data }) };
}

test('actual App/controller/view route pointer correction, result and same-role retry without audio', async () => {
  const r = await appRig(); await r.prepare(); await r.node('btn-play-pause-tempo').fire('click'); r.c.run(3400); r.untilMine();
  const firstCards = r.cards.map(card => ({ role: card.dataset.role, signal: card.querySelector('.samul-signal').textContent,
    owner: card.querySelector('.samul-owner').textContent, current: card.dataset.current }));
  assert.deepEqual(firstCards.map(c => c.signal), ['●', '◇', '●', '—']);
  assert.deepEqual(firstCards.map(c => c.owner), ['자동 1', '자동 1', '내 역할', '자동 0']);
  assert.deepEqual(firstCards.map(c => c.current), ['false', 'false', 'true', 'false']);
  const event = r.event({ pointerType: 'mouse', button: 0, pointerId: 1 });
  await r.pads[1].fire('pointerdown', event); await r.pads[1].fire('pointerdown', event);
  assert.equal(r.app.samulController.wrong, 1); assert.equal(r.app.samulController.correct, 0);
  await r.pads[1].fire('pointercancel', event); assert.equal(r.app.samulView.held.size, 0);
  await r.pads[0].fire('pointerdown', event); assert.equal(r.app.samulController.correct, 1);
  assert.ok(r.pads[0].classList.contains('pressed')); await r.pads[0].fire('pointerup', event);
  await r.pads[0].fire('click', { detail: 1 }); assert.equal(r.app.samulController.correct, 1);
  for (let i = 1; i < 4; i++) { r.untilMine(); const pad = r.pads[i % 2]; await pad.fire('pointerdown', event); await pad.fire('pointerup', event); }
  r.finishFlow();
  assert.equal(r.app.modalProgress.textContent, '4 / 4'); assert.equal(r.app.modalAccuracy.textContent, '80%');
  assert.match(r.node('modal-drum-review').textContent, /오입력 1/); assert.ok(r.node('btn-modal-wait-retry').hidden);
  assert.equal(r.c.jobs.size, 0); await r.node('btn-modal-retry').fire('click');
  assert.equal(r.app.currentSong.role, 'buk'); assert.equal(r.app.samulController.correct, 0);
  assert.equal(r.app.samulController.wrong, 0); assert.equal(r.app.samulController.phase, 'idle');
  assert.equal(r.environment.document.activeElement.id, 'btn-play-pause-tempo');
  evidence.appResultRetry = { firstCards, state: r.app.samulController.snapshot(), audioCalls: r.trace.filter(x => x.kind === 'fake strike').length };
});

test('App keyboard mapping, native pad repeat and help gating never route to piano/drum or score on release', async () => {
  const r = await appRig(); await r.prepare(); r.app.toggleMetronome(); r.c.run(3400); r.untilMine();
  const target = { closest: () => null }, event = code => r.event({ code, target, repeat: false });
  r.app.help = { isOpen: true, close() {} }; r.fireWindow('keydown', event('KeyF')); assert.equal(r.app.samulController.correct, 0);
  r.app.help.isOpen = false; r.fireWindow('keydown', event('KeyF'));
  r.fireWindow('keydown', { ...event('KeyF'), repeat: true }); assert.equal(r.app.samulController.correct, 1);
  r.fireWindow('keyup', event('KeyF')); assert.equal(r.app.samulView.held.size, 0);
  r.untilMine(); await r.pads[1].fire('keydown', r.event({ code: 'Enter', repeat: false }));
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

test('module failure exposes a user retry; the view delegates optional audio and retains no device/network API', async () => {
  const r = await appRig({ pending: true }); r.reject(Error('fake import failure')); await flush();
  assert.equal(r.app.samulModule, null);
  assert.equal(r.app.songsListContainer.children[0].textContent, '역할 준비 실패 · 다시 준비');
  const moduleSource = readFileSync(new URL('./samul.js', import.meta.url), 'utf8');
  assert.doesNotMatch(moduleSource, /\b(?:AudioContext|createOscillator|createBufferSource|getUserMedia|requestMIDIAccess|fetch)\b/);
  const main = readFileSync(new URL('../main.js', import.meta.url), 'utf8');
  assert.match(main, /instrument === 'samul'[\s\S]*?import\('\.\/js\/samul-entry\.js'\)/);
});

test('early held pointer/key input is unscored and must release before the later own turn', async () => {
  const r = await appRig(); await r.prepare(); r.app.toggleMetronome(); r.c.run(3400);
  const event = r.event({ pointerType: 'mouse', button: 0, pointerId: 7 });
  await r.pads[0].fire('pointerdown', event); assert.equal(r.app.samulController.snapshot().attempts, 0);
  assert.equal(r.app.samulController.autoCounts.kkwaenggwari, 1); r.untilMine();
  await r.pads[0].fire('pointerdown', event); assert.equal(r.app.samulController.correct, 0);
  await r.pads[0].fire('pointercancel', event); assert.equal(r.app.samulView.held.size, 0);
  await r.pads[0].fire('pointerdown', event); await r.pads[0].fire('pointerup', event);
  assert.equal(r.app.samulController.correct, 1);
  for (const card of r.cards) assert.equal(Number(card.dataset.autoCount), r.app.samulController.autoCounts[card.dataset.role]);
  r.app.stopPractice(); const before = r.app.samulController.snapshot(); r.c.run(r.c.now() + 10000);
  assert.deepEqual(r.app.samulController.snapshot(), before);
});

test('lazy result labels are role-specific and restore the exact existing piano/drum labels', async () => {
  const r = await appRig(); await r.prepare(); r.app.toggleMetronome(); r.finishFlow();
  assert.equal(r.node('modal-song-label').textContent, '내 역할');
  assert.equal(r.app.btnModalLobby.textContent, '역할 선택'); assert.equal(r.app.btnModalRetry.textContent, '같은 역할 다시 · 무음');
  for (const instrument of ['drum', 'piano']) {
    r.app.currentInstrument = instrument;
    r.app.showResultModal({ accuracy: 100, totalNotes: 2, hitCount: 2, playedCount: 2, score: 200, maxCombo: 2, mistakeMeasures: [] });
    assert.equal(r.node('modal-song-label').textContent, '연주한 곡');
    assert.equal(r.app.btnModalLobby.textContent, '곡 선택'); assert.equal(r.app.btnModalRetry.textContent, '처음부터 다시 연습');
  }
});

test('initial shared CSS owns feature styles while JS and role help remain lazy', () => {
  const entry = readFileSync(new URL('./samul-entry.js', import.meta.url), 'utf8');
  assert.doesNotMatch(entry, /import.*\.css/);
  assert.match(entry, /export \{ createSamul \} from '\.\/samul\.js'/);
  const main = readFileSync(new URL('../main.js', import.meta.url), 'utf8');
  assert.equal((main.match(/import '\.\/css\/samul\.css'/g) || []).length, 1);
  assert.match(main, /import\('\.\/js\/samul-entry\.js'\)/);
  const styles = readFileSync(new URL('../css/samul.css', import.meta.url), 'utf8');
  assert.match(styles, /\.samul-board/); assert.match(styles, /\.samul-pad/);
  const shared = readFileSync(new URL('../css/stage-one.css', import.meta.url), 'utf8');
  assert.doesNotMatch(shared, /\.samul-board|\.samul-pad|\.samul-heading/);
  assert.match(shared, /\.samul-area\[hidden\]/);
  const info = readFileSync(new URL('./infoTip.js', import.meta.url), 'utf8');
  assert.match(info, /dataset\.samulHelp/); assert.doesNotMatch(info, /자동 표시는 점수/);
});


test('sound button actual App/view route is independent of start/score, cancels pending and resets on result/retry/exit', async () => {
  let audio;
  const r = await appRig({ audio: c => (audio = samulAudioRig({ initial: 'suspended', now: c.now })) }); await r.prepare();
  const sound = r.app.samulView.sound, button = r.app.samulView.soundButton;
  await button.fire('click'); assert.equal(audio.pending.length, 1); assert.equal(button.textContent, '소리 취소');
  assert.equal(r.app.samulController.phase, 'idle'); assert.equal(r.app.samulController.snapshot().attempts, 0);
  await button.fire('keydown', r.event({ code: 'Enter', repeat: true })); assert.equal(audio.pending.length, 1);
  await button.fire('click'); audio.pending[0].resolve(); await flush(); assert.equal(sound.enabled, false); assert.equal(button.textContent, '소리 켜기');
  await button.fire('click'); assert.equal(sound.enabled, true); assert.equal(button.textContent, '소리 끄기');
  r.app.help = { isOpen: true, close() {} }; await button.fire('click'); assert.equal(sound.enabled, true); r.app.help.isOpen = false;
  r.app.toggleMetronome(); r.finishFlow(); assert.equal(sound.enabled, false); assert.equal(sound.voices.size, 0); assert.equal(button.textContent, '소리 켜기');
  await r.node('btn-modal-retry').fire('click'); assert.equal(r.app.samulController.snapshot().attempts, 0); assert.equal(sound.enabled, false);
  await button.fire('click'); assert.equal(sound.enabled, true); r.app.stopPractice(); assert.equal(sound.enabled, false);
  audio.ctx.state = 'suspended'; await r.prepare(); await button.fire('click'); const pending = audio.pending.at(-1);
  r.app.currentInstrument = 'drum'; r.app.stopPractice(); pending.reject(Error('old rejected')); await flush(); assert.equal(sound.enabled, false); assert.equal(sound.status, 'muted');
  evidence.soundButton = { trace: audio.trace, finalStatus: sound.status, finalState: r.app.samulController.snapshot() };
});


test('result separates previous synth feedback from muted retry and supplies concise device help', async () => {
  const r = await appRig({ audio: c => samulAudioRig({ now: c.now }) }); await r.prepare('jing');
  await r.app.samulView.soundButton.fire('click'); r.app.toggleMetronome(); r.finishFlow();
  assert.equal(r.app.modalPracticeMode.textContent, '도형 차례 연습'); assert.equal(r.app.modalSongComposer.textContent, '합성음으로 연습');
  assert.equal(r.app.btnModalRetry.textContent, '같은 역할 다시 · 무음'); assert.equal(r.app.samulView.sound.enabled, false);
  const help = r.node('play-help').dataset; assert.match(help.samulHelpTouch, /같은 모양 탭/); assert.match(help.samulHelp, /F\/J/); assert.match(help.samulHelp, /Enter/);
  assert.ok(help.samulHelpTouch.length < 40); assert.ok(help.samulHelp.length < 60);
  await r.app.btnModalRetry.fire('click'); assert.equal(r.app.samulController.correct, 0); assert.equal(r.app.samulView.sound.enabled, false); assert.equal(r.environment.document.activeElement.id, 'btn-play-pause-tempo');
  r.app.toggleMetronome(); r.finishFlow(); assert.equal(r.app.modalSongComposer.textContent, '무음으로 연습');
  evidence.resultMode = { mode: r.app.modalPracticeMode.textContent, composer: r.app.modalSongComposer.textContent, help };
});

test('actual App stage button is display-only through help, correction, pause, result and retry', async () => {
  const r = await appRig(); await r.prepare();
  const stage = r.app.samulView.stage, pulses = [], displays = [];
  r.environment.window.innerWidth = 390; r.environment.window.innerHeight = 844;
  stage.load = () => Promise.resolve({ createSamulStage: () => ({ metrics: {}, update: s => displays.push(s.currentRole.id), pulse: (role, key) => pulses.push({ role, key }), dispose() {} }) });
  await r.node('btn-play-pause-tempo').fire('click'); r.untilMine();
  r.app.help = { isOpen: true, close() { this.isOpen = false; } }; await r.node('#samul-stage-toggle').fire('click'); assert.equal(stage.requested, false);
  r.app.help.isOpen = false; await r.node('#samul-stage-toggle').fire('click'); await flush(); assert.equal(stage.requested, true);
  assert.equal(r.app.samulController.correct, 0); assert.equal(r.app.samulController.wrong, 0);
  const event = r.event({ pointerType: 'mouse', button: 0, pointerId: 1 });
  await r.pads[1].fire('pointerdown', event); await r.pads[1].fire('pointerup', event);
  await r.pads[0].fire('pointerdown', event); await r.pads[0].fire('pointerup', event);
  assert.equal(pulses.length, 2); assert.equal(r.app.samulController.correct, 1); assert.equal(r.app.samulController.wrong, 1);
  await r.node('btn-play-pause-tempo').fire('click'); assert.equal(stage.renderer, null); assert.equal(stage.requested, true);
  await r.node('btn-play-pause-tempo').fire('click'); await flush();
  await r.node('#samul-stage-toggle').fire('click'); assert.equal(stage.requested, false);
  r.finishFlow(); assert.equal(r.app.modalProgress.textContent, '4 / 4'); assert.equal(r.app.modalAccuracy.textContent, '80%');
  await r.node('btn-modal-retry').fire('click'); assert.equal(stage.requested, false); assert.equal(r.app.samulController.correct, 0);
  evidence.stageApp = { pulses, displays, retry: r.app.samulController.snapshot(), moduleRequests: stage.readout.moduleRequests };
});
