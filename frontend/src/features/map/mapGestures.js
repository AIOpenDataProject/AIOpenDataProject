export function watchBackgroundTap(el, onTap) {
  const downs = new Map();
  let tapTimer = null;
  let multi = false, lastUp = 0;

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
  const cancelAll = () => {
    stopTap();
    downs.clear();
    multi = false;
  };

  el.addEventListener('pointerdown', (event) => {
    if (event.button > 0) return;
    stopTap();

    const point = {
      x: event.clientX,
      y: event.clientY,
      time: Date.now(),
      blocked: isControl(event.target),
    };
    downs.set(event.pointerId, point);
    if (downs.size > 1) multi = true;
  }, true);

  el.addEventListener('pointermove', (event) => {
    const point = downs.get(event.pointerId);
    if (point &&
        Math.hypot(event.clientX - point.x, event.clientY - point.y) >= 10) {
      point.blocked = true;
    }
  }, true);

  const end = (event, cancelled) => {
    const point = downs.get(event.pointerId);
    if (!point) return;

    downs.delete(event.pointerId);
    const wasMulti = multi;
    if (!downs.size) multi = false;

    if (cancelled) {
      stopTap();
      return;
    }
    if (wasMulti || point.blocked) return;
    if (Math.hypot(event.clientX - point.x, event.clientY - point.y) >= 10 ||
        Date.now() - point.time >= 500) return;

    const now = Date.now();
    const doubleTap = now - lastUp < 300;
    lastUp = now;
    if (doubleTap) return;

    tapTimer = setTimeout(() => {
      tapTimer = null;
      onTap(...xy(point));
    }, 300);
  };

  el.addEventListener('pointerup', (event) => end(event, false), true);
  el.addEventListener('pointercancel', (event) => end(event, true), true);
  el.addEventListener('pointerleave', cancelAll);
  el.addEventListener('contextmenu', (event) => {
    if (!isControl(event.target)) event.preventDefault();
  });
}
