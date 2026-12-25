// Original shape handoff with optional electronic strike approximations.
import { SamulAudio, SAMUL_ENDING_MS } from './samulAudio.js';
import { SamulStageControl } from './samulStageControl.js';
export const SAMUL_ROLES = [
  { id: 'kkwaenggwari', name: '꽹과리' }, { id: 'janggu', name: '장구' },
  { id: 'buk', name: '북' }, { id: 'jing', name: '징' },
];
const SHAPES = ['●', '◇'];
const PERIOD = 800, ROUNDS = 4;
const HELP = '내 차례 F/J: 원/마름모 · Enter: 시작/정지 · 소리: 전자 합성음 · 3D: 선택 무대';
const HELP_TOUCH = '내 차례: 같은 모양 탭 · 소리: 전자 합성음 · 3D: 선택 무대';

export class SamulController {
  constructor({ onChange = () => {}, onFinish = () => {}, onStrike = () => {}, onSilence = () => {}, now = () => performance.now(),
    schedule = (fn, ms) => setTimeout(fn, ms), cancel = id => clearTimeout(id) } = {}) {
    Object.assign(this, { onChange, onFinish, onStrike, onSilence, now, schedule, cancel });
    this.session = 0; this.hit = 0; this.generation = 0; this.phase = 'idle'; this.timer = null;
  }
  load(role) {
    this.stop();
    this.role = SAMUL_ROLES.find(r => r.id === role);
    if (!this.role) throw Error('역할을 다시 선택해 주세요.');
    this.finishNotBefore = 0; this.usedSynth = false;
    this.turn = 0; this.correct = 0; this.wrong = 0; this.combo = 0; this.maxCombo = 0;
    this.cue = 0; this.prep = 3; this.feedback = '시작하면 준비 신호 3회';
    this.autoCounts = Object.fromEntries(SAMUL_ROLES.map(r => [r.id, 0]));
    this.signals = Object.fromEntries(SAMUL_ROLES.map(r => [r.id, '—']));
    this.emit();
  }
  snapshot() {
    const turn = Math.min(this.turn, ROUNDS * 4 - 1), currentRole = SAMUL_ROLES[turn % 4];
    return { phase: this.phase, role: this.role, turn: this.turn, total: ROUNDS,
      currentRole, myTurn: this.phase === 'waiting' && currentRole.id === this.role?.id,
      target: SHAPES[(Math.floor(turn / 4) + turn % 4) % 2], correct: this.correct, wrong: this.wrong,
      score: this.correct * 100, accuracy: this.correct + this.wrong ? Math.round(100 * this.correct / (this.correct + this.wrong)) : null,
      attempts: this.correct + this.wrong, prep: this.prep, cue: this.cue,
      autoCounts: { ...this.autoCounts }, signals: { ...this.signals },
      autoCount: Object.values(this.autoCounts).reduce((a, b) => a + b, 0),
      feedback: this.phase === 'paused' ? '이어서로 계속하세요' : this.feedback };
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
      if (this.turn === ROUNDS * 4) { this.finish(); return; }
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
    if (!this.prep) { this.openCue(this.origin + 3 * PERIOD); return; }
    this.feedback = `준비 신호 ${this.prep}`;
    this.arm(this.origin + (elapsed + 1) * PERIOD, () => this.prepareStep());
    this.emit();
  }
  openCue(targetAt = this.now()) {
    if (this.turn === ROUNDS * 4) {
      if (this.finishNotBefore > this.now()) { this.arm(this.finishNotBefore, () => this.openCue()); return; }
      this.finish(); return;
    }
    const { currentRole, target } = this.snapshot();
    this.cue++; this.signals[currentRole.id] = target;
    if (currentRole.id === this.role.id) {
      this.phase = 'waiting'; this.feedback = '내 차례 · 같은 모양을 누르세요';
    } else {
      this.phase = 'automatic'; this.autoCounts[currentRole.id]++;
      this.feedback = '내 차례를 기다려요'; this.passNext();
      this.requestStrike({ ending: this.turn === ROUNDS * 4 - 1, role: currentRole.id, side: target === '●' ? 'left' : 'right', kind: 'automatic', generation: this.session, turn: this.turn, key: `${this.session}:auto:${this.turn}`, targetAt });
    }
    this.emit();
  }
  requestStrike(event) {
    if (this.onStrike(event) === true) {
      this.usedSynth = true;
      if (event.ending) this.finishNotBefore = this.now() + SAMUL_ENDING_MS;
    }
  }
  cancelEnding() {
    this.finishNotBefore = 0;
    if (this.turn === ROUNDS * 4 && ['between', 'automatic'].includes(this.phase)) this.finish();
  }
  passNext() {
    const next = Math.floor((this.now() - this.origin) / PERIOD) + 1;
    const due = this.origin + next * PERIOD;
    this.arm(due, () => { this.turn++; this.openCue(due); });
  }
  press(shape) {
    if (!this.snapshot().myTurn || !SHAPES.includes(shape)) return;
    this.requestStrike({ ending: this.turn === ROUNDS * 4 - 1 && shape === this.snapshot().target, role: this.role.id, side: shape === '●' ? 'left' : 'right', kind: 'user', generation: this.session, turn: this.turn, key: `${this.session}:${this.turn}:user:${++this.hit}`, targetAt: this.now() });
    if (shape !== this.snapshot().target) {
      this.wrong++; this.combo = 0; this.feedback = '다른 모양이에요 · 다시 눌러요';
      this.emit(); return;
    }
    this.correct++; this.combo++; this.maxCombo = Math.max(this.maxCombo, this.combo);
    this.phase = 'between'; this.feedback = '확인 · 다음 차례로';
    // Never skip a user's cue or replay overdue automatic signals in a burst.
    this.passNext();
    this.emit();
  }
  finish() {
    if (this.phase === 'finished') return;
    this.phase = 'finished'; this.cancel(this.timer); this.timer = null; ++this.generation;
    this.onSilence(true); this.feedback = '완료'; this.emit();
    this.onFinish({ accuracy: this.snapshot().accuracy, totalNotes: ROUNDS, hitCount: this.correct,
      playedCount: this.correct, score: this.correct * 100, maxCombo: this.maxCombo,
      wrongInputs: this.wrong, mistakeMeasures: [], isDemo: false, usedSynth: this.usedSynth });
  }
  pause() {
    if (!['preparing', 'waiting', 'between', 'automatic'].includes(this.phase)) return;
    this.pausedPhase = this.phase; this.pausedAt = this.now(); this.pausedTimer = this.timer !== null;
    this.cancel(this.timer); this.timer = null; ++this.generation;
    this.finishNotBefore = 0; this.phase = 'paused'; this.onSilence(false); this.emit();
  }
  stop() { ++this.session; this.finishNotBefore = 0; this.phase = 'idle'; this.onSilence(true); this.cancel(this.timer); this.timer = null; ++this.generation; }
}

export class SamulView {
  constructor(area, controller, canInput, sound, app) {
    Object.assign(this, { area, controller, canInput, sound, app }); this.held = new Map();
    this.resultLabels = ['modal-song-label', 'btn-modal-retry', 'btn-modal-lobby'].map(id => {
      const node = document.getElementById(id); return [node, node.textContent];
    });
    area.innerHTML = `<div class="samul-heading"><h3 id="samul-role-title"></h3><button id="samul-sound" type="button" aria-pressed="false">소리 켜기</button><span id="samul-sound-status" role="status">무음</span><button id="samul-stage-toggle" type="button" aria-pressed="false" aria-controls="samul-stage-slot">3D 무대 켜기</button></div>
      <div class="samul-stats">내 진행 <b id="samul-progress">0/4</b> · 정확도 <b id="samul-accuracy">미판정</b> · 점수 <b id="samul-score">0</b></div>
      <div class="samul-board" role="list" aria-label="네 역할의 차례">${SAMUL_ROLES.map(r => `<div class="samul-role" data-role="${r.id}" role="listitem"><strong>${r.name}</strong><span class="samul-owner"></span><b class="samul-signal">—</b><span class="samul-turn">대기</span></div>`).join('')}</div>
      <p id="samul-feedback" role="status"></p><div class="samul-pads" role="group" aria-label="내 모양 패드">
        <button type="button" class="samul-pad" data-shape="●" aria-label="내 원 패드">● <kbd>F</kbd></button>
        <button type="button" class="samul-pad" data-shape="◇" aria-label="내 마름모 패드">◇ <kbd>J</kbd></button></div><div id="samul-stage-slot" hidden></div>`;
    this.pads = [...area.querySelectorAll('.samul-pad')]; this.cards = [...area.querySelectorAll('.samul-role')];
    this.nodes = Object.fromEntries(['role-title', 'progress', 'accuracy', 'score', 'feedback'].map(id => [id, area.querySelector('#samul-' + id)]));
    this.soundButton = area.querySelector('#samul-sound'); this.soundStatus = area.querySelector('#samul-sound-status');
    this.stage = new SamulStageControl({ button: area.querySelector('#samul-stage-toggle'), slot: area.querySelector('#samul-stage-slot'), canInput, visible: () => app.currentInstrument === 'samul' && app.practiceView.classList.contains('active') });
    this.soundButton.addEventListener('keydown', e => { if (['Enter', 'Space'].includes(e.code)) { e.stopPropagation(); if (e.repeat) e.preventDefault(); } });
    this.soundButton.addEventListener('click', () => { if (this.canInput()) this.sound.toggle(); });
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
  renderSound(status) {
    const names = { muted: ['소리 켜기', '무음'], pending: ['소리 취소', '켜는 중'], on: ['소리 끄기', '합성음'], retry: ['소리 재시도', '재시도'] };
    const [button, label] = names[status];
    this.soundButton.textContent = button; this.soundButton.setAttribute('aria-pressed', String(status === 'on'));
    this.soundStatus.textContent = label;
    if (this.app?.currentInstrument === 'samul') this.app.practiceModeBadge.textContent = label;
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
  toggle() {
    this.releaseInputs();
    if (['idle', 'paused'].includes(this.controller.phase)) this.controller.start();
    else this.controller.pause();
  }
  renderRoles(app) {
    app.songsListContainer.textContent = '';
    for (const role of SAMUL_ROLES) {
      const button = document.createElement('button'); button.type = 'button'; button.className = 'song-item';
      button.dataset.samulRole = role.id; button.textContent = role.name;
      button.addEventListener('click', () => app.startPractice({ title: role.name, role: role.id, tempo: 90 }));
      app.songsListContainer.appendChild(button);
    }
  }
  decorateResult(app, stats) {
    document.getElementById('modal-song-label').textContent = '내 역할';
    app.resultModal.querySelector('.modal-header h2').textContent = '시각 연습 완료';
    app.modalSongComposer.textContent = stats.usedSynth ? '합성음으로 연습' : '무음으로 연습';
    document.getElementById('modal-progress-label').textContent = '내 확인';
    document.getElementById('modal-drum-review').hidden = false;
    document.getElementById('modal-drum-review').textContent = `내 점수 ${stats.score} · 오입력 ${stats.wrongInputs}`;
    app.modalPracticeMode.textContent = '도형 차례 연습';
    app.btnModalRetry.textContent = '같은 역할 다시 · 무음'; app.btnModalLobby.textContent = '역할 선택';
  }
  restoreResultLabels() { for (const [node, text] of this.resultLabels) node.textContent = text; }
  render(s, app) {
    this.stage.update(s);
    const text = (node, value) => { if (node.textContent !== String(value)) node.textContent = value; };
    text(this.nodes['role-title'], `내 역할 · ${s.role.name}`);
    text(this.nodes.progress, `${s.correct}/${s.total}`); text(this.nodes.accuracy, s.accuracy === null ? '미판정' : `${s.accuracy}%`);
    text(this.nodes.score, s.score); text(this.nodes.feedback, s.feedback);
    for (const card of this.cards) {
      const id = card.dataset.role, mine = id === s.role.id;
      const current = id === s.currentRole.id && !['idle', 'preparing', 'finished'].includes(s.phase);
      card.classList.toggle('mine', mine); card.classList.toggle('current', current);
      card.dataset.current = String(current); card.dataset.autoCount = String(s.autoCounts[id]);
      text(card.querySelector('.samul-owner'), mine ? '내 역할' : `자동 ${s.autoCounts[id]}`);
      text(card.querySelector('.samul-signal'), s.signals[id]);
      text(card.querySelector('.samul-turn'), current ? s.phase === 'paused' ? '정지' : s.phase === 'between' ? '✓ 확인' : mine ? '▶ 내 차례' : '▶ 자동' : s.phase === 'preparing' ? '준비' : '대기');
    }
    for (const pad of this.pads) {
      pad.classList.toggle('target', s.myTurn && pad.dataset.shape === s.target);
      pad.setAttribute('aria-disabled', String(!s.myTurn));
    }
    if (!app) return;
    document.getElementById('target-note-caption').textContent = '현재 차례';
    const active = !['idle', 'paused', 'finished'].includes(s.phase);
    app.targetNoteName.textContent = s.phase === 'preparing' ? `준비 ${s.prep}` : s.phase === 'idle' ? '준비 3회' : s.phase === 'paused' ? '정지' : s.phase === 'finished' ? '완료' : `${s.currentRole.name} · ${s.myTurn ? '내 차례' : s.phase === 'between' ? '확인' : '자동'} ${s.target}`;
    app.handleStatsChanged(s.accuracy, `${s.correct}/${s.total}`, 100 * s.correct / s.total);
    app.btnPlayPauseTempo.textContent = active ? '⏸ 정지' : s.phase === 'paused' ? '▶ 이어서' : '▶ 시작';
    app.btnPlayPauseTempo.className = active ? 'btn btn-secondary' : 'btn btn-primary';
  }
}

export function createSamul(app, timing = {}) {
  let view, controller;
  const sound = new SamulAudio({ now: timing.now, ...timing.audio, onStatus: status => { if (status !== 'on') controller?.cancelEnding(); view?.renderSound(status); } });
  controller = new SamulController({ ...timing, onStrike: event => { const accepted = sound.strike(event); view?.stage.strike(event); return accepted; }, onSilence: reset => { sound.silence(reset); if (reset) view?.stage.off(); else view?.stage.suspend(); }, onChange: s => {
    if (app.currentInstrument === 'samul' && app.practiceView.classList.contains('active')) view.render(s, app);
  }, onFinish: stats => app.handleSongFinished(stats) });
  view = new SamulView(app.samulArea, controller, () => app.currentInstrument === 'samul' && app.practiceView.classList.contains('active') && !app.help?.isOpen && !app.topModal(), sound, app);
  document.getElementById('play-help').dataset.samulHelp = HELP;
  document.getElementById('play-help').dataset.samulHelpTouch = HELP_TOUCH;
  return { controller, view, sound };
}
