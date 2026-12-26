// Oh My Band - Drum Audio Sampler & Synthesizer
// Bundled Salamander Drumkit samples; see public/audio/drums/ATTRIBUTION.md.
// Synthesis remains a per-instrument fallback when a sample cannot be loaded.

const SAMPLE_URLS = {
  kick: `${import.meta.env.BASE_URL}audio/drums/kick.wav`,
  snare: `${import.meta.env.BASE_URL}audio/drums/snare.wav`,
  hihat: `${import.meta.env.BASE_URL}audio/drums/hihat.wav`,
  tom: `${import.meta.env.BASE_URL}audio/drums/tom.wav`,
  crash: `${import.meta.env.BASE_URL}audio/drums/crash.wav`
};

export class DrumAudio {
  constructor() {
    this.ctx = null;
    this.buffers = {};
    this.loaded = false;
    this.noiseBuffer = null;
  }

  init() {
    if (this.ctx) return;
    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    this.ctx = new AudioContextClass();
    this.createNoiseBuffer();
  }

  createNoiseBuffer() {
    if (!this.ctx) return;
    const bufferSize = this.ctx.sampleRate * 2; // 2 seconds of noise
    const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    this.noiseBuffer = buffer;
  }

  async preloadSamples() {
    this.init();
    const generation = (this.sampleLoadGeneration ?? 0) + 1;
    this.sampleLoadGeneration = generation;
    this.loaded = false;
    const promises = Object.keys(SAMPLE_URLS).map(async (key) => {
      try {
        const response = await fetch(SAMPLE_URLS[key]);
        if (!response.ok) {
          throw new Error(`HTTP ${response.status} loading ${SAMPLE_URLS[key]}`);
        }
        const arrayBuffer = await response.arrayBuffer();
        const audioBuffer = await this.ctx.decodeAudioData(arrayBuffer);
        if (generation === this.sampleLoadGeneration) this.buffers[key] = audioBuffer;
        console.log(`Drum sample [${key}] loaded successfully.`);
      } catch (err) {
        if (generation === this.sampleLoadGeneration) delete this.buffers[key];
        console.warn(`Failed to load drum sample [${key}]. Synthesizer fallback will be used.`, err);
      }
    });

    await Promise.all(promises);
    if (generation !== this.sampleLoadGeneration) return;
    this.loaded = true;
    const detail = this.preparationStatus();
    document.dispatchEvent(new CustomEvent('drum-samples-state', { detail }));
    return detail;
  }

  preparationStatus() {
    const missing = Object.keys(SAMPLE_URLS).filter(key => !this.buffers[key]);
    return missing.length
      ? `음원 준비 실패: ${missing.join(', ')}. 기본 대체음 사용 중. 음원을 다시 준비해 주세요.`
      : '드럼 준비 완료';
  }

  resume() {
    this.init();
    if (this.ctx.state === "running") return null;
    if (this.resumeRequest?.ctx === this.ctx) return this.resumeRequest.promise;
    const request = { ctx: this.ctx };
    this.resumeRequest = request;
    try {
      // Request inside the user's input task; share an outstanding request.
      request.promise = Promise.resolve(request.ctx.resume()).then(() => {
        if (request.ctx.state !== "running") throw new Error('Drum audio did not resume');
      }).finally(() => {
        if (this.resumeRequest === request) this.resumeRequest = null;
      });
      return request.promise;
    } catch (error) {
      this.resumeRequest = null;
      throw error;
    }
  }

  // The existing metronome tone/envelope, now scheduled against the audio clock.
  playMetronomeTick(when, isStrong) {
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.frequency.setValueAtTime(isStrong ? 1000 : 700, when);
    gain.gain.setValueAtTime(.08, when);
    gain.gain.exponentialRampToValueAtTime(.001, when + .05);
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    this.metronomeNodes ??= new Set();
    this.metronomeNodes.add(osc);
    osc.onended = () => { this.metronomeNodes.delete(osc); osc.disconnect(); gain.disconnect(); };
    osc.start(when);
    osc.stop(when + .06);
  }

  cancelMetronome() {
    for (const osc of this.metronomeNodes ?? []) {
      try { osc.stop(); } catch { /* Already ended. */ }
    }
    this.metronomeNodes?.clear();
  }

  play(type) {
    this.init();
    // Pad feedback and scoring stay synchronous, including a rejected resume.
    try { this.resume()?.catch(() => {}); } catch { /* A later start can retry. */ }

    // If real sample is loaded, play it!
    if (this.buffers[type]) {
      this.playSample(type);
    } else {
      // Otherwise fallback to synthesized sound
      this.playSynth(type);
    }
  }

  playSample(type) {
    const source = this.ctx.createBufferSource();
    source.buffer = this.buffers[type];
    source.connect(this.ctx.destination);
    source.start(0);
  }

  playSynth(type) {
    switch (type) {
      case "kick":
        this.synthKick();
        break;
      case "snare":
        this.synthSnare();
        break;
      case "hihat":
        this.synthHihat();
        break;
      case "tom":
        this.synthTom();
        break;
      case "crash":
        this.synthCrash();
        break;
    }
  }

  // --- Web Audio Synthesizers ---

  synthKick() {
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();

    osc.connect(gain);
    gain.connect(this.ctx.destination);

    // Deep pitch sweep (sine wave)
    osc.frequency.setValueAtTime(150, this.ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(0.01, this.ctx.currentTime + 0.15);

    // Gain envelope
    gain.gain.setValueAtTime(1.0, this.ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.01, this.ctx.currentTime + 0.15);

    osc.start(this.ctx.currentTime);
    osc.stop(this.ctx.currentTime + 0.16);
  }

  synthSnare() {
    const now = this.ctx.currentTime;
    
    // Snare snap: Noise passband
    const noiseNode = this.ctx.createBufferSource();
    noiseNode.buffer = this.noiseBuffer;
    
    const noiseFilter = this.ctx.createBiquadFilter();
    noiseFilter.type = "bandpass";
    noiseFilter.frequency.value = 1000;
    
    const noiseGain = this.ctx.createGain();
    noiseGain.gain.setValueAtTime(0.7, now);
    noiseGain.gain.exponentialRampToValueAtTime(0.01, now + 0.2);
    
    noiseNode.connect(noiseFilter);
    noiseFilter.connect(noiseGain);
    noiseGain.connect(this.ctx.destination);

    // Snare tone: Low sine punch
    const osc = this.ctx.createOscillator();
    const oscGain = this.ctx.createGain();
    
    osc.type = "triangle";
    osc.frequency.setValueAtTime(180, now);
    osc.frequency.exponentialRampToValueAtTime(80, now + 0.1);
    
    oscGain.gain.setValueAtTime(0.5, now);
    oscGain.gain.exponentialRampToValueAtTime(0.01, now + 0.1);
    
    osc.connect(oscGain);
    oscGain.connect(this.ctx.destination);

    noiseNode.start(now);
    noiseNode.stop(now + 0.25);
    osc.start(now);
    osc.stop(now + 0.15);
  }

  synthHihat() {
    const now = this.ctx.currentTime;
    
    // High-pitched filtered white noise
    const noiseNode = this.ctx.createBufferSource();
    noiseNode.buffer = this.noiseBuffer;
    
    const filter = this.ctx.createBiquadFilter();
    filter.type = "highpass";
    filter.frequency.value = 7500;
    
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.3, now);
    gain.gain.exponentialRampToValueAtTime(0.01, now + 0.05);
    
    noiseNode.connect(filter);
    filter.connect(gain);
    gain.connect(this.ctx.destination);
    
    noiseNode.start(now);
    noiseNode.stop(now + 0.08);
  }

  synthTom() {
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();

    osc.connect(gain);
    gain.connect(this.ctx.destination);

    // Tom tone sweep
    osc.frequency.setValueAtTime(220, this.ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(85, this.ctx.currentTime + 0.2);

    gain.gain.setValueAtTime(0.8, this.ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.01, this.ctx.currentTime + 0.2);

    osc.start(this.ctx.currentTime);
    osc.stop(this.ctx.currentTime + 0.21);
  }

  synthCrash() {
    const now = this.ctx.currentTime;
    
    // Sizzling long white noise decay
    const noiseNode = this.ctx.createBufferSource();
    noiseNode.buffer = this.noiseBuffer;
    
    const filter = this.ctx.createBiquadFilter();
    filter.type = "highpass";
    filter.frequency.value = 1500;
    
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.5, now);
    gain.gain.exponentialRampToValueAtTime(0.01, now + 1.2);
    
    noiseNode.connect(filter);
    filter.connect(gain);
    gain.connect(this.ctx.destination);
    
    noiseNode.start(now);
    noiseNode.stop(now + 1.3);
  }
}
