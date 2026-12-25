import { test } from 'node:test';
import assert from 'node:assert/strict';
import { drumTargetRig } from './drumTarget.test-fixture.js';
const targets = r => r.snapshot().pads.filter(p => p.classes.includes('target')).map(p => p.type);
const count = (rows, kind) => rows.filter(t => t.kind === kind).length;
const targetClassWrites = rows => rows.filter(t => ['class toggle', 'class add', 'class remove'].includes(t.kind) && t.value === 'target');
const targetVisits = rows => rows.filter(t => t.kind === 'note visit' && t.scope === 'updateTarget');

test('the same drum goal does not scan targets, call main or write pads on forty clock ticks', () => {
  for (const mode of ['wait', 'tempo']) {
    const r = drumTargetRig({ mode }); r.e.start(); r.phase('steady'); r.run(1000);
    const rows = r.trace.filter(t => t.phase === 'steady');
    assert.equal(rows.filter(t => t.kind === 'method' && t.method === 'updateTarget').length, 40);
    assert.equal(targetVisits(rows).length, 0); assert.equal(count(rows, 'target callback'), 0);
    assert.equal(rows.filter(t => t.kind === 'DOM list query' && t.selector === '.drum-pad').length, 0);
    assert.equal(targetClassWrites(rows).length, 0); assert.equal(rows.filter(t => t.kind === 'text write' && t.name.startsWith('target-note')).length, 0);
    assert.deepEqual(targets(r), ['A']); r.e.stop();
  }
});

test('hit pre-sync leaves an unchanged cue alone; a partial chord reveals only its remaining pad and keeps active', () => {
  for (const mode of ['wait', 'tempo']) {
    const r = drumTargetRig({ mode, notes: [{ beat: 0, type: 'A' }, { beat: 0, type: 'B' }, { beat: 1, type: 'A' }] });
    r.e.start(); r.run(3000); r.jump(3001); r.phase('partial'); r.hit('A');
    const rows = r.trace.filter(t => t.phase === 'partial'), audio = rows.findIndex(t => t.kind === 'fake strike');
    assert.equal(count(rows.slice(0, audio), 'target callback'), 0); assert.equal(targetVisits(rows.slice(0, audio)).length, 0);
    assert.deepEqual(targets(r), ['B']); assert.ok(r.snapshot().pads[0].classes.includes('active'));
    assert.equal(r.e.playedNotesCount, 1); assert.equal(r.e.score, 100); assert.equal(r.e.combo, 1);
    assert.equal(r.snapshot().hud.score, '100'); assert.equal(r.snapshot().playedName, 'A');
    r.hit('B'); assert.deepEqual(targets(r), ['A']); assert.equal(r.e.score, 200); assert.equal(r.e.playedNotesCount, 2);
    assert.ok(r.snapshot().pads[1].classes.includes('active')); r.e.stop();
  }
});

test('an incorrect independent pad preserves the goal and cannot dirty or consume it', () => {
  const r = drumTargetRig(); r.e.start(); r.run(3000); r.jump(3001); r.phase('wrong'); r.hit('C');
  const rows = r.trace.filter(t => t.phase === 'wrong'); assert.equal(count(rows, 'target callback'), 0);
  assert.equal(targetClassWrites(rows).length, 0); assert.equal(r.e.playedNotesCount, 0); assert.equal(r.e.score, 0);
  assert.deepEqual(targets(r), ['A']); assert.ok(r.snapshot().pads[2].classes.includes('active'));
  assert.deepEqual(Array.from(r.e.mistakeMeasures), [0]); r.e.stop();
});

test('automatic tempo MISS updates the next target without erasing an independent pressed pad', () => {
  const r = drumTargetRig({ mode: 'tempo' }); r.e.start(); r.run(3300); r.hit('C'); r.run(3375);
  assert.equal(r.e.notesList[0].rating, 'miss'); assert.equal(r.e.playedNotesCount, 1); assert.deepEqual(targets(r), ['B']);
  assert.ok(r.snapshot().pads[2].classes.includes('active'));
  r.run(7000); assert.equal(r.results.length, 1); assert.equal(r.results[0].score, 0); assert.equal(r.results[0].hitCount, 0);
  assert.deepEqual(targets(r), []); assert.equal(r.e.logicTimer, null); assert.equal(r.e.frameId, null); assert.equal(r.jobs.size, 0);
});

test('a new note on the same pad changes engine identity without redundant visual writes', () => {
  const r = drumTargetRig({ notes: [{ beat: 0, type: 'A' }, { beat: 1, type: 'A' }] });
  r.e.start(); r.run(3000); r.jump(3001); r.phase('same pad new note'); r.hit('A');
  const rows = r.trace.filter(t => t.phase === 'same pad new note'); assert.equal(count(rows, 'target callback'), 1);
  assert.equal(targetClassWrites(rows).length, 0); assert.equal(rows.filter(t => t.kind === 'text write' && t.name.startsWith('target-note')).length, 0);
  assert.deepEqual(targets(r), ['A']); assert.equal(r.e.playedNotesCount, 1); assert.ok(r.snapshot().pads[0].classes.includes('active')); r.e.stop();
});

test('restart resets the target snapshot and refreshes cached pad nodes after DOM replacement', () => {
  const r = drumTargetRig(); r.app.targetNoteName.textContent = '준비 중'; r.replacePads(); r.phase('new DOM'); r.load();
  const rows = r.trace.filter(t => t.phase === 'new DOM');
  assert.equal(count(rows, 'target callback'), 1); assert.equal(rows.filter(t => t.kind === 'DOM list query' && t.selector === '.drum-pad').length, 1);
  assert.deepEqual(targets(r), ['A']); assert.equal(r.snapshot().nextName, 'A');
  r.load([{ beat: 0, type: 'B' }], 'wait', 1); assert.deepEqual(targets(r), ['B']);
  assert.equal(r.e.playedNotesCount, 0); assert.equal(r.e.score, 0); assert.equal(r.e.combo, 0);
});

test('no-target initialization and finish publish an empty target once, then a new song can show again', () => {
  const r = drumTargetRig(); r.phase('empty'); r.load([], 'wait', 0); r.e.updateTarget(); r.e.finish();
  const rows = r.trace.filter(t => t.phase === 'empty'); assert.equal(count(rows, 'target callback'), 1);
  assert.deepEqual(targets(r), []); assert.equal(r.results.length, 1);
  r.load([{ beat: 0, type: 'A' }], 'wait', 1); assert.deepEqual(targets(r), ['A']);
});

test('an instrument-switch boundary and main release retain only the requested returning drum target', () => {
  const r = drumTargetRig(); r.e.start(); r.run(3000); r.hit('A'); r.e.stop();
  r.app.currentInstrument = 'piano'; r.app.releaseInputs(); r.app.handleTargetNoteChanged({ name: 'P', midi: 1 });
  assert.equal(r.snapshot().playedName, 'A'); // Modeled target callback never overwrites current input.
  r.app.currentInstrument = 'drum'; r.load([{ beat: 0, type: 'B' }], 'wait', 1);
  assert.equal(r.snapshot().nextName, 'B'); assert.deepEqual(targets(r), ['B']);
  assert.ok(r.snapshot().pads.every(p => !p.classes.includes('active')));
});

test('unchanged shared main calls reuse connected nodes and avoid target text/class writes', () => {
  const r = drumTargetRig(); r.phase('unchanged main');
  r.app.handleTargetNoteChanged({ name: 'A', types: ['A'] }); r.app.handleTargetNoteChanged({ name: 'A', types: ['A'] });
  const rows = r.trace.filter(t => t.phase === 'unchanged main');
  assert.equal(rows.filter(t => t.kind === 'DOM list query').length, 0); assert.equal(targetClassWrites(rows).length, 0);
  assert.equal(rows.filter(t => t.kind === 'text write').length, 0);
  assert.equal(count(rows, 'pad connection read'), 10); // Remaining cheap lifetime checks, not claimed free.
});
