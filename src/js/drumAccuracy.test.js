import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { drumTargetRig } from './drumTarget.test-fixture.js';

// Symbolic targets and fake clocks/audio only; this fixture runs the actual engine and main callbacks.
test('unjudged, wrong independent pad and reload do not show a fabricated percentage', () => {
  for (const mode of ['wait', 'tempo']) {
    const r = drumTargetRig({ mode });
    assert.equal(r.snapshot().hud.accuracy, '미판정');
    r.e.start(); r.run(3000); r.hit('C');
    assert.equal(r.e.playedNotesCount, 0); assert.equal(r.e.score, 0);
    assert.equal(r.snapshot().hud.accuracy, '미판정');
    r.hit('A'); assert.equal(r.snapshot().hud.accuracy, '100%');
    r.load(); assert.equal(r.snapshot().hud.accuracy, '미판정');
    assert.equal(r.e.accuracySum, 0); assert.equal(r.e.playedNotesCount, 0);
    r.e.stop();
  }
});

test('two perfect partial-chord targets show 2/45 and 100 percent while final MISS remains 4 percent', () => {
  const notes = Array.from({ length: 45 }, (_, i) => ({ beat: i < 2 ? 0 : i - 1, type: i === 1 ? 'B' : 'A' }));
  for (const mode of ['wait', 'tempo']) {
    const r = drumTargetRig({ mode, notes, maxBeat: 45 });
    r.e.start(); r.run(3000); r.hit('A');
    assert.equal(r.snapshot().hud.progress, '1/45'); assert.equal(r.snapshot().hud.accuracy, '100%');
    r.hit('B'); assert.equal(r.snapshot().hud.progress, '2/45');
    assert.equal(r.snapshot().hud.accuracy, '100%'); assert.equal(r.e.score, 200);
    assert.equal(r.app.progressBar.style.width, `${2 / 45 * 100}%`);
    assert.equal(r.e.getOverallAccuracy(), 4);
    if (mode === 'tempo') {
      r.run(51000); assert.equal(r.results.length, 1);
      assert.equal(r.results[0].accuracy, 4); assert.equal(r.results[0].hitCount, 2);
      assert.equal(r.results[0].playedCount, 45); assert.equal(r.results[0].score, 200);
      assert.equal(r.jobs.size, 0);
    }
    r.e.stop();
  }
});

test('weighted perfect/great/good plus automatic MISS use judged targets in the live denominator', () => {
  const r = drumTargetRig({ mode: 'tempo', notes: [{ beat: 0, type: 'A' }, { beat: 1, type: 'B' }, { beat: 2, type: 'A' }, { beat: 3, type: 'B' }], maxBeat: 4 });
  r.e.start(); r.run(3000); r.hit('A'); r.run(4170); r.hit('B'); r.run(5300); r.hit('A');
  assert.deepEqual(Array.from(r.e.notesList, n => n.rating), ['perfect', 'great', 'good', null]);
  assert.equal(r.e.accuracySum, 245); assert.equal(r.snapshot().hud.accuracy, '82%');
  assert.equal(r.e.score, 245); r.run(8000);
  assert.equal(r.snapshot().hud.accuracy, '61%'); assert.equal(r.results[0].accuracy, 61);
  assert.equal(r.results[0].hitCount, 3); assert.equal(r.results[0].playedCount, 4);
});

test('live HUD reads accumulators without any all-note query, including empty songs', () => {
  const r = drumTargetRig(); r.phase('hud only');
  for (let i = 0; i < 40; i++) r.e.updateStatsHUD();
  const rows = r.trace.filter(x => x.phase === 'hud only');
  assert.equal(rows.filter(x => x.kind === 'note visit').length, 0);
  assert.equal(rows.filter(x => x.kind === 'method' && x.method === 'getOverallAccuracy').length, 0);
  assert.equal(rows.filter(x => x.kind === 'stats callback').length, 40);
  const empty = drumTargetRig({ notes: [], maxBeat: 0 });
  assert.equal(empty.snapshot().hud.accuracy, '미판정');
  assert.equal(empty.app.progressBar.style.width, '0%');
});

function resultRig() {
  const nodes = new Map();
  const get = id => { if (!nodes.has(id)) nodes.set(id, { textContent: '', className: '', style: {}, hidden: false }); return nodes.get(id); };
  const source = readFileSync(new URL('../main.js', import.meta.url), 'utf8');
  const App = vm.runInNewContext(source.replace(/^import[^\n]*\n/gm, '').replace('new App();', '') + '\nApp', { document: { getElementById: get } });
  const app = Object.create(App.prototype);
  Object.assign(app, { currentInstrument: 'drum', practiceMode: 'wait', currentSong: { title: 'symbol', composer: 'fixture' },
    modalCrown: get('crown'), modalSongTitle: get('song'), modalSongComposer: get('composer'), modalRank: get('rank'), modalAccuracy: get('accuracy'), modalProgress: get('progress'), modalPracticeMode: get('mode'),
    resultModal: { querySelector: () => get('heading') }, openModal() { this.openCount = (this.openCount ?? 0) + 1; } });
  return { app, get, show: stats => app.showResultModal({ accuracy: 100, totalNotes: 45, hitCount: 45, playedCount: 45, score: 4500, maxCombo: 45, mistakeMeasures: [], ...stats }) };
}

test('real result method distinguishes hit targets from judged progress and preserves final accuracy and review', () => {
  const r = resultRig(); r.app.practiceMode = 'tempo'; r.show({ accuracy: 4, hitCount: 2, score: 200, maxCombo: 2, mistakeMeasures: [1, 2, 3, 4] });
  assert.equal(r.app.modalProgress.textContent, '2 / 45');
  assert.equal(r.get('modal-progress-label').textContent, '적중');
  assert.equal(r.get('modal-judged-progress').textContent, '판정 45 / 45');
  assert.equal(r.app.modalAccuracy.textContent, '4%'); assert.equal(r.app.modalRank.textContent, 'D');
  assert.equal(r.get('modal-drum-review').textContent, '점수 200 · 최대 콤보 2 · 복습 마디: 1, 2, 3, 4');
  assert.equal(r.get('btn-modal-wait-retry').hidden, false); assert.equal(r.app.openCount, 1);
});

test('wait results keep corrected review measures at 100 percent without a duplicate whole-song retry', () => {
  const r = resultRig(); r.show(); assert.equal(r.get('btn-modal-wait-retry').hidden, true);
  r.show({ mistakeMeasures: [2] }); assert.equal(r.app.modalAccuracy.textContent, '100%');
  assert.equal(r.get('btn-modal-wait-retry').hidden, true);
  assert.match(r.get('modal-drum-review').textContent, /복습 마디: 2$/);
  r.show(); assert.equal(r.get('btn-modal-wait-retry').hidden, true);
});

test('shared piano result keeps its existing counts, rank thresholds and mode; drum-only progress is hidden', () => {
  const r = resultRig(); r.show(); r.app.currentInstrument = 'piano';
  r.show({ accuracy: 67, totalNotes: 42, hitCount: undefined });
  assert.equal(r.app.modalProgress.textContent, '28 / 42'); // Existing piano fallback is deliberately unchanged.
  assert.equal(r.get('modal-progress-label').textContent, '진행도');
  assert.equal(r.get('modal-judged-progress').hidden, true);
  assert.equal(r.get('modal-drum-review').hidden, true); assert.equal(r.get('btn-modal-wait-retry').hidden, true);
  for (const [accuracy, rank] of [[0, 'D'], [60, 'C'], [75, 'B'], [90, 'A'], [95, 'S']]) {
    r.show({ accuracy }); assert.equal(r.app.modalRank.textContent, rank);
  }
  assert.equal(r.app.modalPracticeMode.textContent, '대기 연습 (Wait)');
});
