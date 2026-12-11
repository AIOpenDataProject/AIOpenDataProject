import { useCallback, useEffect, useRef } from 'react';

// 길게 누르기(약 500ms) + 우클릭(contextmenu) 감지 훅.
// 누른 채 조금이라도 움직이면(기본 10px) 스크롤로 간주해 취소하고,
// 길게 누르기가 발동한 뒤 손을 뗄 때 따라오는 click 은 capture 단계에서 막는다.
export default function useLongPress(
  onLongPress,
  { delay = 500, moveTolerance = 10, disabled = false } = {},
) {
  const timerRef = useRef(null);
  const startRef = useRef(null);
  const triggeredRef = useRef(false);
  const suppressUntilRef = useRef(0);
  const callbackRef = useRef(onLongPress);
  callbackRef.current = onLongPress;

  const cancel = useCallback(() => {
    if (timerRef.current !== null) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    startRef.current = null;
  }, []);

  useEffect(() => cancel, [cancel]);
  useEffect(() => { if (disabled) cancel(); }, [disabled, cancel]);

  const fire = useCallback((event) => {
    cancel();
    triggeredRef.current = true;
    suppressUntilRef.current = Date.now() + 800;
    try { navigator.vibrate?.(12); } catch { /* ignore */ }
    callbackRef.current?.(event);
  }, [cancel]);

  const onPointerDown = useCallback((e) => {
    if (disabled) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    triggeredRef.current = false;
    suppressUntilRef.current = 0;
    cancel();
    startRef.current = { x: e.clientX, y: e.clientY, pointerId: e.pointerId };
    timerRef.current = setTimeout(() => {
      fire(e);
    }, delay);
  }, [disabled, cancel, fire, delay]);

  const onPointerMove = useCallback((e) => {
    const s = startRef.current;
    if (!s || s.pointerId !== e.pointerId) return;
    const dx = e.clientX - s.x;
    const dy = e.clientY - s.y;
    if (dx * dx + dy * dy > moveTolerance * moveTolerance) {
      cancel();
    }
  }, [moveTolerance, cancel]);

  const onPointerUp = useCallback(() => {
    cancel();
  }, [cancel]);

  const onPointerCancel = useCallback(() => {
    cancel();
  }, [cancel]);

  const onPointerLeave = useCallback((e) => {
    if (e.pointerType === 'mouse') cancel();
  }, [cancel]);

  const onContextMenu = useCallback((e) => {
    if (disabled) return;
    e.preventDefault();
    cancel();
    // 이미 길게 누르기 타이머로 열렸다면 브라우저 기본 메뉴만 막는다
    if (!triggeredRef.current) {
      suppressUntilRef.current = Date.now() + 400;
      callbackRef.current?.(e);
    }
  }, [disabled, cancel]);

  const onClickCapture = useCallback((e) => {
    if (triggeredRef.current || Date.now() < suppressUntilRef.current) {
      e.preventDefault();
      e.stopPropagation();
      triggeredRef.current = false;
      suppressUntilRef.current = 0;
    }
  }, []);

  return {
    onPointerDown,
    onPointerMove,
    onPointerUp,
    onPointerCancel,
    onPointerLeave,
    onContextMenu,
    onClickCapture,
  };
}
