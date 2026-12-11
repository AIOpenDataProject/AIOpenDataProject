import { useEffect, useRef, useState } from 'react';

// on 이 false → true 로 바뀌는 순간에만 true 를 잠깐 돌려준다(하트 '톡' 모션용).
// 처음 그릴 때 이미 켜져 있던 것은 튀지 않는다. 저장 창을 거쳐 나중에 켜져도 그 순간 한 번 동작한다.
export default function usePopOnTurnOn(on, ms = 450) {
  const prev = useRef(on);
  const [pop, setPop] = useState(false);
  useEffect(() => {
    const turnedOn = on && !prev.current;
    prev.current = on;
    if (!turnedOn) { setPop(false); return undefined; }
    setPop(true);
    const t = setTimeout(() => setPop(false), ms);
    return () => clearTimeout(t);
  }, [on, ms]);
  return pop;
}
