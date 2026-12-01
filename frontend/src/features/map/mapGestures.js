export function watchMapGestures(el, { onBackgroundTap, onMarkerTap, startTouchPan }) {
  const downs = new Map();
  const observe = { capture: true, passive: true };
  let tapTimer = null;
  let multi = false, lastUp = 0;
  let usesTouchEvents = false;

  const stopTap = () => {
    clearTimeout(tapTimer);
    tapTimer = null;
  };
  const xy = (point) => {
    const rect = el.getBoundingClientRect();
    return [point.x - rect.left, point.y - rect.top];
  };
  const isControl = (target) => !!target?.closest?.(
    '[data-map-interactive], button, a, input, textarea, select'
  );
  const startMulti = () => {
    if (multi) return;
    multi = true;
    for (const point of downs.values()) point.pan?.finish(true);
  };
  const start = (id, contact, touch = false) => {
    stopTap();
    if (downs.size) startMulti();
    const blocked = isControl(contact.target);
    downs.set(id, {
      x: contact.clientX,
      y: contact.clientY,
      time: Date.now(),
      marker: contact.target?.closest?.('.mk'),
      blocked,
      touch,
      pan: touch && !blocked && !multi ? startTouchPan() : null,
    });
  };

  const moved = (point, contact) =>
    Math.hypot(contact.clientX - point.x, contact.clientY - point.y) >= 10;
  const move = (id, contact) => {
    const point = downs.get(id);
    if (!point) return;
    point.blocked ||= moved(point, contact);
    if (point.blocked && !multi) point.pan?.move(contact.clientX - point.x, contact.clientY - point.y);
  };

  const end = (id, contact, cancelled = false) => {
    const point = downs.get(id);
    if (!point) return;

    if (!cancelled) move(id, contact);
    downs.delete(id);
    const wasMulti = multi;
    point.pan?.finish(cancelled || wasMulti);
    if (!downs.size) multi = false;

    if (cancelled) {
      stopTap();
      return;
    }
    if (wasMulti || point.blocked || Date.now() - point.time >= 500) return;
    if (point.marker) {
      onMarkerTap(point.marker);
      return;
    }

    const now = Date.now();
    const doubleTap = now - lastUp < 300;
    lastUp = now;
    if (doubleTap) return;

    tapTimer = setTimeout(() => {
      tapTimer = null;
      onBackgroundTap(...xy(point));
    }, 300);
  };

  // 모바일 터치는 SDK의 포인터 상태와 독립적으로 손을 뗀 시점까지 관찰한다.
  const observeTouches = (type, handler) => {
    el.addEventListener(type, (event) => {
      if (type === 'touchstart' && !usesTouchEvents) {
        usesTouchEvents = true;
        // 브라우저가 두 종류의 이벤트를 보내더라도 같은 손가락을 한 번만 처리한다.
        for (const [pointerId, point] of downs) {
          if (point.touch) end(pointerId, null, true);
        }
      }
      if (event.touches.length > 1) startMulti();
      for (let index = 0; index < event.changedTouches.length; index += 1) {
        const touch = event.changedTouches[index];
        handler('touch:' + touch.identifier, touch);
      }
      if (!downs.size) multi = false;
    }, observe);
  };
  observeTouches('touchstart', (id, touch) => start(id, touch, true));
  observeTouches('touchmove', move);
  observeTouches('touchend', end);
  observeTouches('touchcancel', (id, touch) => end(id, touch, true));

  el.addEventListener('pointerdown', (event) => {
    const touch = event.pointerType === 'touch';
    if (event.button === 0 && !(touch && usesTouchEvents)) start(event.pointerId, event, touch);
  }, observe);
  el.addEventListener('pointermove', (event) => move(event.pointerId, event), observe);
  el.addEventListener('pointerup', (event) => end(event.pointerId, event), observe);
  const cancelPointer = (event) => end(event.pointerId, event, true);
  el.addEventListener('pointercancel', cancelPointer, observe);
  el.addEventListener('pointerleave', cancelPointer);
  el.addEventListener('contextmenu', (event) => {
    if (!isControl(event.target)) event.preventDefault();
  });
}
