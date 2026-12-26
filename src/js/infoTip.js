// Short help stays in the header, above the playing surface at every viewport.
export function initInfoTip(releaseInput) {
  const trigger = document.getElementById('play-help');
  const tip = document.getElementById('play-help-tip');
  let pinned = false, suppressFocus = false, dismissUntil = 0, watchingDevice = false;
  const device = matchMedia('(pointer: coarse), (max-width: 900px)');
  const close = (restore = false) => {
    tip.hidden = true;
    if (watchingDevice) { device.removeEventListener('change', updateDeviceText); watchingDevice = false; }
    pinned = false;
    trigger.setAttribute('aria-expanded', 'false');
    releaseInput();
    if (restore) {
      suppressFocus = true;
      trigger.focus({ preventScroll: true });
    }
  };
  const updateDeviceText = () => {
    const touch = device.matches;
    const text = document.body.dataset?.offlineSamul === 'true' && !document.body.classList.contains('practice-active')
      ? '사물놀이만 저장됨 · 다른 악기/3D는 연결 필요'
      : !document.body.classList.contains('practice-active')
      ? document.body.classList.contains('samul-mode') ? '역할을 골라 시작 · 기본 무음'
        : touch ? '곡을 탭해 시작. 마이크는 입력 장치에서 연결.'
        : '곡 선택: Enter/Space. 마이크는 입력 장치에서 연결.'
      : document.body.classList.contains('samul-mode')
      ? (touch ? trigger.dataset.samulHelpTouch : trigger.dataset.samulHelp) || '역할 준비 중'
      : document.body.classList.contains('drum-mode')
      ? (touch ? '시작을 누른 뒤 빛나는 패드를 탭하세요. 같은 박자는 하나씩 쳐도 돼요.'
        : 'Enter: 시작·정지. S/D/J/K/Space: 하이햇/스네어/탐/크래시/킥.')
      : (touch ? '주황색 건반을 누르세요. 화면 밖의 다음 음은 자동으로 보여요.' : '건반에서 Enter/Space: 연주. Space: 메트로놈.');
    if (tip.textContent !== text) tip.textContent = text;
  };
  const open = () => {
    releaseInput(); updateDeviceText();
    if (!watchingDevice) { device.addEventListener('change', updateDeviceText); watchingDevice = true; }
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
