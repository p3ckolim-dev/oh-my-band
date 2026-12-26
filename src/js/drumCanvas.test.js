import { test } from 'node:test';
import assert from 'node:assert/strict';
import { drumTargetRig } from './drumTarget.test-fixture.js';

function rig(mode = 'wait') {
  const r = drumTargetRig({ mode, notes: [
    { beat: 0, type: 'kick' }, { beat: 0, type: 'hihat' }, { beat: 1, type: 'tom' }
  ], padTypes: ['crash', 'hihat', 'tom', 'snare', 'kick'] });
  const pictures = []; let picture;
  r.e.ctx = new Proxy({}, {
    get(t, key) { return key in t ? t[key] : (...args) => {
      if (key === 'clearRect') { picture = []; pictures.push(picture); }
      if (key === 'arc' && args[2] === 11) picture.push({ x: args[0], y: args[1] });
    }; },
    set(t, key, value) { t[key] = value; return true; }
  });
  r.e.start(); r.run(3100); r.e.draw();
  return { ...r, pictures };
}
function frame(r) {
  const [id, job] = [...r.jobs].find(([, value]) => value.kind === 'frame');
  r.jobs.delete(id); job.fn();
}
const atLine = r => r.pictures.at(-1).filter(p => p.x === 120).map(p => p.y);
const targets = r => r.snapshot().pads.filter(p => p.classes.includes('target')).map(p => p.type);

test('both partial chord orders remove only the hit pill on the next frame, preserving pressed pads and scores', () => {
  for (const mode of ['wait', 'tempo']) for (const first of ['kick', 'hihat']) {
    const r = rig(mode), other = first === 'kick' ? 'hihat' : 'kick';
    if (mode === 'tempo') { r.e.currentBeat = 0; r.e.lastTime = r.audio.ctx.currentTime; r.e.draw(); }
    const n = r.pictures.length, start = r.trace.length;
    r.hit(first);
    assert.equal(r.pictures.length, n); // No synchronous drawing in input/main.
    assert.equal(r.trace.slice(start).filter(t => t.kind === 'method' && t.method === 'draw').length, 0);
    assert.deepEqual(targets(r), [other]);
    assert.ok(r.snapshot().pads.find(p => p.type === first).classes.includes('active'));
    assert.equal(r.e.playedNotesCount, 1); assert.equal(r.e.score, 100);
    frame(r);
    assert.deepEqual(atLine(r), [other === 'kick' ? 216 : 72]);
    r.e.stop();
  }
});

test('forty clamped wait frames skip clears and note visits, while forty changed beats all draw', () => {
  const r = rig(); assert.equal(r.e.currentBeat, 0);
  let n = r.pictures.length, start = r.trace.length;
  for (let i = 0; i < 40; i++) frame(r);
  assert.equal(r.pictures.length - n, 0);
  assert.equal(r.trace.slice(start).filter(t => t.kind === 'note visit' && t.scope === 'draw').length, 0);
  r.e.stop();
  const m = rig(); m.load(); m.e.start(); m.run(4100); m.e.draw();
  n = m.pictures.length;
  for (let i = 1; i <= 40; i++) { m.run(4100 + i * 25); frame(m); }
  assert.equal(m.pictures.length - n, 40); m.e.stop();
});

test('wrong input does not consume or redraw a target, correction removes the rest and next-beat motion still draws', () => {
  const r = rig(); r.hit('kick'); frame(r);
  const n = r.pictures.length;
  r.hit('snare'); frame(r);
  assert.equal(r.pictures.length, n); assert.equal(r.e.playedNotesCount, 1); assert.equal(r.e.score, 100);
  assert.deepEqual(targets(r), ['hihat']);
  r.hit('hihat'); frame(r);
  assert.equal(r.e.score, 200); assert.equal(r.e.playedNotesCount, 2);
  assert.deepEqual(atLine(r), []); assert.deepEqual(targets(r), ['tom']);
  r.run(3200); frame(r); assert.ok(r.pictures.at(-1).every(p => p.y === 120)); r.e.stop();
});

test('resize resets cached pixels even at the same dimensions, including DPR and track geometry changes', () => {
  const r = rig(); let n = r.pictures.length;
  r.e.resizeCanvas(); assert.equal(r.pictures.length, ++n);
  r.e.resizeCanvas(); assert.equal(r.pictures.length, ++n);
  r.environment.window.devicePixelRatio = 2; r.e.resizeCanvas();
  assert.equal(r.e.canvas.width, 1200); assert.equal(r.pictures.length, ++n);
  r.e.canvas.parentElement.getBoundingClientRect = () => ({ width: 344 });
  r.e.resizeCanvas(); assert.equal(r.e.canvas.width, 688); assert.equal(r.pictures.length, ++n);
  r.e.pixelsPerBeat = 160; r.e.draw(); assert.equal(r.pictures.length, ++n);
  r.e.judgmentLineX = 100; r.e.draw(); assert.equal(r.pictures.length, ++n); r.e.stop();
});

test('retry and another song replace cached note identity, reset judgments and render before input', () => {
  const r = rig(); r.hit('kick'); frame(r); const n = r.pictures.length;
  r.load(); assert.ok(r.pictures.length > n); assert.equal(r.e.currentBeat, -3);
  assert.equal(r.e.score, 0); assert.equal(r.e.playedNotesCount, 0);
  assert.ok(r.e.notesList.every(p => !p.played));
  r.load([{ beat: 0, type: 'snare' }]);
  assert.deepEqual(targets(r), ['snare']); assert.ok(r.pictures.at(-1).every(p => p.y === 168));
});

test('pause cancels old frames; unchanged resume retains pixels and a finished track has no played pills', () => {
  const r = rig(), old = r.e.frameId, n = r.pictures.length;
  r.e.pause(); assert.ok(!r.jobs.has(old)); assert.equal(r.e.logicTimer, null);
  r.e.start(); assert.equal(r.pictures.length, n);
  r.hit('kick'); frame(r); r.hit('hihat'); frame(r);
  r.run(4100); r.hit('tom'); frame(r); r.run(5200);
  assert.equal(r.results.length, 1); assert.equal(r.results[0].accuracy, 100);
  assert.equal(r.e.logicTimer, null); assert.equal(r.e.frameId, null);
  r.e.draw(); assert.deepEqual(r.pictures.at(-1), []);
});

test('tempo keeps every draw and its existing miss/score/tick/result rules', () => {
  const r = rig('tempo'), n = r.pictures.length;
  for (let i = 0; i < 40; i++) frame(r);
  assert.equal(r.pictures.length - n, 40);
  r.run(5200); assert.equal(r.results.length, 1);
  assert.equal(r.results[0].score, 0); assert.equal(r.results[0].accuracy, 0);
  assert.equal(r.results[0].playedCount, 3); assert.equal(r.results[0].hitCount, 0);
  assert.equal(r.e.logicTimer, null); assert.equal(r.e.frameId, null);
});
