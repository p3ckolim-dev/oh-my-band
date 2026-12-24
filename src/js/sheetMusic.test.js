import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const source = readFileSync(new URL('./sheetMusic.js', import.meta.url), 'utf8');
const A = Symbol('target A'), B = Symbol('target B'), WRONG = Symbol('wrong signal');
function setup(mode = 'wait', same = true) {
  let now = 0;
  const Controller = vm.runInNewContext(source.replace(/^import .*;\n/gm, '').replace('export class', 'class') + '\nSheetMusicController', {
    performance: { now: () => now }, setTimeout: () => 1, clearTimeout() {},
    document: { getElementById: () => null, querySelectorAll: () => [] },
    abcjs: { renderAbc: () => [{ lines: [] }] }, console: { warn() {} },
    window: { AudioContext: class { constructor() { throw new Error('No audio in judgment tests'); } } }
  });
  const c = new Controller('unused');
  c.notes = [{ midi: A }, { midi: same ? A : B }, { midi: B }];
  c.mode = mode; c.isTempoPlaying = mode === 'tempo';
  c.markNoteElement = () => {}; c.highlightTargetNote = () => {};
  if (mode === 'tempo') c.notesPlayed = 1;
  return { c, at: t => { now = t; }, nextWindow() { c.currentIndex++; c.notesPlayed++; c.noteWindowPlayed = false; } };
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
    const { c, at, nextWindow } = setup(mode, same), marks = [];
    c.markNoteElement = result => marks.push(result);
    at(1000); c.checkPlayedNote(A, 'direct');
    if (mode === 'tempo') nextWindow();
    const attempts = c.notesPlayed;
    at(1000 + gap); const result = c.checkPlayedNote(A, 'mic');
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
  const jobs = new Map(), requests = [];
  const add = (kind, fn, delay) => { jobs.set(++serial, { kind, fn, at: now + delay }); return serial; };
  const Controller = vm.runInNewContext(source.replace(/^import .*;\n/gm, '').replace('export class', 'class') + '\nSheetMusicController', {
    performance: { now: () => now }, setTimeout: (fn, delay) => add('timer', fn, delay), clearTimeout: id => jobs.delete(id),
    requestAnimationFrame: fn => add('frame', fn, frames ? 16 : Infinity), cancelAnimationFrame: id => jobs.delete(id)
  });
  const c = new Controller('unused'); c.tempoBPM = 120;
  c.playClickSound = strong => requests.push({ at: now, tick: c.metronomeTickCount, strong });
  c.onMetronomeTick = () => { now += cost; };
  return { c, jobs, requests, add, jump: t => { now = t; }, run(end) {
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
