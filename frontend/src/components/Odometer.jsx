import { useEffect, useRef, useState } from 'react';
import './odometer.css';

// 주행거리계처럼 자리마다 숫자가 위로 굴러가며 바뀐다.
// 처음 띄울 때는 0에서, 값이 바뀌면 이전 숫자에서 굴러간다. 줄어들 때도 위로만 굴러 9 다음 0으로 넘어간다.
// 천 단위 쉼표는 굴리지 않고 그 자리에 그대로 둔다.
const STRIP = Array.from({ length: 20 }, (_, i) => i % 10);

// 시간대를 바꾸면 목록이 다시 그려지며 숫자도 새로 붙는다. 잠깐 전에 같은 자리(id)에 다른 값이 있었으면
// 0부터가 아니라 그 값에서 굴러가게 한다. 값이 같거나 오래 지났으면 '처음 띄우기'로 보고 0에서 굴린다.
const RECENT_MS = 5000;
const last = new Map();
function startFrom(id, text) {
  const hit = id && last.get(id);
  return hit && hit.text !== text && Date.now() - hit.at < RECENT_MS ? hit.text : null;
}

function Digit({ d, from = 0, delay }) {
  // pos: 0~19 띠에서 보이는 칸. 굴러간 뒤 같은 숫자의 0~9 칸으로 몰래 되돌린다.
  const [pos, setPos] = useState(from);
  const [snap, setSnap] = useState(true);
  const posRef = useRef(from);
  useEffect(() => {
    const cur = posRef.current, step = (d - (cur % 10) + 10) % 10;
    const target = cur + step <= 19 ? cur + step : (cur % 10) + step;
    if (target === posRef.current) return undefined;
    const raf = requestAnimationFrame(() => {
      setSnap(false);
      posRef.current = target;
      setPos(target);
    });
    return () => cancelAnimationFrame(raf);
  }, [d]);
  const settle = () => {
    if (posRef.current < 10) return;
    posRef.current %= 10;
    setSnap(true);
    setPos(posRef.current);
  };
  return (
    <span className="odo-digit">
      <span className={`odo-strip${snap ? ' snap' : ''}`} style={{ transform: `translateY(${-pos * 5}%)`, transitionDelay: `${delay}ms` }} onTransitionEnd={settle}>
        {STRIP.map((n, i) => <span key={i}>{n}</span>)}
      </span>
    </span>
  );
}

export default function Odometer({ value, id, className = '' }) {
  const valid = !(value === null || value === undefined || Number.isNaN(+value));
  const text = valid ? Math.round(+value).toLocaleString('ko-KR') : '';
  const [prev] = useState(() => startFrom(id, text));
  useEffect(() => {
    if (!id || !valid) return undefined;
    last.set(id, { text, at: Date.now() });
    return () => last.set(id, { text, at: Date.now() });
  }, [id, text, valid]);
  if (!valid) return <span className={className}>-</span>;
  const chars = [...text];
  // 이전 값의 같은 자리(오른쪽에서 센) 숫자. 없던 자리는 0에서 시작.
  const prevDigits = [...(prev || '')].filter((c) => /\d/.test(c)).reverse();
  let digitIndex = 0;
  const digitsTotal = chars.filter((c) => /\d/.test(c)).length;
  return (
    <span className={`odo ${className}`} aria-label={text} role="img">
      {chars.map((c, i) => {
        // 오른쪽 끝에서부터 센 자리로 key를 잡아야 자리수가 늘어도 일의 자리는 그대로 굴러간다.
        const fromRight = chars.length - i;
        if (!/\d/.test(c)) return <span key={`s${fromRight}`} className="odo-sep" aria-hidden="true">{c}</span>;
        const place = digitsTotal - digitIndex++;
        return <Digit key={`d${fromRight}`} d={+c} from={+(prevDigits[place - 1] || 0)} delay={(digitsTotal - place) * 60} />;
      })}
    </span>
  );
}
