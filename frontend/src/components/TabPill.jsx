// Tab Pill 스프링 애니메이션 세그먼트 컴포넌트 (designbookmark.com/motion/tab-pill 물리 그대로 재구현)
// - 앞쪽 엣지(진행 방향): stiffness 620, damping 40
// - 뒤쪽 엣지(따라오는 꼬리): stiffness 170, damping 19 -> 이동 시 탄성 있게 늘어났다 수축
// - 하단 내비게이션 바에는 사용하지 않고, 화면 내 옵션·분류 선택에만 사용한다.
import { useEffect, useLayoutEffect, useRef } from 'react';
import './TabPill.css';

const LEAD_K = 620;
const LEAD_C = 40;
const TRAIL_K = 170;
const TRAIL_C = 19;

function makeSpring(x) {
  return { x, v: 0, t: x, k: LEAD_K, c: LEAD_C };
}

function tune(s, k, c, reduce) {
  s.k = k;
  s.c = reduce ? 2 * Math.sqrt(k) : c;
}

function stepSpring(s, dt) {
  const a = -s.k * (s.x - s.t) - s.c * s.v;
  s.v += a * dt;
  s.x += s.v * dt;
}

export default function TabPill({
  options,
  value,
  onChange,
  ariaLabel = '옵션 선택',
  className = '',
  tone = 'dark', // 'dark' (#142b30) | 'green' (#007a75)
  compact = false,
}) {
  const wrapRef = useRef(null);
  const pillRef = useRef(null);
  const btnRefs = useRef([]);
  const stateRef = useRef({
    A: makeSpring(0),
    B: makeSpring(0),
    cur: -1,
    raf: 0,
    last: 0,
  });

  const activeIdx = Math.max(
    0,
    options.findIndex((o) => o.value === value),
  );

  const renderPill = () => {
    const pill = pillRef.current;
    if (!pill) return;
    const { A, B } = stateRef.current;
    pill.style.transform = `translateX(${A.x.toFixed(2)}px)`;
    pill.style.width = `${Math.max(0, B.x - A.x).toFixed(2)}px`;
  };

  const startLoop = () => {
    const st = stateRef.current;
    if (st.raf) return;
    st.last = performance.now();
    const tick = (now) => {
      const dt = Math.min((now - st.last) / 1000, 1 / 30);
      st.last = now;
      const sub = 4;
      for (let i = 0; i < sub; i += 1) {
        stepSpring(st.A, dt / sub);
        stepSpring(st.B, dt / sub);
      }
      renderPill();
      const settled =
        Math.abs(st.A.x - st.A.t) < 0.05 &&
        Math.abs(st.A.v) < 0.05 &&
        Math.abs(st.B.x - st.B.t) < 0.05 &&
        Math.abs(st.B.v) < 0.05;
      if (settled) {
        st.A.x = st.A.t;
        st.A.v = 0;
        st.B.x = st.B.t;
        st.B.v = 0;
        renderPill();
        st.raf = 0;
      } else {
        st.raf = requestAnimationFrame(tick);
      }
    };
    st.raf = requestAnimationFrame(tick);
  };

  const moveTo = (idx, snap = false) => {
    const el = btnRefs.current[idx];
    if (!el) return;
    const st = stateRef.current;
    const reduce =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const dir = idx >= st.cur ? 1 : -1;
    st.cur = idx;
    st.A.t = el.offsetLeft;
    st.B.t = el.offsetLeft + el.offsetWidth;
    if (dir > 0) {
      tune(st.B, LEAD_K, LEAD_C, reduce);
      tune(st.A, TRAIL_K, TRAIL_C, reduce);
    } else {
      tune(st.A, LEAD_K, LEAD_C, reduce);
      tune(st.B, TRAIL_K, TRAIL_C, reduce);
    }
    if (snap || reduce) {
      st.A.x = st.A.t;
      st.A.v = 0;
      st.B.x = st.B.t;
      st.B.v = 0;
      renderPill();
    } else {
      startLoop();
    }
  };

  useLayoutEffect(() => {
    const first = stateRef.current.cur === -1;
    moveTo(activeIdx, first);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeIdx, options.length]);

  useEffect(() => {
    const node = wrapRef.current;
    if (!node || typeof ResizeObserver === 'undefined') return undefined;
    const ro = new ResizeObserver(() => moveTo(stateRef.current.cur >= 0 ? stateRef.current.cur : activeIdx, true));
    ro.observe(node);
    return () => {
      ro.disconnect();
      if (stateRef.current.raf) cancelAnimationFrame(stateRef.current.raf);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div
      ref={wrapRef}
      className={`tp-tabs${compact ? ' compact' : ''}${tone === 'green' ? ' green' : ''} ${className}`.trim()}
      role="tablist"
      aria-label={ariaLabel}
    >
      <span ref={pillRef} className="tp-pill" aria-hidden="true" />
      {options.map((opt, idx) => {
        const active = opt.value === value;
        return (
          <button
            key={opt.value}
            ref={(el) => { btnRefs.current[idx] = el; }}
            type="button"
            role="tab"
            aria-selected={active}
            className={active ? 'on' : ''}
            onClick={() => onChange(opt.value)}
          >
            <span>{opt.label}</span>
            {opt.badge > 0 && <em className="tp-badge">{opt.badge}</em>}
          </button>
        );
      })}
    </div>
  );
}
