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
