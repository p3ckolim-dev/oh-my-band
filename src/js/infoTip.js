// Short help stays in the header, above the playing surface at every viewport.
export function initInfoTip(releaseInput) {
  const trigger = document.getElementById('play-help');
  const tip = document.getElementById('play-help-tip');
  let pinned = false, suppressFocus = false, dismissUntil = 0;
  const close = (restore = false) => {
    tip.hidden = true;
    pinned = false;
    trigger.setAttribute('aria-expanded', 'false');
    releaseInput();
    if (restore) {
      suppressFocus = true;
      trigger.focus({ preventScroll: true });
    }
  };
  const open = () => {
    releaseInput();
    const touch = matchMedia('(pointer: coarse)').matches || innerWidth <= 900;
    tip.textContent = document.body.classList.contains('samul-mode')
      ? '무음 도형 연습입니다. 준비 신호 뒤 내 패드의 같은 모양을 누르세요. F: 원, J: 마름모. 오입력은 진행·점수를 소모하지 않아요. 정확도는 정답/전체 입력입니다. 다른 3역할은 자동 시각 신호이며 점수에서 제외돼요. Enter: 시작·정지.'
      : document.body.classList.contains('drum-mode')
      ? (touch ? '시작을 누른 뒤 빛나는 패드를 탭하세요. 같은 박자는 하나씩 쳐도 돼요.'
        : 'Enter: 시작·정지. S/D/J/K/Space: 하이햇/스네어/탐/크래시/킥.')
      : (touch ? '주황색 건반을 누르세요. 화면 밖의 다음 음은 자동으로 보여요.' : '건반에서 Enter/Space: 연주. Space: 메트로놈.');
    tip.hidden = false;
    trigger.setAttribute('aria-expanded', 'true');
  };
  trigger.addEventListener('focus', () => { if (!suppressFocus) open(); });
  trigger.addEventListener('blur', () => { suppressFocus = false; if (!pinned) close(); });
  trigger.addEventListener('pointerenter', e => {
    if (e.pointerType === 'mouse' && matchMedia('(hover: hover)').matches) open();
  });
  trigger.addEventListener('pointerleave', () => { if (!pinned && document.activeElement !== trigger) close(); });
  trigger.addEventListener('click', () => {
    if (pinned) close(true);
    else { pinned = true; open(); }
  });
  document.addEventListener('pointerdown', e => {
    if (tip.hidden || trigger.contains(e.target) || tip.contains(e.target)) return;
    // Consume the entire dismiss gesture before the pad receives pointerdown/click.
    e.preventDefault(); e.stopImmediatePropagation();
    dismissUntil = performance.now() + 1000;
    close(true);
  }, true);
  for (const type of ['pointerup', 'click']) document.addEventListener(type, e => {
    if (performance.now() >= dismissUntil) return;
    e.preventDefault(); e.stopImmediatePropagation();
    if (type === 'click') dismissUntil = 0;
  }, true);
  document.addEventListener('keydown', e => {
    if (tip.hidden) return;
    if (e.key === 'Escape') {
      e.preventDefault(); e.stopImmediatePropagation(); close(true);
    } else if (!['Tab', 'Enter', ' '].includes(e.key)) e.stopImmediatePropagation();
  }, true);
  window.addEventListener('blur', () => close());
  document.addEventListener('visibilitychange', () => { if (document.hidden) close(); });
  return { close, get isOpen() { return !tip.hidden; } };
}
