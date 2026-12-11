import { useEffect, useRef, useState } from 'react';

// 당겨서 새로고침: 목록 맨 위(scrollTop 0)에서 아래로 끌면 pull 만큼 표시가 내려오고,
// 기준(TRIGGER) 이상 당겼다 놓으면 onRefresh() 를 부른다. loading 이 끝나면 표시를 올려 숨긴다.
export const TRIGGER = 64;
const MAX = 96;
const MIN_SPIN = 600; // 너무 빨리 끝나도 도는 모습이 잠깐은 보이게

export default function usePullToRefresh(onRefresh, loading) {
  const [pull, setPull] = useState(0);
  const [refreshing, setRefreshing] = useState(false);
  const start = useRef(null);
  const startedAt = useRef(0);
  const sawLoading = useRef(false);

  useEffect(() => {
    if (!refreshing) return undefined;
    if (loading) { sawLoading.current = true; return undefined; }
    // 불러오기가 시작됐다가 끝났거나, 시작조차 안 된 채 시간이 지나면 숨긴다
    const wait = Math.max(0, MIN_SPIN - (Date.now() - startedAt.current));
    const t = setTimeout(() => { setRefreshing(false); setPull(0); }, sawLoading.current ? wait : wait + 300);
    return () => clearTimeout(t);
  }, [refreshing, loading]);

  const onTouchStart = (e) => {
    if (refreshing || e.currentTarget.scrollTop > 0) { start.current = null; return; }
    start.current = e.touches[0].clientY;
  };
  const onTouchMove = (e) => {
    if (start.current == null) return;
    const dy = e.touches[0].clientY - start.current;
    if (dy <= 0 || e.currentTarget.scrollTop > 0) { setPull(0); return; }
    setPull(Math.min(MAX, dy * 0.5)); // 손가락보다 천천히 따라온다
  };
  const onTouchEnd = () => {
    if (start.current == null) return;
    start.current = null;
    if (pull >= TRIGGER) {
      setRefreshing(true); setPull(TRIGGER); startedAt.current = Date.now(); sawLoading.current = false;
      onRefresh();
    } else setPull(0);
  };
  return { pull, refreshing, handlers: { onTouchStart, onTouchMove, onTouchEnd, onTouchCancel: onTouchEnd } };
}
