// Silent, original shape-matching exercise. No music, audio or device API.
export const SAMUL_ROLES = [
  { id: 'kkwaenggwari', name: '꽹과리' }, { id: 'janggu', name: '장구' },
  { id: 'buk', name: '북' }, { id: 'jing', name: '징' },
];
const SHAPES = ['●', '◇'];
const PERIOD = 800, ROUNDS = 4;

export class SamulController {
  constructor({ onChange = () => {}, onFinish = () => {}, now = () => performance.now(),
    schedule = (fn, ms) => setTimeout(fn, ms), cancel = id => clearTimeout(id) } = {}) {
    Object.assign(this, { onChange, onFinish, now, schedule, cancel });
    this.generation = 0; this.phase = 'idle'; this.timer = null;
  }
  load(role) {
    this.stop();
    this.role = SAMUL_ROLES.find(r => r.id === role);
    if (!this.role) throw Error('역할을 다시 선택해 주세요.');
    this.index = 0; this.correct = 0; this.wrong = 0; this.combo = 0; this.maxCombo = 0;
    this.cue = 0; this.autoCount = 0; this.prep = 3; this.feedback = '시작을 누르면 준비 신호 3회';
    this.emit();
  }
  snapshot() {
    return { phase: this.phase, role: this.role, index: this.index, total: ROUNDS,
      target: SHAPES[this.index % SHAPES.length], correct: this.correct, wrong: this.wrong,
      score: this.correct * 100, accuracy: this.correct + this.wrong ? Math.round(100 * this.correct / (this.correct + this.wrong)) : null,
      prep: this.prep, cue: this.cue, autoCount: this.autoCount, feedback: this.feedback };
  }
  emit() { this.onChange(this.snapshot()); }
  arm(due, action) {
    this.cancel(this.timer);
    const generation = ++this.generation;
    this.due = due; this.nextAction = action;
    this.timer = this.schedule(() => {
      if (generation !== this.generation) return;
      this.timer = null; ++this.generation; action();
    }, Math.max(0, Math.ceil(due - this.now())));
  }
  start() {
    if (this.phase === 'paused') {
      const pausedFor = this.now() - this.pausedAt;
      this.origin += pausedFor; this.phase = this.pausedPhase;
      if (this.pausedTimer) this.arm(this.due + pausedFor, this.nextAction);
      this.emit(); return;
    }
    if (this.phase !== 'idle' || !this.role) return;
    this.origin = this.now(); this.phase = 'preparing'; this.prep = 3;
    this.feedback = '준비 신호 3';
    this.arm(this.origin + PERIOD, () => this.prepareStep());
    this.emit();
  }
  prepareStep() {
    // Derive from the original grid, so delayed display cannot accumulate time.
    const elapsed = Math.floor((this.now() - this.origin) / PERIOD);
    this.prep = Math.max(0, 3 - elapsed);
    if (!this.prep) { this.openCue(); return; }
    this.feedback = `준비 신호 ${this.prep}`;
    this.arm(this.origin + (elapsed + 1) * PERIOD, () => this.prepareStep());
    this.emit();
  }
  openCue() {
    this.phase = 'waiting'; this.cue++; this.autoCount += 3;
    this.feedback = '내 패드에서 같은 모양을 누르세요'; this.emit();
  }
  press(shape) {
    if (this.phase !== 'waiting' || !SHAPES.includes(shape)) return;
    if (shape !== SHAPES[this.index % 2]) {
      this.wrong++; this.combo = 0; this.feedback = '모양이 달라요 · 진행은 그대로, 다시 눌러요';
      this.emit(); return;
    }
    this.correct++; this.combo++; this.maxCombo = Math.max(this.maxCombo, this.combo);
    if (this.correct === ROUNDS) {
      this.phase = 'finished'; this.cancel(this.timer); this.timer = null; ++this.generation;
      this.feedback = '내 역할 확인 완료'; this.emit();
      this.onFinish({ accuracy: this.snapshot().accuracy, totalNotes: ROUNDS, hitCount: this.correct,
        playedCount: this.correct, score: this.correct * 100, maxCombo: this.maxCombo,
        wrongInputs: this.wrong, mistakeMeasures: [], isDemo: false });
      return;
    }
    this.phase = 'between'; this.feedback = '확인했어요 · 다음 신호 준비';
    // Never skip a user's cue or replay overdue automatic signals in a burst.
    const next = Math.floor((this.now() - this.origin) / PERIOD) + 1;
    this.arm(this.origin + next * PERIOD, () => { this.index++; this.openCue(); });
    this.emit();
  }
  pause() {
    if (!['preparing', 'waiting', 'between'].includes(this.phase)) return;
    this.pausedPhase = this.phase; this.pausedAt = this.now(); this.pausedTimer = this.timer !== null;
    this.cancel(this.timer); this.timer = null; ++this.generation;
    this.phase = 'paused'; this.emit();
  }
  stop() { this.cancel(this.timer); this.timer = null; ++this.generation; this.phase = 'idle'; }
}

export class SamulView {
  constructor(area, controller, canInput) {
    Object.assign(this, { area, controller, canInput }); this.held = new Map();
    area.innerHTML = `<div class="samul-heading"><h3 id="samul-role-title"></h3><span>무음 시각 연습</span></div>
      <div class="samul-stats">내 진행 <b id="samul-progress">0/4</b> · 정확도 <b id="samul-accuracy">미판정</b> · 점수 <b id="samul-score">0</b></div>
      <div class="samul-board" role="list" aria-label="네 역할의 시각 신호">${SAMUL_ROLES.map(r => `<div class="samul-role" data-role="${r.id}" role="listitem"><strong>${r.name}</strong><span class="samul-owner"></span><b class="samul-signal">—</b></div>`).join('')}</div>
      <p id="samul-feedback" role="status"></p><div class="samul-pads" role="group" aria-label="내 모양 패드">
        <button type="button" class="samul-pad" data-shape="●" aria-label="내 원 패드">● <kbd>F</kbd></button>
        <button type="button" class="samul-pad" data-shape="◇" aria-label="내 마름모 패드">◇ <kbd>J</kbd></button></div>`;
    this.pads = [...area.querySelectorAll('.samul-pad')]; this.cards = [...area.querySelectorAll('.samul-role')];
    this.nodes = Object.fromEntries(['role-title', 'progress', 'accuracy', 'score', 'feedback'].map(id => [id, area.querySelector('#samul-' + id)]));
    for (const pad of this.pads) {
      pad.addEventListener('pointerdown', e => {
        if (e.pointerType === 'mouse' && e.button !== 0) return;
        e.preventDefault(); if (!this.canInput()) return;
        pad.setPointerCapture(e.pointerId); this.down('pointer:' + e.pointerId, pad);
      });
      for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) pad.addEventListener(type, e => this.up('pointer:' + e.pointerId));
      pad.addEventListener('keydown', e => {
        if (!['Enter', 'Space'].includes(e.code)) return;
        e.preventDefault(); e.stopPropagation(); if (!e.repeat) this.down('native:' + e.code, pad);
      });
      pad.addEventListener('keyup', e => {
        if (!['Enter', 'Space'].includes(e.code)) return;
        e.preventDefault(); e.stopPropagation(); this.up('native:' + e.code);
      });
      pad.addEventListener('blur', () => this.releaseInputs());
      pad.addEventListener('click', e => { if (e.detail === 0) { this.down('activate', pad); this.up('activate'); } });
    }
    window.addEventListener('keyup', e => this.up('key:' + e.code));
    window.addEventListener('blur', () => { this.releaseInputs(); this.controller.pause(); });
    document.addEventListener('visibilitychange', () => { if (document.hidden) { this.releaseInputs(); this.controller.pause(); } });
  }
  down(owner, pad) {
    if (!this.canInput() || this.held.has(owner)) return;
    this.held.set(owner, pad); pad.classList.add('pressed'); this.controller.press(pad.dataset.shape);
  }
  up(owner) {
    const pad = this.held.get(owner); this.held.delete(owner);
    const pointer = owner.startsWith('pointer:') ? Number(owner.slice(8)) : null;
    if (pad && pointer !== null && pad.hasPointerCapture?.(pointer)) pad.releasePointerCapture(pointer);
    if (pad && ![...this.held.values()].includes(pad)) pad.classList.remove('pressed');
  }
  key(code) { if (['KeyF', 'KeyJ'].includes(code)) this.down('key:' + code, this.pads[code === 'KeyF' ? 0 : 1]); }
  releaseInputs() { for (const owner of [...this.held.keys()]) this.up(owner); }
  render(s) {
    const text = (node, value) => { if (node.textContent !== String(value)) node.textContent = value; };
    text(this.nodes['role-title'], `내 역할 · ${s.role.name}`);
    text(this.nodes.progress, `${s.correct}/${s.total}`); text(this.nodes.accuracy, s.accuracy === null ? '미판정' : `${s.accuracy}%`);
    text(this.nodes.score, s.score); text(this.nodes.feedback, s.feedback);
    for (const card of this.cards) {
      const mine = card.dataset.role === s.role.id;
      card.classList.toggle('mine', mine); text(card.querySelector('.samul-owner'), mine ? '내 역할' : '자동 시각');
      text(card.querySelector('.samul-signal'), s.phase === 'preparing' ? s.prep : s.phase === 'idle' ? '—' : s.target);
      card.classList.toggle('auto-cue', !mine && s.cue > 0);
    }
    for (const pad of this.pads) pad.classList.toggle('target', s.phase === 'waiting' && pad.dataset.shape === s.target);
  }
}
