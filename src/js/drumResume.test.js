import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
import { drumResumeRig } from './drumResume.test-fixture.js';

const evidence = {};
after(() => {
  if (process.env.DRUM_RESUME_EVIDENCE) writeFileSync(process.env.DRUM_RESUME_EVIDENCE, JSON.stringify(evidence, null, 2) + '\n');
});
function save(name, r, states) { evidence[name] = { states, events: r.events }; r.app.drumEngine.stop(); }
function idle(r) {
  const s = r.snapshot();
  assert.equal(s.playing, false); assert.equal(s.pending, false);
  assert.equal(s.timers, 0); assert.equal(s.frames, 0); assert.equal(s.results, 0);
}

test('running starts in the input task with one upper call, zero context resumes and one loop pair', async () => {
  const r = await drumResumeRig('running');
  const input = r.click(), s = r.snapshot();
  assert.equal(s.playing, true); assert.equal(s.pending, false);
  assert.equal(s.upperCalls, 1); assert.equal(s.contextCalls, 0);
  assert.equal(s.timers, 1); assert.equal(s.frames, 1);
  r.app.drumEngine.start(); assert.equal(r.snapshot().upperCalls, 1);
  await input; save('running', r, [s]);
});

test('suspended resume is requested immediately once and no beat or loop starts before fulfillment', async () => {
  const r = await drumResumeRig(), input = r.click(), pending = r.snapshot();
  assert.equal(pending.contextCalls, 1); assert.equal(pending.upperCalls, 1);
  assert.equal(pending.pending, true); assert.equal(pending.playing, false);
  assert.equal(pending.timers, 0); assert.equal(pending.frames, 0);
  assert.match(pending.button, /취소/);
  r.app.drumEngine.start(); r.app.drumEngine.start();
  r.setTime(1800); r.app.drumEngine.syncClock();
  assert.equal(r.snapshot().beat, -3); assert.equal(r.snapshot().contextCalls, 1);
  r.requests[0].succeed(); await r.flush(); await input;
  const started = r.snapshot(); assert.equal(started.playing, true);
  assert.equal(started.timers, 1); assert.equal(started.frames, 1);
  assert.equal(r.app.drumEngine.lastTime, 1.8); assert.equal(started.progress, 0);
  save('delayed success', r, [pending, started]);
});

test('rejection stays idle and the same button starts a user-controlled retry', async () => {
  const r = await drumResumeRig(); await r.click();
  r.requests[0].fail(); await r.flush(); idle(r);
  const failed = r.snapshot(); assert.match(failed.button, /실패/);
  await r.click(); assert.equal(r.snapshot().contextCalls, 2);
  r.requests[1].succeed(); await r.flush();
  const retried = r.snapshot(); assert.equal(retried.playing, true);
  assert.equal(retried.timers, 1); assert.equal(retried.frames, 1);
  save('rejection and retry', r, [failed, retried]);
});

test('synchronous resume failure and resolution without running do not start playback', async () => {
  const r = await drumResumeRig();
  const nativeBoundary = r.audio.ctx.resume;
  r.audio.ctx.resume = () => { throw Error('fake synchronous failure'); };
  await r.click(); idle(r); assert.match(r.snapshot().button, /실패/);
  r.audio.ctx.resume = nativeBoundary;
  await r.click(); r.requests[0].resolveWithoutRunning(); await r.flush();
  idle(r); assert.match(r.snapshot().button, /실패/);
  save('non-running outcomes', r, [r.snapshot()]);
});

for (const action of ['button cancel', 'home', 'instrument change', 'song change']) {
  test(`${action} invalidates pending success and rejection without loops or stale UI`, async () => {
    for (const outcome of ['succeed', 'fail']) {
      const r = await drumResumeRig(); await r.click();
      if (action === 'button cancel') await r.click();
      if (action === 'home') await r.node('btn-back-lobby').fire('click');
      if (action === 'instrument change') {
        // Real transition/stopPractice, excluding song-list/music/device components.
        r.app.loadPresetSongsList = () => {};
        r.app.visualizer.setGlowColor = () => {};
        r.app.setupMicrophone = () => {};
        r.app.sourceSelector.parentElement = r.node('source-parent');
        r.app.currentInstrument = 'piano'; r.app.inputSource = 'mic';
        r.app.handleInstrumentChanged();
      }
      if (action === 'song change') {
        const preparation = r.app.startPractice({ ...r.song, title: 'another symbolic state' });
        // Cancel must happen before the module/preparation await resumes.
        assert.equal(r.snapshot().pending, false); await preparation;
      }
      const cancelled = r.snapshot(); idle(r);
      r.requests[0][outcome](); await r.flush(); idle(r);
      assert.equal(r.snapshot().button, cancelled.button);
      assert.equal(r.snapshot().contextCalls, 1);
      save(action + ' ' + outcome, r, [cancelled, r.snapshot()]);
    }
  });
}

test('cancel and start while the same context request is pending share one native request', async () => {
  const r = await drumResumeRig(); await r.click(); await r.click(); await r.click();
  assert.equal(r.snapshot().contextCalls, 1); assert.equal(r.snapshot().pending, true);
  r.requests[0].succeed(); await r.flush();
  const s = r.snapshot(); assert.equal(s.playing, true);
  assert.equal(s.timers, 1); assert.equal(s.frames, 1);
  save('shared pending request', r, [s]);
});

test('old and latest context results cannot overwrite each other or start twice', async () => {
  for (const order of ['old first', 'latest first']) for (const oldOutcome of ['succeed', 'fail']) for (const latestOutcome of ['succeed', 'fail']) {
    const r = await drumResumeRig(); await r.click(); await r.click();
    r.replaceContext(); await r.click();
    assert.equal(r.snapshot().contextCalls, 2);
    let first;
    if (order === 'old first') {
      const pending = r.snapshot(); r.requests[0][oldOutcome](); await r.flush();
      assert.deepEqual(r.snapshot(), pending); first = r.snapshot();
      // The old cleanup must not discard the latest context's pending request.
      r.audio.resume(); assert.equal(r.snapshot().contextCalls, 2);
      r.requests[1][latestOutcome](); await r.flush();
    } else {
      r.requests[1][latestOutcome](); await r.flush(); first = r.snapshot();
      r.requests[0][oldOutcome](); await r.flush(); assert.deepEqual(r.snapshot(), first);
    }
    const final = r.snapshot();
    assert.equal(final.playing, latestOutcome === 'succeed');
    assert.equal(final.timers, latestOutcome === 'succeed' ? 1 : 0);
    assert.equal(final.frames, latestOutcome === 'succeed' ? 1 : 0);
    save(`${order}: old ${oldOutcome}, latest ${latestOutcome}`, r, [first, final]);
  }
});

test('pause and delayed resume preserve the position, score and subsequent synchronous input', async () => {
  const r = await drumResumeRig('running'); await r.click();
  r.app.drumEngine.update(4 / 1.5); r.app.handleDrumHit('A');
  assert.equal(r.snapshot().progress, 1); assert.equal(r.snapshot().score, 100);
  await r.click(); idle(r);
  r.audio.ctx.state = 'suspended'; await r.click();
  const pending = r.snapshot(); assert.equal(pending.beat, 1);
  assert.equal(pending.progress, 1); assert.equal(pending.score, 100);
  r.setTime(2400); r.requests[0].succeed(); await r.flush();
  const resumed = r.snapshot(); assert.equal(resumed.beat, 1);
  assert.equal(resumed.score, 100); assert.equal(r.app.drumEngine.lastTime, 2.4);
  r.app.drumEngine.update(1 / 1.5); r.app.handleDrumHit('B');
  assert.equal(r.snapshot().progress, 2); assert.equal(r.snapshot().score, 200);
  save('pause position and input', r, [pending, resumed, r.snapshot()]);
});

test('shared pad play adds no await, duplicate native resume or unhandled rejection', async () => {
  const r = await drumResumeRig(); await r.click();
  // A pad during pending start keeps the existing sandbox feedback, scoring zero.
  const result = r.app.handleDrumHit('A'); assert.equal(result, undefined);
  assert.equal(r.snapshot().contextCalls, 1); assert.equal(r.snapshot().progress, 0);
  assert.equal(r.events.filter(x => x.kind === 'fake hit request').length, 1);
  r.requests[0].fail(); await r.flush(); idle(r);
  const failed = r.snapshot();
  // Standalone pad rejection is consumed by the synchronous play path too.
  r.audio.play('A'); assert.equal(r.snapshot().contextCalls, 2);
  r.requests[1].fail(); await r.flush();
  save('shared pad rejection', r, [failed, r.snapshot()]);
});

test('finish cancels a pending start and its late result cannot reopen the result or playback', async () => {
  const r = await drumResumeRig(); await r.click();
  r.app.drumEngine.finish(); const finished = r.snapshot();
  assert.equal(finished.results, 1); assert.equal(finished.pending, false);
  r.requests[0].succeed(); await r.flush();
  assert.deepEqual(r.snapshot(), { ...finished, contextState: 'running' });
  save('finish invalidation', r, [finished, r.snapshot()]);
});
