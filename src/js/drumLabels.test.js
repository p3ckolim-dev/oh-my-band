import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { drumTargetRig } from './drumTarget.test-fixture.js';
import { DRUM_SONGS } from './drumSongs.js';
const html = readFileSync(new URL('../../index.html', import.meta.url), 'utf8');
const mapping = [...html.matchAll(/data-drum="([^"]+)"[^>]*>\s*<span class="pad-name">([^<]+)<\/span>\s*<span class="pad-key">([^<]+)<\/span>/g)].map(m => ({ type: m[1], name: m[2], key: m[3] }));
const source = readFileSync(new URL('../main.js', import.meta.url), 'utf8');
function rig(mode = 'wait') {
  const song = DRUM_SONGS[0], r = drumTargetRig({ mode, notes: song.notes, maxBeat: song.maxBeat, padTypes: mapping.map(p => p.type) });
  const calls = [], target = {};
  r.e.ctx = new Proxy(target, { get(t, key) { return key in t ? t[key] : (...args) => calls.push({ method: key, args, fill: t.fillStyle, stroke: t.strokeStyle, lineWidth: t.lineWidth }); }, set(t, key, value) { t[key] = value; return true; } });
  return { ...r, calls };
}

test('real draw labels match the actual five pad names and unchanged keyboard mapping, above moving pills', () => {
  assert.equal(mapping.length, 5);
  for (const p of mapping) assert.match(source, new RegExp('"' + (p.key === 'Space' ? 'Space' : 'Key' + p.key) + '": "' + p.type + '"'));
  const r = rig(); r.e.currentBeat = 1.3; r.e.draw();
  const labels = r.calls.filter(c => c.method === 'fillText' && mapping.some(p => p.name === c.args[0]));
  assert.deepEqual(labels.map(c => c.args[0]), mapping.map(p => p.name));
  const lastPill = r.calls.findLastIndex(c => c.method === 'arc' && c.args[2] === 11);
  for (const label of labels) {
    assert.ok(r.calls.indexOf(label) > lastPill);
    const halo = r.calls[r.calls.indexOf(label) - 1];
    assert.equal(halo.method, 'strokeText'); assert.deepEqual(halo.args, label.args);
    assert.equal(halo.stroke, '#0f1016'); assert.equal(halo.lineWidth, 4); assert.equal(label.fill, '#f3f4f6');
  }
  assert.equal(r.e.judgmentLineX, 120); assert.equal(r.e.pixelsPerBeat, 180);
});

test('beat labels follow the pills without clipping or occupying the judgment marker', () => {
  const r = rig('tempo');
  for (const width of [280, 344, 409, 800]) for (const beat of [1, 1.3, 15.5]) {
    r.calls.length = 0; r.e.canvas.width = width; r.e.currentBeat = beat; r.e.draw();
    const numbers = r.calls.filter(c => c.method === 'fillText' && /^\d+$/.test(c.args[0]));
    const lastPill = r.calls.findLastIndex(c => c.method === 'arc' && c.args[2] === 11);
    for (const number of numbers) {
      assert.ok(r.calls.indexOf(number) > lastPill);
      assert.ok(number.args[1] > 148); assert.ok(number.args[1] + number.args[0].length * 7 <= width - 4);
      assert.equal(r.calls[r.calls.indexOf(number) - 1].method, 'strokeText');
    }
  }
});

test('real engine/main preserve partial simultaneous targets, active pads and scoring in both orders/modes', () => {
  for (const mode of ['wait', 'tempo']) for (const first of ['kick', 'hihat']) {
    const r = rig(mode); r.e.start(); r.run(4000); r.hit(first);
    const partial = r.snapshot(), remaining = first === 'kick' ? 'hihat' : 'kick';
    assert.deepEqual(partial.pads.filter(p => p.classes.includes('target')).map(p => p.type), [remaining]);
    assert.ok(partial.pads.find(p => p.type === first).classes.includes('active'));
    assert.equal(partial.progress, 1); assert.equal(partial.score, 100); assert.equal(partial.hud.accuracy, '100%');
    r.e.draw(); assert.equal(r.snapshot().playedName, first.toUpperCase());
    r.hit(remaining); assert.equal(r.e.playedNotesCount, 2); assert.equal(r.e.score, 200);
    assert.deepEqual(r.snapshot().pads.filter(p => p.classes.includes('target')).map(p => p.type), ['hihat']);
    r.e.stop();
  }
});
