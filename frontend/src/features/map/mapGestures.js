// 지도 빈 곳 제스처 감지 (확대·축소·드래그·슬라이딩·더블탭 시에는 작동하지 않음)
// - 짧은 탭: onTap (화면에서는 선택 해제·팝업 닫기에만 쓴다)
// - 터치로 약 0.5초 길게 누르기: onLongPress (위치 선택). 손가락이 움직이거나 두 손가락이 닿으면 취소.
// - 마우스 오른쪽 클릭: onLongPress (데스크톱 위치 선택)
export const LONG_PRESS_MS = 500;
export function watchBackgroundTap(el, onTap, onLongPress) {
  const downs = new Map();
  let holdTimer = null;
  let tapTimer = null;
  let multi = false;
  let lastUp = 0;
  let lastTransform = 0;
  let lastTouch = 0; // 터치 길게 누르기 뒤에 따라오는 contextmenu 를 우클릭으로 착각하지 않게
  // 화면 전체에 닿아 있는 손가락 수. 두 번째 손가락이 지도 밖(정보창 등)에 닿아도 길게 누르기를 취소한다.
  const fingers = new Set();
  const addFinger = (e) => {
    if (e.pointerType === 'mouse') return;
    fingers.add(e.pointerId);
    if (fingers.size > 1) { multi = true; stopHold(); }
  };
  const dropFinger = (e) => { fingers.delete(e.pointerId); };
  window.addEventListener('pointerdown', addFinger, true);
  window.addEventListener('pointerup', dropFinger, true);
  window.addEventListener('pointercancel', dropFinger, true);
  // 두 번 탭 판정 간격. 카카오맵 더블탭 확대와 맞춰, 느린 더블탭의 첫 탭이 핀을 꽂지 않게 한다.
  const DOUBLE_TAP_MS = 320;

  const stopHold = () => {
    clearTimeout(holdTimer);
    holdTimer = null;
  };
  const stopTap = () => {
    clearTimeout(tapTimer);
    tapTimer = null;
  };
  const xy = (point) => {
    const rect = el.getBoundingClientRect();
    return [point.x - rect.left, point.y - rect.top];
  };
  const isControl = (target) => !!target?.closest?.(
    '.mk, .meet-pin, .drop-pin, .me-dot, [data-map-interactive], button, a, input, textarea, select'
  );

  // 마우스 휠 확대/축소 시 직후 탭 무시
  el.addEventListener('wheel', () => {
    lastTransform = Date.now();
    stopHold();
    stopTap();
  }, { passive: true, capture: true });

  el.addEventListener('pointerdown', (event) => {
    if (event.button > 0) return;
    stopHold();
    stopTap();
    if (!downs.size) multi = fingers.size > 1; // 이전 제스처의 다중 터치 표시가 남아 있지 않게

    const point = {
      x: event.clientX,
      y: event.clientY,
      time: Date.now(),
      blocked: isControl(event.target),
      held: false,
    };
    downs.set(event.pointerId, point);
    if (event.pointerType !== 'mouse') lastTouch = Date.now();
    if (downs.size > 1) {
      multi = true;
      lastTransform = Date.now();
    }
    if (multi || point.blocked) return;

    // 마우스는 길게 누르기 대신 오른쪽 클릭으로 고른다 (왼쪽 버튼 누른 채 잠깐 멈춘 드래그가 핀을 꽂지 않게)
    if (onLongPress && event.pointerType !== 'mouse') {
      holdTimer = setTimeout(() => {
        holdTimer = null;
        if (multi || fingers.size > 1 || point.blocked || downs.get(event.pointerId) !== point) return;
        point.held = true;
        try { navigator.vibrate?.(12); } catch { /* 햅틱을 지원하지 않으면 그냥 넘어간다 */ }
        onLongPress(...xy(point));
      }, LONG_PRESS_MS);
    }
  }, true);

  el.addEventListener('pointermove', (event) => {
    const point = downs.get(event.pointerId);
    if (point && Math.hypot(event.clientX - point.x, event.clientY - point.y) >= 8) {
      point.blocked = true;
      lastTransform = Date.now();
      stopHold();
      stopTap();
    }
  }, true);

  const end = (event, cancelled) => {
    const point = downs.get(event.pointerId);
    if (!point) return;

    downs.delete(event.pointerId);
    stopHold();
    const wasMulti = multi;
    if (!downs.size && fingers.size <= 1) multi = false;

    if (cancelled) {
      stopTap();
      return;
    }
    if (wasMulti || point.blocked || point.held) {
      if (wasMulti) lastTransform = Date.now();
      return;
    }
    if (Math.hypot(event.clientX - point.x, event.clientY - point.y) >= 8 || Date.now() - point.time >= 450) {
      return;
    }
    if (Date.now() - lastTransform < 320) return;

    const now = Date.now();
    const doubleTap = now - lastUp < DOUBLE_TAP_MS;
    lastUp = now;
    if (doubleTap) {
      lastTransform = now;
      stopTap();
      return;
    }

    const tapX = point.x;
    const tapY = point.y;
    tapTimer = setTimeout(() => {
      tapTimer = null;
      if (Date.now() - lastTransform < 320) return;
      onTap(...xy({ x: tapX, y: tapY }));
    }, DOUBLE_TAP_MS);
  };

  el.addEventListener('pointerup', (event) => end(event, false), true);
  el.addEventListener('pointercancel', (event) => end(event, true), true);
  el.addEventListener('pointerleave', () => {
    stopHold();
    downs.clear();
    multi = false;
  });
  el.addEventListener('contextmenu', (event) => {
    if (isControl(event.target)) return;
    event.preventDefault();
    if (!onLongPress || Date.now() - lastTouch < 1200) return;
    stopTap();
    onLongPress(...xy({ x: event.clientX, y: event.clientY }));
  });
}
