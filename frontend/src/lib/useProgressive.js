import { useEffect, useRef, useState } from 'react';

// 긴 목록을 한 번에 다 그리면(500줄 이상) 화면이 0.1초 넘게 멈춰서 애니메이션이 끊긴다.
// 처음에는 step 개만 그리고, 목록 끝(센티넬)이 화면 가까이 오면 step 개씩 더 그린다.
// resetKey 가 바뀌면(새 추천 결과·필터 변경) 다시 step 개부터 시작한다. resetKey 는 매번 새로 만드는 값이면 안 된다.
export default function useProgressive(total, resetKey, step = 30) {
  const [count, setCount] = useState(step);
  const [owner, setOwner] = useState(() => resetKey);
  const sentinel = useRef(null);
  if (owner !== resetKey) { setOwner(() => resetKey); setCount(step); }
  const shown = Math.min(count, total);
  const more = shown < total;
  useEffect(() => {
    const node = sentinel.current;
    if (!more || !node || typeof IntersectionObserver === 'undefined') return undefined;
    const io = new IntersectionObserver((entries) => {
      if (entries.some((e) => e.isIntersecting)) setCount((n) => n + step);
    }, { rootMargin: '600px 0px' });
    io.observe(node);
    return () => io.disconnect();
  }, [more, shown, step]);
  return { shown, more, sentinel };
}
