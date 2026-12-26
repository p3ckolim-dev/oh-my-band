import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DrumEngine } from './drumEngine.js';
import { DRUM_SONGS } from './drumSongs.js';

const noop = () => {};
const canvas = {
  parentElement: { getBoundingClientRect: () => ({ width: 600 }) },
  style: {}, getContext: () => new Proxy({}, { get: () => noop })
};
globalThis.document = { getElementById: id => id === 'canvas' ? canvas : {
  classList: { add: noop, remove: noop }, textContent: '', offsetWidth: 1
} };
globalThis.window = { devicePixelRatio: 1, addEventListener: noop };
globalThis.getComputedStyle = () => ({ getPropertyValue: () => '' });
const frames = new Map();
let frameId = 0;
globalThis.requestAnimationFrame = cb => { frames.set(++frameId, cb); return frameId; };
globalThis.cancelAnimationFrame = id => frames.delete(id);

function setup(mode = 'wait') {
  let result;
  const sounds = [];
  const engine = new DrumEngine('canvas', { resume: noop, play: type => sounds.push(type) }, {
    onSongFinished: stats => { result = stats; }
  });
  engine.loadSong(DRUM_SONGS[0], mode, 90, false);
  return { engine, sounds, result: () => result };
}

test('a wrong pad cannot consume a chord; both correct pads score independently', () => {
  const { engine, sounds } = setup();
  engine.start();
  engine.update(4 / 1.5);
  engine.hit('snare');
  assert.equal(engine.playedNotesCount, 0);
  engine.hit('kick');
  engine.hit('hihat');
  assert.equal(engine.playedNotesCount, 2);
  assert.equal(engine.score, 200);
  assert.equal(engine.combo, 2);
  assert.deepEqual(sounds, ['snare', 'kick', 'hihat']);
  engine.stop();
});

test('retry clears score, combo, progress, judgments and old animation frames', () => {
  const { engine } = setup();
  engine.start();
  engine.update(4 / 1.5);
  engine.hit('kick');
  const pending = engine.frameId;
  engine.loadSong(DRUM_SONGS[0], 'wait', 90, false);
  assert.equal(frames.has(pending), false);
  assert.equal(engine.currentBeat, -3);
  assert.equal(engine.playedNotesCount, 0);
  assert.equal(engine.score, 0);
  assert.equal(engine.combo, 0);
  assert.equal(engine.maxCombo, 0);
  assert.equal(engine.ratingTextEl.textContent, '');
  assert.ok(engine.notesList.every(n => !n.played && n.rating === null));
  engine.start();
  const old = engine.frameId;
  engine.pause();
  engine.start();
  assert.equal(frames.has(old), false);
  engine.stop();
});

test('tempo misses finish with an exact denominator and review measures', () => {
  const { engine, result } = setup('tempo');
  engine.start();
  engine.update(4 / 1.5);
  engine.hit('kick');
  engine.hit('hihat');
  engine.update(16 / 1.5);
  assert.equal(result().totalNotes, 45);
  assert.equal(result().hitCount, 2);
  assert.equal(result().score, 200);
  assert.equal(result().accuracy, 4);
  assert.deepEqual(result().mistakeMeasures, [1, 2, 3, 4]);
  assert.equal(engine.isPlaying, false);
});

test('a corrected wait-mode mistake retains review measures at 100 percent', () => {
  for (const wrong of [false, true]) {
    const { engine, result } = setup();
    engine.start();
    engine.update(4 / 1.5);
    if (wrong) engine.hit('snare');
    for (const note of engine.notesList) {
      engine.update(Math.max(0, note.beat - engine.currentBeat) / 1.5);
      engine.hit(note.type);
    }
    engine.update(1);
    assert.equal(result().accuracy, 100);
    assert.equal(result().hitCount, 45);
    assert.deepEqual(result().mistakeMeasures, wrong ? [1] : []);
  }
});

test('audio clock advances and schedules existing ticks without a render frame', () => {
  const scheduled = [];
  const audio = { ctx: { currentTime: 0 }, resume: noop, play: noop,
    playMetronomeTick: (when, strong) => scheduled.push({ when, strong }),
    cancelMetronome: noop };
  const engine = new DrumEngine('canvas', audio, {});
  engine.loadSong(DRUM_SONGS[0], 'tempo', 90, true);
  engine.start();
  const renderFrame = engine.frameId;
  audio.ctx.currentTime = .6;
  engine.syncClock();
  engine.scheduleMetronome();
  assert.ok(Math.abs(engine.currentBeat - (-2.1)) < 1e-9);
  assert.equal(engine.frameId, renderFrame);
  assert.ok(Math.abs(scheduled.at(-1).when - 2 / 3) < 1e-9);
  engine.pause();
  assert.equal(engine.logicTimer, null);
  assert.equal(frames.has(renderFrame), false);
});
