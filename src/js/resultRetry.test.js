import { test } from 'node:test';
import assert from 'node:assert/strict';
import { resultRetryRig } from './resultRetry.test-fixture.js';

function resetIsWholeSong(r, mode) {
  const s = r.snapshot();
  assert.equal(s.sameSong, true); assert.equal(s.mode, mode); assert.equal(s.total, 2);
  assert.equal(s.beat, -3); assert.equal(s.judged, 0); assert.equal(s.score, 0); assert.equal(s.accuracySum, 0);
  assert.equal(s.allUnplayed, true); assert.equal(s.progress, '0/2'); assert.equal(s.accuracy, '미판정');
  assert.equal(s.resultOpen, false); assert.equal(s.practiceInert, false); assert.equal(s.active, 'btn-play-pause-tempo');
  assert.equal(s.playing, false); assert.equal(s.timer, null); assert.equal(s.frame, null);
}

test('corrected wait review keeps the measure and its single normal retry prepares the same whole song', async () => {
  const r = resultRetryRig(); await r.prepare('wait'); const e = r.app.drumEngine;
  e.start(); e.update(4 / 1.5); e.hit('C'); e.hit('A'); e.update(1 / 1.5); e.hit('B'); e.update(1);
  assert.equal(r.app.modalAccuracy.textContent, '100%'); assert.match(r.snapshot().review, /복습 마디: 1$/);
  assert.equal(r.snapshot().waitRetryHidden, true);
  assert.equal(r.node('btn-modal-retry').textContent, '처음부터 다시 연습');
  await r.node('btn-modal-retry').fire('click'); resetIsWholeSong(r, 'wait');
  assert.equal(r.trace.filter(x => x.kind === 'actual loadSong').length, 2);
  // Unadvanced fake timers still contain the four 150ms visual beat-light resets, not playback/logic jobs.
  assert.equal(r.jobs.size, 4);
  assert.ok([...r.jobs.values()].every(job => job.delay === 150));
});

test('normal tempo retry preserves tempo mode and resets every target without replaying automatically', async () => {
  const r = resultRetryRig(); await r.prepare('tempo'); r.show();
  assert.equal(r.snapshot().waitRetryHidden, false);
  assert.equal(r.snapshot().waitRetryText, '대기 모드로 처음부터');
  await r.node('btn-modal-retry').fire('click'); resetIsWholeSong(r, 'tempo');
  assert.equal(r.trace.filter(x => x.kind === 'actual loadSong').length, 2);
  assert.equal(r.trace.filter(x => x.kind === 'fake strike').length, 0);
});

test('reviewing measures from tempo changes mode then prepares the same whole song from its lead-in', async () => {
  const r = resultRetryRig(); await r.prepare('tempo'); r.show();
  assert.match(r.snapshot().review, /복습 마디: 1$/);
  await r.node('btn-modal-wait-retry').fire('click'); resetIsWholeSong(r, 'wait');
  assert.equal(r.node('mode-selector').querySelectorAll('.selector-option').find(n => n.classList.contains('active')).dataset.mode, 'wait');
  assert.deepEqual(r.trace.filter(x => x.kind === 'actual loadSong').map(x => [x.sameSong, x.mode, x.targets]), [[true, 'tempo', 2], [true, 'wait', 2]]);
});

test('clean drum results and piano only expose their ordinary mode retry', async () => {
  for (const mode of ['wait', 'tempo']) {
    const r = resultRetryRig(); await r.prepare(mode); r.show([]);
    assert.equal(r.snapshot().waitRetryHidden, true);
    r.app.currentInstrument = 'piano'; r.show([1]);
    assert.equal(r.snapshot().waitRetryHidden, true); assert.equal(r.node('modal-drum-review').hidden, true);
    assert.equal(r.app.modalPracticeMode.textContent, mode === 'wait' ? '대기 연습 (Wait)' : '템포 연습 (Tempo)');
  }
});
