// Electronic approximations of isolated strikes, not recordings or a traditional pattern.
// This module defines parameters only. No audio object exists until enable().
export const SAMUL_ENDING_MS = 120; // Last cue only: 15 ms attack plus 105 ms release.
export const SAMUL_TIMBRES = Object.freeze({
  buk: { frequencies: [110, 165], levels: [0.32, 0.10], ratio: 0.5, attack: 0.005, duration: 0.32 },
  jangguLeft: { frequencies: [180, 295], levels: [0.22, 0.12], ratio: 0.65, attack: 0.003, duration: 0.22 },
  jangguRight: { frequencies: [360, 610], levels: [0.20, 0.10], ratio: 0.85, attack: 0.003, duration: 0.15 },
  kkwaenggwari: { frequencies: [1280, 1913, 2837], levels: [0.12, 0.08, 0.045], ratio: 0.96, attack: 0.002, duration: 0.14 },
  jing: { frequencies: [240, 349, 487, 673], levels: [0.12, 0.08, 0.045, 0.025], ratio: 0.99, attack: 0.015, duration: 1.6 },
});
export class SamulAudio {
  constructor({ now = () => performance.now(), contextFactory = () => {
    const Context = window.AudioContext || window.webkitAudioContext;
    if (!Context) throw Error('Audio unavailable');
    return new Context();
  }, onStatus = () => {} } = {}) {
    Object.assign(this, { now, contextFactory, onStatus });
    this.ctx = null; this.enabled = false; this.pending = null; this.epoch = 0;
    this.status = 'muted'; this.voices = new Set(); this.seen = new Set();
  }
  update(status) { this.status = status; this.onStatus(status); }
  enable() {
    if (this.pending) return this.pending;
    const epoch = ++this.epoch;
    try {
      this.ctx ??= this.contextFactory();
      if (this.ctx.state === 'running') { this.enabled = true; this.update('on'); return Promise.resolve(true); }
      this.enabled = false; this.update('pending');
      // Called inside the user's click, before any await or queued continuation.
      const resumed = this.ctx.resume();
      this.pending = Promise.resolve(resumed).then(() => {
        if (epoch !== this.epoch) return false;
        if (this.ctx.state !== 'running') throw Error('Audio remains suspended');
        this.enabled = true; this.update('on'); return true;
      }).catch(() => {
        if (epoch === this.epoch) { this.enabled = false; this.update('retry'); }
        return false;
      }).finally(() => { if (epoch === this.epoch) this.pending = null; });
      return this.pending;
    } catch {
      this.enabled = false; this.update('retry'); return Promise.resolve(false);
    }
  }
  cancelVoices() {
    for (const voice of this.voices) {
      for (const node of voice.sources) { try { node.stop(); } catch {} }
      for (const node of [...voice.sources, ...voice.gains]) { try { node.disconnect(); } catch {} }
    }
    this.voices.clear();
  }
  silence(reset = true) {
    const wasPending = !!this.pending;
    ++this.epoch; this.pending = null; this.cancelVoices();
    if (reset || wasPending) { this.enabled = false; this.update('muted'); }
  }
  toggle() { if (this.enabled || this.pending) { this.silence(); return Promise.resolve(false); } return this.enable(); }
  strike({ role, side, key, targetAt, ending = false }) {
    if (this.seen.has(key)) return false;
    this.seen.add(key); if (this.seen.size > 64) this.seen.delete(this.seen.values().next().value);
    if (!this.enabled || this.ctx?.state !== 'running') return false;
    const design = SAMUL_TIMBRES[role === 'janggu' ? side === 'left' ? 'jangguLeft' : 'jangguRight' : role];
    if (!design) return false;
    const voice = { sources: [], gains: [] }; this.voices.add(voice);
    try {
      const at = this.ctx.currentTime + Math.max(0, (targetAt - this.now()) / 1000);
      const duration = ending ? Math.min(design.duration, SAMUL_ENDING_MS / 1000) : design.duration;
      const end = at + duration;
      let ended = 0;
      design.frequencies.forEach((frequency, i) => {
        const source = this.ctx.createOscillator(); voice.sources.push(source);
        const gain = this.ctx.createGain(); voice.gains.push(gain);
        source.type = 'sine';
        source.frequency.setValueAtTime(frequency, at);
        source.frequency.exponentialRampToValueAtTime(frequency * design.ratio, end);
        gain.gain.setValueAtTime(0.0001, at);
        gain.gain.exponentialRampToValueAtTime(design.levels[i], at + design.attack);
        gain.gain.exponentialRampToValueAtTime(0.0001, end);
        source.connect(gain); gain.connect(this.ctx.destination);
        source.onended = () => {
          source.disconnect(); gain.disconnect();
          if (++ended === design.frequencies.length) this.voices.delete(voice);
        };
        source.start(at); source.stop(end);
      });
      return true;
    } catch { this.silence(); this.update('retry'); return false; }
  }
}
