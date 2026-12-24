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
    tip.textContent = document.body.classList.contains('drum-mode')
      ? '시작 후 빛나는 패드를 모두 치세요. Enter: 시작·정지.'
      : '화면 건반으로 연주하세요. Space: 메트로놈 시작·정지.';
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
