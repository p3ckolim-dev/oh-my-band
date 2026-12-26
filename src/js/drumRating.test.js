import { test } from 'node:test';
import assert from 'node:assert/strict';
import { drumRatingRig } from './drumRating.test-fixture.js';

test('repeated and changed ratings replace the hide timer without a layout read', () => {
  const r = drumRatingRig();
  r.e.triggerRating('perfect'); r.run(200); r.e.triggerRating('perfect');
  r.run(550); assert.ok(r.el.classList.contains('show'));
  r.run(600); r.e.triggerRating('great'); r.run(750);
  assert.equal(r.el.textContent, 'GREAT'); assert.ok(r.el.classList.contains('show'));
  assert.equal(r.el.classList.contains('rating-perfect'), false);
  r.run(1149); assert.ok(r.el.classList.contains('show'));
  r.run(1150); assert.equal(r.el.classList.contains('show'), false);
  assert.equal(r.readCount(), 0); assert.equal(r.jobs.size, 0);
});

for (const mode of ['wait', 'tempo']) {
  test(`${mode}: partial chord, wrong correction and retry preserve score and requests`, () => {
    const r = drumRatingRig({ mode }); r.e.start(); r.run(3000); r.hit('kick');
    assert.equal(r.e.playedNotesCount, 1); assert.equal(r.e.score, 100);
    r.hit('crash'); assert.equal(r.e.playedNotesCount, 1); assert.equal(r.e.score, 100);
    assert.equal(r.el.textContent, '박자와 패드를 확인하세요');
    r.hit('hihat'); assert.equal(r.e.playedNotesCount, 2); assert.equal(r.e.score, 200);
    assert.equal(r.e.combo, 1); assert.equal(r.snapshot().fakeStrikeRequests, 3);
    r.run(3300); r.e.triggerRating('good'); r.run(3550);
    assert.equal(r.el.textContent, 'GOOD'); assert.ok(r.el.classList.contains('show'));
    r.load(); assert.equal(r.e.score, 0); assert.equal(r.e.playedNotesCount, 0);
    assert.equal(r.el.textContent, ''); assert.equal(r.el.classList.contains('show'), false);
    r.e.start(); r.run(6300); r.hit('kick'); r.run(6849);
    assert.ok(r.el.classList.contains('show'));
    r.run(6850); assert.equal(r.el.classList.contains('show'), false);
    r.e.stop(); r.run(8000);
    assert.equal(r.readCount(), 0); assert.equal(r.jobs.size, 0);
  });
}

test('tempo auto MISS keeps the newest rating for 550ms and clears on load', () => {
  const r = drumRatingRig({ mode: 'tempo' }); r.e.start(); r.run(3400);
  assert.equal(r.el.textContent, 'MISS'); assert.equal(r.e.playedNotesCount, 2);
  assert.equal(r.e.score, 0); assert.equal(r.e.combo, 0);
  r.run(3800); assert.ok(r.el.classList.contains('show'));
  r.load(); r.run(6000);
  assert.equal(r.el.textContent, ''); assert.equal(r.el.classList.contains('show'), false);
  assert.equal(r.readCount(), 0); assert.equal(r.jobs.size, 0);
});
