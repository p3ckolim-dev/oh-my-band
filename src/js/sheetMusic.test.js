import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const source = readFileSync(new URL('./sheetMusic.js', import.meta.url), 'utf8');
const A = Symbol('target A'), B = Symbol('target B'), WRONG = Symbol('wrong signal');
function setup(mode = 'wait', same = true) {
  let now = 0;
  let frameId = 0;
  const frames = new Map();
  const Controller = vm.runInNewContext(source.replace(/^import .*;\n/gm, '').replace('export class', 'class') + '\nSheetMusicController', {
    performance: { now: () => now }, setTimeout: () => 1, clearTimeout() {},
    requestAnimationFrame: fn => { frames.set(++frameId, fn); return frameId; }, cancelAnimationFrame: id => frames.delete(id),
    document: { getElementById: () => null, querySelectorAll: () => [] },
    abcjs: { renderAbc: () => [{ lines: [] }] }, console: { warn() {} },
    window: { AudioContext: class { constructor() { throw new Error('No audio in judgment tests'); } } }
  });
  const c = new Controller('unused');
  c.notes = [{ midi: A }, { midi: same ? A : B }, { midi: B }];
  c.mode = mode; c.isTempoPlaying = mode === 'tempo';
  c.markNoteElement = () => {}; c.highlightTargetNote = () => {};
  if (mode === 'tempo') c.notesPlayed = 1;
  return { c, at: t => { now = t; }, flushUI() { const queued = [...frames.values()]; frames.clear(); queued.forEach(fn => fn()); },
    nextWindow() { c.currentIndex++; c.notesPlayed++; c.noteWindowPlayed = false; c.tempoWindowStatus = null; } };
}

test('separate direct/MIDI inputs count once at every rapid boundary in wait and tempo', () => {
  for (const mode of ['wait', 'tempo']) for (const input of ['direct', 'midi']) {
    for (const same of [true, false]) for (const gap of [200, 279, 280, 320]) {
      const { c, at, nextWindow } = setup(mode, same);
      at(1000); assert.equal(c.checkPlayedNote(A, input).isMatch, true);
      if (mode === 'tempo') nextWindow();
      at(1000 + gap); assert.equal(c.checkPlayedNote(same ? A : B, input).isMatch, true);
      assert.equal(c.notesPlayed, 2); assert.equal(c.correctNotesPlayed, 2); assert.equal(c.accuracy, 100);
    }
  }
});

test('microphone cooldown and repeated signals are ignored before attempts change', () => {
  for (const same of [true, false]) for (const gap of [200, 279, 280, 320]) {
    const { c, at } = setup('wait', same);
    at(1000); c.checkPlayedNote(A, 'mic');
    at(1000 + gap); const result = c.checkPlayedNote(same ? A : B, 'mic');
    assert.equal(result === null, gap < 280);
    assert.equal(c.notesPlayed, gap < 280 ? 1 : 2);
    if (gap < 280) { at(1550); assert.equal(c.checkPlayedNote(same ? A : B, 'mic').isMatch, true); }
    assert.equal(c.accuracy, 100);
  }
  const { c, at } = setup('wait', false);
  at(1000); c.checkPlayedNote(A, 'mic');
  at(1100); assert.equal(c.checkPlayedNote(A, 'mic'), null); // old pitch after target changed
  assert.equal(c.notesPlayed, 1);
  at(1280); assert.equal(c.checkPlayedNote(WRONG, 'mic').isMatch, false);
  at(1300); assert.equal(c.checkPlayedNote(WRONG, 'mic'), null);
  assert.equal(c.notesPlayed, 2);
});

test('time zero and restart accept the first input; wrong attempts keep their meaning', () => {
  for (const input of ['direct', 'midi', 'mic']) {
    const { c, at } = setup();
    at(0); assert.equal(c.checkPlayedNote(A, input).isMatch, true);
    c.render(''); c.notes = [{ midi: A }, { midi: B }];
    at(100); assert.equal(c.checkPlayedNote(A, input).isMatch, true);
    assert.equal(c.notesPlayed, 1); assert.equal(c.accuracy, 100);
  }
  const { c, at } = setup();
  at(0); c.checkPlayedNote(WRONG, 'direct'); at(1); c.checkPlayedNote(A, 'direct');
  assert.equal(c.notesPlayed, 2); assert.equal(c.correctNotesPlayed, 1); assert.equal(c.accuracy, 50);
});

test('tempo awards once per window and ignores repeats without changing the denominator', () => {
  const { c, at, nextWindow } = setup('tempo');
  at(0); assert.equal(c.checkPlayedNote(A, 'direct').isMatch, true);
  at(1); assert.equal(c.checkPlayedNote(A, 'midi'), null);
  assert.equal(c.notesPlayed, 1); assert.equal(c.correctNotesPlayed, 1);
  nextWindow(); at(200); assert.equal(c.checkPlayedNote(A, 'direct').isMatch, true);
  assert.equal(c.notesPlayed, 2); assert.equal(c.correctNotesPlayed, 2); assert.equal(c.accuracy, 100);
});

test('tempo starts at time zero and restarts without carrying microphone history', () => {
  for (const source of ['direct', 'midi', 'mic']) {
    const { c, at } = setup('tempo'); c.playClickSound = () => {};
    c.startMetronome(); at(0); assert.equal(c.checkPlayedNote(A, source).isMatch, true);
    c.stopMetronome(); c.startMetronome(); at(100);
    assert.equal(c.checkPlayedNote(A, source).isMatch, true);
    assert.equal(c.notesPlayed, 1); assert.equal(c.correctNotesPlayed, 1);
    c.stopMetronome();
  }
});

test('same-pitch microphone echo after a direct key is ignored before scoring or mistakes', () => {
  for (const mode of ['wait', 'tempo']) for (const same of [true, false]) for (const gap of [80, 279, 280, 320]) {
    const { c, at, nextWindow, flushUI } = setup(mode, same), marks = [];
    c.markNoteElement = result => marks.push(result);
    at(1000); c.checkPlayedNote(A, 'direct');
    if (mode === 'tempo') nextWindow();
    const attempts = c.notesPlayed;
    at(1000 + gap); const result = c.checkPlayedNote(A, 'mic');
    flushUI();
    if (gap < 280) {
      assert.equal(result, null); assert.equal(c.notesPlayed, attempts);
      assert.equal(c.correctNotesPlayed, 1); assert.deepEqual(marks, ['correct']);
    } else {
      assert.equal(result.isMatch, same);
      assert.equal(c.notesPlayed, mode === 'wait' ? 2 : attempts);
    }
  }
});

test('echo history survives another direct pitch and also covers wrong or unscored sounds', () => {
  const { c, at } = setup('wait', false); c.notes = [{ midi: A }, { midi: B }, { midi: WRONG }];
  at(1000); c.checkPlayedNote(A, 'direct'); at(1100); c.checkPlayedNote(B, 'direct');
  at(1279); assert.equal(c.checkPlayedNote(A, 'mic'), null);
  assert.equal(c.notesPlayed, 2); assert.equal(c.accuracy, 100);
  const wrong = setup('wait', false); wrong.c.notes = [{ midi: B }, { midi: B }];
  wrong.at(1000); wrong.c.checkPlayedNote(A, 'direct');
  wrong.at(1080); assert.equal(wrong.c.checkPlayedNote(A, 'mic'), null);
  assert.equal(wrong.c.notesPlayed, 1); assert.equal(wrong.c.accuracy, 0);
  const tempo = setup('tempo'); tempo.at(1000); tempo.c.checkPlayedNote(A, 'direct');
  tempo.at(1100); assert.equal(tempo.c.checkPlayedNote(A, 'direct'), null);
  tempo.nextWindow(); tempo.at(1379); assert.equal(tempo.c.checkPlayedNote(A, 'mic'), null);
  assert.equal(tempo.c.correctNotesPlayed, 1);
});

test('echo gate leaves different mic pitches, discrete inputs and restart independent', () => {
  const { c, at } = setup('wait', false);
  at(0); c.checkPlayedNote(A, 'direct'); at(80); assert.equal(c.checkPlayedNote(B, 'mic').isMatch, true);
  for (const source of ['direct', 'midi']) {
    const r = setup(); r.at(1000); r.c.checkPlayedNote(A, 'mic');
    r.at(1080); assert.equal(r.c.checkPlayedNote(A, source).isMatch, true);
  }
  const r = setup(); r.at(1000); r.c.checkPlayedNote(A, 'direct');
  r.at(1080); assert.equal(r.c.checkPlayedNote(A, 'direct').isMatch, true);
  r.c.render(''); r.c.notes = [{ midi: A }, { midi: B }];
  r.at(1100); assert.equal(r.c.checkPlayedNote(A, 'mic').isMatch, true);
});

function metronomeRig(cost = 0, frames = true) {
  let now = 0, serial = 0;
  const jobs = new Map(), requests = [], clearedTargets = [];
  const add = (kind, fn, delay) => { jobs.set(++serial, { kind, fn, at: now + delay }); return serial; };
  const Controller = vm.runInNewContext(source.replace(/^import .*;\n/gm, '').replace('export class', 'class') + '\nSheetMusicController', {
    performance: { now: () => now }, setTimeout: (fn, delay) => add('timer', fn, delay), clearTimeout: id => jobs.delete(id),
    requestAnimationFrame: fn => add('frame', fn, frames ? 16 : Infinity), cancelAnimationFrame: id => jobs.delete(id),
    document: { querySelectorAll: selector => [{ classList: { remove: name => clearedTargets.push({ selector, name }) } }] }
  });
  const c = new Controller('unused'); c.tempoBPM = 120;
  c.playClickSound = strong => requests.push({ at: now, tick: c.metronomeTickCount, index: c.currentIndex, strong });
  c.onMetronomeTick = () => { now += cost; };
  return { c, jobs, requests, clearedTargets, add, now: () => now, jump: t => { now = t; }, run(end) {
    while (jobs.size && now <= end) {
      const [id, job] = [...jobs].sort((a, b) => a[1].at - b[1].at || a[0] - b[0])[0];
      if (job.at > end) break;
      jobs.delete(id); now = Math.max(now, job.at); job.fn();
    }
  } };
}

test('wait deadlines retain the same grid with rendering work or no frames', () => {
  for (const [cost, frames] of [[0, true], [80, true], [80, false]]) {
    const rig = metronomeRig(cost, frames); rig.c.startMetronome(); rig.run(6000);
    assert.deepEqual(rig.requests.map(r => r.at), Array.from({ length: 13 }, (_, i) => i * 500));
    rig.c.stopMetronome(); assert.equal(rig.jobs.size, 0);
  }
});

test('late wait callbacks skip stale beats without a catch-up burst', () => {
  const rig = metronomeRig(1200); rig.c.startMetronome(); rig.run(6000);
  assert.ok(rig.requests.length < 13);
  assert.ok(rig.requests.every(r => r.at - r.tick * 500 >= 0 && r.at - r.tick * 500 < 250));
  assert.equal(new Set(rig.requests.map(r => r.at)).size, rig.requests.length);
  rig.c.stopMetronome(); assert.equal(rig.jobs.size, 0);
});

test('half-beat lateness skips the old beat and preserves the next grid and strong tick', () => {
  for (const arrival of [749, 750, 751, 999, 1999, 2000]) {
    const rig = metronomeRig(); rig.c.startMetronome(); rig.run(20); rig.jump(arrival); rig.run(2000);
    assert.equal(rig.requests.some(r => r.at === 999 || r.at === 1999), false);
    if (arrival < 1999) assert.equal(rig.requests.filter(r => r.at === 1000).length, 1);
    assert.ok(rig.requests.some(r => r.at === 2000 && r.tick === 4 && r.strong));
    assert.ok(rig.requests.every(r => r.strong === (r.tick % 4 === 0)));
    if (arrival === 749) assert.ok(rig.requests.some(r => r.at === 749));
    if (arrival === 750 || arrival === 751) assert.equal(rig.requests.some(r => r.tick === 1), false);
    const gaps = rig.requests.slice(1).map((r, i) => r.at - rig.requests[i].at);
    assert.ok(gaps.every(gap => gap >= 250));
    rig.c.stopMetronome(); assert.equal(rig.jobs.size, 0);
  }
});

test('stop and BPM change cancel the future grid reserved after a late skip', () => {
  for (const action of ['stop', 'bpm']) {
    const rig = metronomeRig(); rig.c.startMetronome(); rig.run(20); rig.jump(999); rig.run(999);
    assert.deepEqual(rig.requests.map(r => r.at), [0]);
    if (action === 'stop') rig.c.stopMetronome(); else rig.c.setBPM(240);
    rig.run(2000);
    assert.equal(rig.requests.some(r => r.at === 1000), false);
    assert.deepEqual(rig.requests.map(r => r.at), action === 'stop' ? [0] : [0, 1249, 1499, 1749, 1999]);
    rig.c.stopMetronome(); assert.equal(rig.jobs.size, 0);
  }
});

test('stopping inside the display callback cancels the already reserved wait request', () => {
  const rig = metronomeRig(); rig.c.onMetronomeTick = () => rig.c.stopMetronome();
  rig.c.startMetronome(); rig.run(6000);
  assert.equal(rig.requests.length, 1); assert.equal(rig.jobs.size, 0);
});

test('BPM changes wait one new interval and do not emit an immediate duplicate', () => {
  const rig = metronomeRig(); rig.c.startMetronome(); rig.add('control', () => rig.c.setBPM(240), 750); rig.run(2000);
  assert.deepEqual(rig.requests.map(r => r.at), [0, 500, 1000, 1250, 1500, 1750, 2000]);
  rig.c.stopMetronome(); assert.equal(rig.jobs.size, 0);
});

function tempoRig(cost = 0, frames = true) {
  const rig = metronomeRig(0, frames), { c } = rig, results = [], marks = [];
  c.mode = 'tempo'; c.tempoBPM = 100;
  c.notes = [A, A, B].map(midi => ({ midi, duration: .25 })); // Symbolic windows, no score/audio.
  c.markNoteElement = (status, index = c.currentIndex) => marks.push({ status, index });
  c.highlightTargetNote = () => rig.jump(rig.now() + cost);
  c.onMetronomeTick = () => {};
  c.onSongFinished = stats => results.push({ ...stats, at: rig.now() });
  rig.jump(1000);
  return { ...rig, results, marks };
}

test('tempo BPM adjustment preserves fraction, score lock and one attempt/click per window', () => {
  const rig = tempoRig(), { c } = rig;
  c.startMetronome(); const stale = rig.jobs.get(c.tempoTimer).fn;
  rig.jump(1100); c.checkPlayedNote(A, 'direct');
  rig.jump(1150); c.setBPM(101);
  assert.ok(Math.abs(c.tempoWindowEnd - 1595.5445544554455) < 1e-8);
  assert.ok(Math.abs((1150 - c.tempoWindowStart) / (c.tempoWindowEnd - c.tempoWindowStart) - .25) < 1e-12);
  assert.equal(c.noteWindowPlayed, true); assert.equal(c.tempoWindowStatus, 'correct');
  assert.equal(c.notesPlayed, 1); assert.equal(rig.requests.length, 1);
  rig.jump(1200); stale(); assert.equal(c.checkPlayedNote(A, 'direct'), null);
  rig.jump(1250); c.setBPM(102);
  assert.ok(Math.abs(c.tempoWindowEnd - 1592.156862745098) < 1e-8);
  assert.equal(c.currentIndex, 0); assert.equal(c.correctNotesPlayed, 1);
  rig.run(10000); assert.equal(c.currentIndex, 3); assert.equal(c.notesPlayed, 3);
  assert.equal(c.correctNotesPlayed, 1); assert.equal(c.accuracy, 33);
  assert.equal(rig.results.length, 1); assert.equal(rig.requests.length, 3); assert.equal(rig.jobs.size, 0);
});

test('continuous BPM changes preserve empty/wrong windows and allow a later valid answer', () => {
  for (const input of [null, WRONG]) {
    const rig = tempoRig(), { c } = rig; c.startMetronome();
    if (input) { rig.jump(1100); c.checkPlayedNote(input, 'direct'); }
    for (const [at, bpm] of [[1150, 101], [1250, 102], [1300, 103], [1400, 104]]) {
      rig.jump(at); c.setBPM(bpm);
      assert.equal(c.currentIndex, 0); assert.equal(c.notesPlayed, 1); assert.equal(rig.requests.length, 1);
      assert.equal(c.noteWindowPlayed, false); assert.equal(c.tempoWindowStatus, input ? 'wrong' : null);
    }
    rig.run(10000); assert.equal(c.notesPlayed, 3); assert.equal(c.accuracy, 0);
    assert.equal(rig.results.length, 1); assert.equal(rig.jobs.size, 0);
  }
  const rig = tempoRig(), { c } = rig; c.startMetronome();
  rig.jump(1100); c.checkPlayedNote(WRONG, 'direct'); rig.jump(1150); c.setBPM(101);
  rig.jump(1200); assert.equal(c.checkPlayedNote(A, 'direct').isMatch, true);
  assert.equal(c.notesPlayed, 1); assert.equal(c.correctNotesPlayed, 1);
});

test('tempo input at an expired deadline belongs to the next window without replaying a stale timer', () => {
  const rig = tempoRig(), { c } = rig; c.startMetronome(); const stale = rig.jobs.get(c.tempoTimer).fn;
  rig.jump(1600); assert.equal(c.checkPlayedNote(A, 'direct').isMatch, true);
  assert.equal(c.currentIndex, 1); assert.equal(c.notesPlayed, 2); assert.equal(c.correctNotesPlayed, 1);
  stale(); assert.equal(c.currentIndex, 1); assert.equal(rig.requests.length, 2);
  rig.run(10000); assert.equal(rig.results.length, 1); assert.equal(c.accuracy, 33); assert.equal(rig.jobs.size, 0);
});

test('tempo deadlines keep their grid under short display work and when frames never arrive', () => {
  for (const [cost, frames] of [[0, true], [80, true], [0, false]]) {
    const rig = tempoRig(cost, frames), { c } = rig;
    for (const [at, note] of [[1100, A], [1700, A], [2300, B]]) rig.add('input', () => c.checkPlayedNote(note, 'direct'), at - 1000);
    c.startMetronome(); rig.run(10000);
    assert.deepEqual(rig.requests.map(r => r.at), [1000, 1600, 2200]);
    assert.equal(c.notesPlayed, 3); assert.equal(c.currentIndex, 3); assert.equal(c.accuracy, 100);
    assert.equal(rig.results.length, 1); assert.equal(rig.results[0].at, 2800); assert.equal(rig.jobs.size, 0);
  }
});

test('long display blocking accounts for every tempo window while dropping overdue clicks', () => {
  const rig = tempoRig(1200), { c } = rig;
  c.startMetronome(); rig.run(10000);
  assert.deepEqual(rig.requests.map(r => r.index), [0, 2]);
  assert.equal(c.currentIndex, 3); assert.equal(c.notesPlayed, 3); assert.equal(c.accuracy, 0);
  assert.deepEqual(rig.marks.map(m => m.index).sort(), [0, 1, 2]);
  assert.equal(rig.results.length, 1); assert.equal(rig.jobs.size, 0);
});

test('tempo stop/restart and a stop inside display cancel old deadlines and finish once', () => {
  const rig = tempoRig(), { c } = rig; c.startMetronome(); const stale = rig.jobs.get(c.tempoTimer).fn;
  rig.jump(1350); c.stopMetronome(); assert.equal(rig.jobs.size, 0);
  rig.jump(2000); c.startMetronome(); rig.jump(2100); stale();
  assert.equal(c.currentIndex, 0); assert.equal(c.notesPlayed, 1); assert.equal(c.correctNotesPlayed, 0);
  rig.run(10000); assert.equal(rig.results.length, 1); assert.equal(rig.results[0].at, 3800); assert.equal(rig.jobs.size, 0);
  const stop = tempoRig(); stop.c.onStatsChanged = () => stop.c.stopMetronome();
  stop.c.startMetronome(); stop.run(10000);
  assert.equal(stop.requests.length, 1); assert.equal(stop.results.length, 0); assert.equal(stop.jobs.size, 0);
});


test('tempo completion clears the displayed target and sends one final result', () => {
  const rig = tempoRig(), targets = [];
  rig.c.onTargetChanged = target => targets.push(target);
  rig.c.startMetronome(); rig.run(10000);
  assert.deepEqual(rig.clearedTargets, [{ selector: '#unused .abcjs-target', name: 'abcjs-target' }]);
  assert.deepEqual(targets, [...rig.c.notes, null]); // Immediate tempo cues plus final cleanup.
  rig.c.tempoModeMetronomeStep();
  assert.equal(rig.results.length, 1); assert.equal(rig.jobs.size, 0);
});

test('tempo scoring updates marks without redrawing the same target at the late-input boundary', () => {
  const rig = tempoRig(80), { c } = rig, highlights = [];
  c.notes = [A, B].map(midi => ({ midi, duration: .25 }));
  const highlight = c.highlightTargetNote;
  c.highlightTargetNote = duration => { highlights.push(c.currentIndex); highlight(duration); };
  for (const [at, note] of [[1520, WRONG], [1580, A], [1770, B]]) rig.add('input', () => c.checkPlayedNote(note, 'direct'), at - 1000);
  c.startMetronome(); rig.run(10000);
  assert.deepEqual(highlights, [0, 1]);
  assert.deepEqual(rig.marks, [{ status: 'wrong', index: 0 }, { status: 'correct', index: 0 }, { status: 'correct', index: 1 }]);
  assert.equal(c.notesPlayed, 2); assert.equal(c.correctNotesPlayed, 2); assert.equal(c.accuracy, 100);
  assert.equal(rig.requests.length, 2); assert.equal(rig.results.length, 1); assert.equal(rig.results[0].at, 2200);
  assert.equal(rig.jobs.size, 0);
});

test('same pitch in a new tempo window still moves the target once per window', () => {
  const rig = tempoRig(80), { c } = rig, highlights = [];
  const highlight = c.highlightTargetNote;
  c.highlightTargetNote = duration => { highlights.push(c.currentIndex); highlight(duration); };
  for (const [at, note] of [[1100, A], [1700, A], [2300, B]]) rig.add('input', () => c.checkPlayedNote(note, 'direct'), at - 1000);
  c.startMetronome(); rig.run(10000);
  assert.deepEqual(highlights, [0, 1, 2]);
  assert.equal(c.accuracy, 100); assert.equal(rig.results.length, 1); assert.equal(rig.jobs.size, 0);
});

test('BPM changes retime the displayed cursor without resetting targets or reopening scoring', () => {
  const rig = tempoRig(), { c } = rig, highlights = [], retimes = [];
  c.highlightTargetNote = () => highlights.push(c.currentIndex);
  c.retimeTempoCursor = remaining => retimes.push({ index: c.currentIndex, remaining });
  c.startMetronome(); rig.run(1020);
  rig.jump(1100); c.checkPlayedNote(A, 'direct'); rig.run(1120);
  rig.jump(1250); c.setBPM(101); rig.run(1270);
  rig.jump(1350); c.setBPM(102); rig.run(1370);
  assert.deepEqual(highlights, [0]); assert.equal(retimes.length, 2);
  assert.ok(retimes.every(r => r.index === 0 && r.remaining > 0));
  assert.equal(c.notesPlayed, 1); assert.equal(c.correctNotesPlayed, 1); assert.equal(c.noteWindowPlayed, true);
  c.stopMetronome(); assert.equal(rig.jobs.size, 0);
});

test('a canceled frame from before restart cannot clear the new display reservation', () => {
  const rig = tempoRig(), { c } = rig;
  c.startMetronome(); const stale = rig.jobs.get(c.tempoFrame).fn;
  c.stopMetronome(); rig.jump(1400); c.startMetronome();
  const fresh = c.tempoFrame;
  stale(); assert.equal(c.tempoFrame, fresh);
  rig.jump(1402); c.checkPlayedNote(A, 'direct');
  assert.equal(c.tempoFrame, fresh);
  rig.run(10000); assert.equal(rig.results.length, 1); assert.equal(rig.jobs.size, 0);
});

test('tempo marks reuse the rendered SVG list and stop invalidates it for a new run', () => {
  let queries = 0;
  const touched = [];
  const Controller = vm.runInNewContext(source.replace(/^import .*;\n/gm, '').replace('export class', 'class') + '\nSheetMusicController', {
    document: { querySelectorAll: () => { const run = ++queries; return [{ classList: { remove() {}, add: status => touched.push({ run, status }) } }]; } },
    setTimeout: () => 1, clearTimeout() {}, cancelAnimationFrame() {}
  });
  const c = new Controller('score'); c.isTempoPlaying = true;
  c.markNoteElement('wrong', 0); c.markNoteElement('correct', 0);
  assert.equal(queries, 1);
  c.stopMetronome(); c.isTempoPlaying = true; c.markNoteElement('correct', 0);
  assert.equal(queries, 2);
  assert.deepEqual(touched.map(t => t.run), [1, 1, 2]);
});
