// 지도 빈 곳 1탭 감지 (확대·축소·드래그·슬라이딩·더블탭 시에는 작동하지 않음)
export function watchBackgroundTap(el, onTap, onLongPress) {
  const downs = new Map();
  let holdTimer = null;
  let tapTimer = null;
  let multi = false;
  let lastUp = 0;
  let lastTransform = 0;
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
    '.mk, .meet-pin, .me-dot, [data-map-interactive], button, a, input, textarea, select'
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

    const point = {
      x: event.clientX,
      y: event.clientY,
      time: Date.now(),
      blocked: isControl(event.target),
      held: false,
    };
    downs.set(event.pointerId, point);
    if (downs.size > 1) {
      multi = true;
      lastTransform = Date.now();
    }
    if (multi || point.blocked) return;

    if (onLongPress) {
      holdTimer = setTimeout(() => {
        holdTimer = null;
        if (multi || point.blocked || downs.get(event.pointerId) !== point) return;
        point.held = true;
        onLongPress(...xy(point));
      }, 600);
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
    if (!downs.size) multi = false;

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
    if (!isControl(event.target)) event.preventDefault();
  });
}
