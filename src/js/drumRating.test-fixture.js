import { drumTargetRig } from './drumTarget.test-fixture.js';

// Symbolic basic exercise only; no song/module/audio data is read by this fixture.
export function drumRatingRig({ mode = 'wait', sources = {} } = {}) {
  const r = drumTargetRig({ mode, sources,
    padTypes: ['crash', 'hihat', 'tom', 'snare', 'kick'],
    notes: [{ beat: 0, type: 'kick' }, { beat: 0, type: 'hihat' },
      { beat: 1, type: 'snare' }, { beat: 2, type: 'tom' }], maxBeat: 4 });
  let values = new Set(), content = '', reads = 0;
  const el = {
    get className() { return [...values].join(' '); },
    set className(s) { values = new Set(s.split(/\s+/).filter(Boolean)); },
    get textContent() { return content; }, set textContent(s) { content = String(s); },
    get offsetWidth() { reads++; return 120; },
    classList: { add(...s) { s.forEach(x => values.add(x)); },
      remove(...s) { s.forEach(x => values.delete(x)); }, contains(s) { return values.has(s); } },
  };
  r.e.ratingTextEl = el;
  const snapshot = () => ({ ...r.snapshot(), rating: { text: content, classes: [...values].sort(),
    pending: r.jobs.has(r.e.ratingTimeout) },
    fakeStrikeRequests: r.trace.filter(x => x.kind === 'fake strike').length,
    timerCount: [...r.jobs.values()].filter(x => x.kind === 'timer').length,
    frameCount: [...r.jobs.values()].filter(x => x.kind === 'frame').length });
  return { ...r, el, snapshot, readCount: () => reads };
}
