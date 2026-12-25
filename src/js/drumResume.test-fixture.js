import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { resultRetryRig } from './resultRetry.test-fixture.js';

// Real App event handlers, DrumEngine and DrumAudio; symbolic song/tiny DOM from
// the existing retry rig. No App constructor/imports, native audio or devices.
export async function drumResumeRig(state = 'suspended') {
  const r = resultRetryRig(), events = [], requests = [];
  let now = 1000, upperCalls = 0;
  const log = (kind, data = {}) => events.push({ at: now, kind, ...data });
  const Audio = vm.runInNewContext(readFileSync(new URL('./drumAudio.js', import.meta.url), 'utf8')
    .replaceAll('import.meta.env.BASE_URL', "'/oh-my-band/'").replace('export class', 'class') + '\nDrumAudio', {
    window: { AudioContext: class { constructor() { throw Error('Native audio forbidden'); } } },
    fetch() { throw Error('Network forbidden'); }, document: {}, console,
  });
  function context(initial) {
    const ctx = { state: initial, get currentTime() { return now / 1000; }, destination: {},
      resume() {
        const request = requests.length;
        log('context.resume', { state: ctx.state, request });
        let resolve, reject;
        const promise = new Promise((yes, no) => { resolve = yes; reject = no; });
        requests.push({ ctx, succeed() { ctx.state = 'running'; log('resume fulfilled', { request }); resolve(); },
          resolveWithoutRunning() { log('resolved while suspended', { request }); resolve(); },
          fail() { log('resume rejected', { request }); reject(Error('fake resume rejected')); } });
        return promise;
      },
      createBufferSource() { log('fake sample object'); return { buffer: null,
        connect() { log('fake connect'); }, start() { log('fake hit request'); } }; },
      createOscillator() { throw Error('Metronome disabled in this symbolic fixture'); },
    };
    return ctx;
  }
  const audio = new Audio(); audio.ctx = context(state); audio.loaded = true;
  audio.buffers.A = Object.freeze({ symbolic: true });
  const resume = audio.resume;
  audio.resume = function(...args) { upperCalls++; log('audio.resume'); return resume.apply(this, args); };
  r.app.drumAudio = audio; r.app.drumEngine.drumAudio = audio;
  const finished = r.app.handleSongFinished;
  r.app.handleSongFinished = function(...args) { log('song finished'); return finished.apply(this, args); };
  await r.prepare('wait');
  function snapshot() {
    const e = r.app.drumEngine;
    return { at: now, upperCalls, contextCalls: requests.length, contextState: audio.ctx.state,
      playing: e.isPlaying, pending: !!e.startPending, beat: e.currentBeat,
      progress: e.playedNotesCount, score: e.score, results: events.filter(x => x.kind === 'song finished').length,
      button: r.node('btn-play-pause-tempo').textContent,
      timers: [...r.jobs.values()].filter(x => x.delay === 25).length,
      frames: [...r.jobs.values()].filter(x => x.delay === Infinity).length,
      nativeAudioObjects: 0, mediaBytes: 0 };
  }
  return { ...r, audio, events, requests, snapshot,
    click() { return r.node('btn-play-pause-tempo').fire('click'); },
    replaceContext(nextState = 'suspended') { audio.ctx = context(nextState); },
    setTime(value) { now = value; },
    async flush() { for (let i = 0; i < 8; i++) await Promise.resolve(); },
  };
}
