// 모바일(Android)·브라우저 뒤로가기 버튼으로 열려 있는 오버레이를 위에서부터 하나씩 닫는 훅.
// 오버레이가 열리면 history 항목을 하나 쌓고, popstate가 오면 맨 위 오버레이를 닫는다.
// X 버튼·배경 클릭·액션으로 직접 닫으면 history.go(-n)으로 쌓아 둔 항목을 소비해
// 히스토리가 불어나지 않게 맞춘다(이때 발생하는 popstate는 다시 닫기를 부르지 않는다).
import { useEffect, useRef } from 'react';

const STATE_KEY = '__floBack';

function depthOf(state, sid) {
  const marker = state?.[STATE_KEY];
  return marker && marker.sid === sid && Number.isInteger(marker.depth) && marker.depth > 0
    ? marker.depth
    : 0;
}

function withMarker(currentState, sid, depth) {
  const base = currentState && typeof currentState === 'object' ? currentState : {};
  return { ...base, [STATE_KEY]: { sid, depth } };
}

export function createBackManager(win) {
  const sid = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
  const stack = []; // [{ id, onClose }] — 열린 순서(LIFO)
  let nextId = 1;
  let historyDepth = 0;
  let traversing = false;
  let expectedDepth = 0;
  let syncScheduled = false;
  let listening = false;

  const scheduleSync = () => {
    if (syncScheduled || !win?.history) return;
    syncScheduled = true;
    queueMicrotask(flush);
  };

  const flush = () => {
    syncScheduled = false;
    if (!win?.history || traversing) return;

    const desired = stack.length;
    if (desired > historyDepth) {
      while (historyDepth < desired) {
        const nextDepth = historyDepth + 1;
        try {
          win.history.pushState(withMarker(win.history.state, sid, nextDepth), '');
          historyDepth = nextDepth;
        } catch {
          break;
        }
      }
    } else if (desired < historyDepth) {
      const delta = historyDepth - desired;
      traversing = true;
      expectedDepth = desired;
      try {
        win.history.go(-delta);
      } catch {
        traversing = false;
        historyDepth = desired;
      }
    }
  };

  const closeTop = (count) => {
    if (count <= 0 || !stack.length) return;
    const start = Math.max(0, stack.length - count);
    // onClose 안에서 새 오버레이를 바로 열어도 방금 연 항목을 닫지 않도록 미리 잘라 둔다.
    const closing = stack.splice(start).reverse();
    for (const entry of closing) entry.onClose();
  };

  const onPopState = (event) => {
    const newDepth = depthOf(event?.state ?? win?.history?.state, sid);

    if (traversing) {
      traversing = false;
      historyDepth = newDepth;
      // 직접 닫기로 호출한 history.go(-delta)가 끝난 시점.
      // 그 사이에 사용자가 뒤로가기를 더 눌러 expectedDepth보다 얕아진 경우에만 초과분만큼 닫는다.
      const extraBack = Math.max(0, expectedDepth - newDepth);
      try {
        closeTop(extraBack);
      } finally {
        scheduleSync();
      }
      return;
    }

    historyDepth = newDepth;
    const toClose = Math.max(0, stack.length - historyDepth);
    try {
      closeTop(toClose);
    } finally {
      // 앞으로가기 등으로 이미 닫힌 오버레이의 빈 항목으로 들어온 경우 바로 정리한다.
      if (historyDepth > stack.length) scheduleSync();
    }
  };

  const ensureListener = () => {
    if (listening || !win?.addEventListener) return;
    listening = true;
    win.addEventListener('popstate', onPopState);
  };

  const register = (onClose) => {
    ensureListener();
    const id = nextId++;
    stack.push({ id, onClose });
    scheduleSync();
    return id;
  };

  const unregister = (id) => {
    const idx = stack.findIndex((item) => item.id === id);
    if (idx === -1) return;
    stack.splice(idx, 1);
    scheduleSync();
  };

  const destroy = () => {
    if (listening && win?.removeEventListener) {
      win.removeEventListener('popstate', onPopState);
      listening = false;
    }
    stack.length = 0;
  };

  return {
    register,
    unregister,
    destroy,
    get depth() { return historyDepth; },
    get size() { return stack.length; },
  };
}

let defaultManager = null;

function getDefaultManager() {
  if (typeof window === 'undefined') return null;
  if (!defaultManager) defaultManager = createBackManager(window);
  return defaultManager;
}

export default function useBackClose(open, onClose) {
  const closeRef = useRef(onClose);
  closeRef.current = onClose;

  useEffect(() => {
    if (!open) return undefined;
    const manager = getDefaultManager();
    if (!manager) return undefined;
    const id = manager.register(() => closeRef.current?.());
    return () => manager.unregister(id);
  }, [open]);
}
