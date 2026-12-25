// One-way optional display adapter. Never calls the practice/audio controller.
export class SamulStageControl {
  constructor({ button, slot, canInput, visible = () => true,
    load = () => import('./samulStage3d.js'), window: win = window, document: doc = document } = {}) {
    Object.assign(this, { button, slot, canInput, visible, load, win, doc });
    this.requested = false; this.version = 0; this.renderer = null; this.module = null; this.pending = null;
    this.readout = { requested: false, loading: false, managingEvents: 0, moduleRequests: 0, droppedPulses: 0, renderer: null };
    slot.__samulStageReadout = this.readout; slot.hidden = true;
    this.onEnvironment = () => { this.sync(); if (this.renderer) { try { this.renderer.resize(); } catch { this.fail(); } } };
    button.addEventListener('keydown', e => { if (['Enter', 'Space'].includes(e.code)) { e.stopPropagation(); if (e.repeat) e.preventDefault(); } });
    this.label('off');
    button.addEventListener('click', () => { if (this.canInput()) { if (this.requested) this.off(); else this.enable(); } });
  }
  label(state) {
    const labels = { off: '3D 무대 켜기', loading: '무대 취소', on: '3D 무대 끄기', retry: '3D 재시도' };
    this.button.textContent = state === 'off' && this.doc.body?.dataset?.offlineSamul === 'true' ? '3D 연결 필요' : labels[state]; this.button.setAttribute('aria-pressed', String(this.requested));
    this.readout.requested = this.requested;
  }
  bind() {
    if (this.readout.managingEvents) return;
    this.win.addEventListener('resize', this.onEnvironment); this.doc.addEventListener('visibilitychange', this.onEnvironment);
    this.readout.managingEvents = 2;
  }
  unbind() {
    this.win.removeEventListener?.('resize', this.onEnvironment); this.doc.removeEventListener?.('visibilitychange', this.onEnvironment);
    this.readout.managingEvents = 0;
  }
  release() {
    if (this.renderer) { this.renderer.dispose(); this.renderer = null; }
  }
  eligible() { return this.requested && !this.doc.hidden && this.visible() && this.latest?.phase !== 'paused' && !(this.win.innerHeight < 500 && this.win.innerWidth >= 600); }
  message(text) { this.slot.hidden = false; this.slot.textContent = text; }
  enable() { if (this.doc.body?.dataset?.offlineSamul === 'true') { this.label('off'); return; } this.requested = true; this.bind(); this.sync(); }
  update(state) {
    this.latest = state;
    if (['idle', 'finished'].includes(state.phase) && this.requested) this.off();
    else if (this.requested) this.sync();
  }
  sync() {
    if (!this.requested) return;
    if (!this.eligible()) {
      ++this.version; this.readout.loading = false; this.release();
      this.label('on');
      this.message(this.doc.hidden ? '무대 대기' : this.latest?.phase === 'paused' ? '정지 중 · 무대 대기' : '가로: 패드 우선');
      return;
    }
    if (this.renderer) {
      try { this.renderer.update(this.latest); } catch { this.fail(); }
      return;
    }
    if (this.readout.loading) return;
    const version = ++this.version; this.readout.loading = true; this.label('loading'); this.message('3D 준비 중');
    if (!this.pending) {
      this.readout.moduleRequests++;
      try { this.pending = Promise.resolve(this.load()).catch(error => { this.pending = null; throw error; }); }
      catch { this.fail(); return; }
    }
    this.pending.then(module => {
      if (version !== this.version || !this.eligible()) return;
      try {
        this.module = module;
        this.renderer = module.createSamulStage(this.slot, () => this.fail());
        this.readout.renderer = this.renderer.metrics;
        this.readout.loading = false; this.label('on'); this.renderer.update(this.latest);
      } catch { this.fail(); }
    }, () => { if (version === this.version && this.requested) this.fail(); });
  }
  strike(event) {
    if (!this.renderer || !this.eligible()) { if (this.requested) this.readout.droppedPulses++; return; }
    try { this.renderer.pulse(event.role, event.key); } catch { this.fail(); }
  }
  suspend() { ++this.version; this.readout.loading = false; this.release(); }
  off() {
    this.requested = false; ++this.version; this.readout.loading = false; this.release(); this.unbind();
    this.slot.textContent = ''; this.slot.hidden = true; this.label('off');
  }
  fail() {
    this.requested = false; ++this.version; this.readout.loading = false; this.release(); this.unbind();
    this.message('3D 없음 · 연습은 계속'); this.label('retry');
  }
}
