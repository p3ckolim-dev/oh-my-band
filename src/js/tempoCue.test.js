import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cueRig } from './tempoCue.test-fixture.js';
const layout = rows => rows.filter(t => ['layout read', 'scroll write', 'svg query'].includes(t.kind));
const keyWrites = rows => rows.filter(t => ['class add', 'class remove'].includes(t.kind) && t.name.startsWith('key'));

test('timer reserves the next deadline before actual main/PianoRoll cues, without layout or losing pressed input', () => {
  const r = cueRig(); r.c.startMetronome(); r.phase('deadline'); r.run(1600);
  const s = r.snapshot(), rows = r.trace.filter(t => t.phase === 'deadline');
  assert.equal(s.index, 1); assert.equal(s.progress, '1 / 2'); assert.equal(s.name, 'B'); assert.deepEqual(s.orange, ['B']);
  assert.equal(s.played, 'held input'); assert.ok(s.keys[0].classes.includes('active')); assert.ok(s.keys[0].classes.includes('correct'));
  assert.deepEqual(s.svgTarget, [0]); assert.equal(s.scroll, 0); assert.deepEqual(layout(rows), []);
  const reserve = rows.findIndex(t => t.kind === 'reserve' && t.job === 'timer' && t.due === 2200);
  const write = rows.findIndex(t => ['text write', 'class add', 'class remove'].includes(t.kind));
  assert.ok(reserve >= 0 && reserve < write);
  r.phase('frame'); r.flushFrame();
  assert.deepEqual(r.snapshot().svgTarget, [1]); assert.equal(r.snapshot().scroll, 497);
  const frame = r.trace.filter(t => t.phase === 'frame');
  assert.equal(keyWrites(frame).length, 0); assert.equal(frame.filter(t => t.kind === 'text write').length, 0);
  assert.equal(frame.filter(t => t.kind === 'scroll write' && t.name === 'keyboard').length, 1);
});

test('a repeated pitch in a new window changes progress without rewriting the orange key or target text', () => {
  const r = cueRig({ notes: ['A', 'A'] }); r.c.startMetronome(); r.jump(1100); r.c.checkPlayedNote('A', 'direct');
  r.phase('same pitch'); r.run(1600); const rows = r.trace.filter(t => t.phase === 'same pitch');
  assert.equal(r.snapshot().progress, '1 / 2'); assert.deepEqual(r.snapshot().orange, ['A']);
  assert.deepEqual(rows.filter(t => t.kind === 'text write').map(t => t.name), ['stat-progress']);
  assert.deepEqual(keyWrites(rows), []); assert.deepEqual(layout(rows), []);
  r.phase('frame'); r.flushFrame(); assert.deepEqual(r.snapshot().svgTarget, [1]);
  assert.equal(r.trace.filter(t => t.phase === 'frame' && t.kind === 'scroll write' && t.name === 'keyboard').length, 0);
});

test('input or BPM can advance an overdue timer and immediately cue the same latest window', () => {
  for (const path of ['input', 'bpm']) {
    const r = cueRig(); r.c.startMetronome(); const stale = r.jobs.get(r.c.tempoTimer).fn;
    r.jump(1601); r.phase(path);
    if (path === 'input') assert.equal(r.c.checkPlayedNote('B', 'direct').isMatch, true);
    else r.c.setBPM(200);
    assert.equal(r.snapshot().progress, '1 / 2'); assert.equal(r.snapshot().name, 'B'); assert.deepEqual(r.snapshot().orange, ['B']);
    assert.deepEqual(layout(r.trace.filter(t => t.phase === path)), []);
    assert.equal(r.c.notesPlayed, 2); assert.equal(r.c.correctNotesPlayed, path === 'input' ? 1 : 0);
    assert.ok(Math.abs(r.c.tempoWindowEnd - (path === 'input' ? 2200 : 1900.5)) < 1e-8);
    const count = r.trace.length; stale(); assert.equal(r.trace.length, count);
    if (path === 'bpm') {
      r.c.checkPlayedNote('B', 'direct'); r.jump(1650); r.phase('same window BPM'); r.c.setBPM(201);
      assert.equal(r.c.notesPlayed, 2); assert.equal(r.c.correctNotesPlayed, 1); assert.equal(r.c.noteWindowPlayed, true);
      assert.equal(keyWrites(r.trace.filter(t => t.phase === 'same window BPM')).length, 0);
    }
  }
});

test('one delayed callback crossing several windows publishes only the latest cue and latest frame', () => {
  const r = cueRig({ notes: ['A', 'B', 'A', 'B'] }); r.c.startMetronome(); const callback = r.jobs.get(r.c.tempoTimer).fn;
  r.jump(2300); r.phase('catchup'); callback();
  assert.equal(r.c.currentIndex, 2); assert.equal(r.c.notesPlayed, 3); assert.equal(r.c.tempoWindowEnd, 2800);
  assert.equal(r.snapshot().progress, '2 / 4'); assert.deepEqual(r.snapshot().orange, ['A']);
  const calls = r.trace.filter(t => t.phase === 'catchup');
  assert.deepEqual(calls.filter(t => t.kind === 'target callback').map(t => t.name), ['A']);
  assert.deepEqual(layout(calls), []); assert.equal(keyWrites(calls).length, 0);
  r.phase('frame'); r.flushFrame(); assert.deepEqual(r.snapshot().svgTarget, [2]);
  assert.deepEqual(r.snapshot().orange, ['A']);
});

test('stop, restart, finish and stale callbacks cannot restore an obsolete cue or duplicate a result', () => {
  const r = cueRig(); r.c.startMetronome(); const staleFrame = r.jobs.get(r.c.tempoFrame).fn, staleTimer = r.jobs.get(r.c.tempoTimer).fn;
  r.c.stopMetronome(); r.jump(2000); r.c.startMetronome();
  const freshFrame = r.c.tempoFrame, freshTimer = r.c.tempoTimer, freshCallback = r.jobs.get(freshFrame).fn;
  r.phase('stale'); staleFrame(); staleTimer();
  assert.equal(r.c.tempoFrame, freshFrame); assert.equal(r.c.tempoTimer, freshTimer);
  assert.equal(r.trace.filter(t => t.phase === 'stale').length, 0);
  r.run(3200); assert.equal(r.results.length, 1); assert.equal(r.snapshot().progress, '2 / 2'); assert.deepEqual(r.snapshot().orange, []);
  assert.equal(r.c.tempoTimer, null); assert.equal(r.c.tempoFrame, null);
  r.phase('after finish'); freshCallback(); staleTimer(); r.c.tempoModeMetronomeStep();
  assert.equal(r.trace.filter(t => t.phase === 'after finish').length, 0); assert.equal(r.results.length, 1);
  r.run(4000); assert.equal(r.jobs.size, 0); // Includes old transient mark cleanup.
});

test('light cues preserve manual panning; the deferred frame reveals only hidden targets', () => {
  const r = cueRig(); r.c.startMetronome(); r.setScroll(600); r.run(1600);
  assert.equal(r.snapshot().scroll, 600); r.phase('visible frame'); r.flushFrame();
  assert.equal(r.snapshot().scroll, 600); assert.equal(r.trace.filter(t => t.phase === 'visible frame' && t.kind === 'scroll write' && t.name === 'keyboard').length, 0);
  r.setScroll(0); r.phase('hidden reveal'); r.piano.highlightTarget('B');
  assert.equal(r.snapshot().scroll, 497);
  r.phase('visible again'); r.piano.highlightTarget('B');
  assert.equal(r.trace.filter(t => t.phase === 'visible again' && t.kind === 'scroll write').length, 0);
});

test('unchanged actual main cues and stats do not repeat class/text/style writes', () => {
  const r = cueRig(); r.phase('identical');
  for (let i = 0; i < 2; i++) { r.app.handleTargetNoteChanged(r.c.notes[0], { deferLayout: true }); r.app.handleStatsChanged(100, '0 / 2', 0); }
  const rows = r.trace.filter(t => t.phase === 'identical');
  assert.deepEqual(rows.filter(t => ['text write', 'style write', 'className write', 'class add', 'class remove'].includes(t.kind)), []);
  assert.deepEqual(layout(rows), []); assert.equal(r.snapshot().played, 'held input');
});

test('the first lightweight target is centered only by its deferred reveal', () => {
  const r = cueRig(); r.piano.clearTargets(); r.setScroll(40); r.phase('first cue'); r.c.startMetronome();
  assert.deepEqual(r.snapshot().orange, ['A']); assert.equal(r.snapshot().scroll, 40);
  assert.deepEqual(layout(r.trace.filter(t => t.phase === 'first cue')), []);
  r.phase('first frame'); r.flushFrame(); assert.equal(r.snapshot().scroll, 0);
  assert.equal(r.trace.filter(t => t.phase === 'first frame' && t.kind === 'scroll write' && t.name === 'keyboard').length, 1);
  r.phase('same visible target'); r.piano.highlightTarget('A');
  assert.equal(r.trace.filter(t => t.phase === 'same visible target' && t.kind === 'scroll write').length, 0);
});

test('mode switch rejects old tempo frames and the existing wait path still updates cues immediately', () => {
  const r = cueRig(); r.c.startMetronome(); const old = r.jobs.get(r.c.tempoFrame).fn;
  r.c.setMode('wait'); assert.equal(r.c.tempoCueIndex, null); assert.equal(r.c.tempoFrame, null); assert.equal(r.c.tempoTimer, null);
  r.phase('old tempo'); old(); assert.equal(r.trace.filter(t => t.phase === 'old tempo').length, 0);
  const w = cueRig(); w.c.setMode('wait'); assert.equal(w.c.checkPlayedNote('A', 'direct').isMatch, true);
  assert.equal(w.snapshot().progress, '1 / 2'); assert.equal(w.snapshot().name, 'B'); assert.deepEqual(w.snapshot().orange, ['B']);
  assert.equal(w.c.notesPlayed, 1); assert.equal(w.c.correctNotesPlayed, 1);
});
