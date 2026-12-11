import { useLayoutEffect, useRef, useState } from 'react';
import './slideSeg.css';

// 세그먼트 컨트롤: 다른 칸을 누르면 색칠된 칸(흰 알약)이 그 칸으로 미끄러져 간다.
export default function SlideSeg({ value, options, onChange, label }) {
  const wrap = useRef(null);
  const [pill, setPill] = useState(null);
  useLayoutEffect(() => {
    const el = wrap.current;
    if (!el) return undefined;
    const place = () => {
      const b = el.querySelector(`[data-v="${value}"]`);
      if (b) setPill({ left: b.offsetLeft, width: b.offsetWidth });
    };
    place();
    const ro = new ResizeObserver(place);
    ro.observe(el);
    return () => ro.disconnect();
  }, [value]);
  return (
    <div className="v2-seg slide-seg" role="radiogroup" aria-label={label} ref={wrap}>
      <span className="slide-seg-pill" aria-hidden="true" style={pill ? { width: pill.width, transform: `translateX(${pill.left}px)` } : { opacity: 0 }} />
      {options.map(([v, text]) => (
        <button key={v} type="button" role="radio" aria-checked={value === v} data-v={v} className={value === v ? 'on' : ''} onClick={() => onChange(v)}>{text}</button>
      ))}
    </div>
  );
}
