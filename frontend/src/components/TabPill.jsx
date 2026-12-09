// Tab Pill 세그먼트 컴포넌트
// - 알약 이동은 CSS transform 전환으로 한다. transform 애니메이션은 브라우저 합성(compositor) 스레드에서 돌아서,
//   목록을 다시 그리느라 메인 스레드가 바빠도 끊기지 않는다. (예전 JS 스프링은 그동안 멈췄음)
// - 누르면 알약과 글자색이 바로 바뀌고, 무거운 화면 갱신(onChange)은 알약이 첫 프레임을 그린 다음으로 미룬다.
// - 하단 내비게이션 바에는 사용하지 않고, 화면 내 옵션·분류 선택에만 사용한다.
import { useEffect, useLayoutEffect, useRef } from 'react';
import './TabPill.css';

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
  const curRef = useRef(-1);

  const activeIdx = Math.max(
    0,
    options.findIndex((o) => o.value === value),
  );
  const activeRef = useRef(activeIdx);
  activeRef.current = activeIdx;

  // animate=false 면 전환 없이 바로 그 자리에 둔다 (처음 그릴 때, 크기가 바뀔 때)
  const moveTo = (idx, animate = true) => {
    const el = btnRefs.current[idx];
    const pill = pillRef.current;
    if (!el || !pill) return;
    curRef.current = idx;
    btnRefs.current.forEach((b, i) => b && b.classList.toggle('on', i === idx)); // 글자색도 바로 바꾼다
    if (!animate) pill.classList.add('tp-instant');
    pill.style.transform = `translateX(${el.offsetLeft}px)`;
    pill.style.width = `${el.offsetWidth}px`;
    if (!animate) {
      void pill.offsetWidth; // 위치를 먼저 확정한 뒤 전환을 다시 켠다
      pill.classList.remove('tp-instant');
    }
  };

  useLayoutEffect(() => {
    if (curRef.current === activeIdx) return;
    moveTo(activeIdx, curRef.current !== -1);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeIdx, options.length]);

  useEffect(() => {
    const node = wrapRef.current;
    if (!node || typeof ResizeObserver === 'undefined') return undefined;
    const ro = new ResizeObserver(() => moveTo(curRef.current >= 0 ? curRef.current : activeRef.current, false));
    ro.observe(node);
    return () => ro.disconnect();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const pick = (idx, next) => {
    if (next === value) { onChange(next); return; }
    moveTo(idx); // 알약은 바로 출발
    // 목록 다시 그리기는 알약 전환이 화면에 시작된 다음(한 프레임 뒤)에 한다
    requestAnimationFrame(() => setTimeout(() => {
      onChange(next);
      // 부모가 값을 바꾸지 않았으면(막힌 선택) 알약을 원래 자리로 돌려놓는다
      requestAnimationFrame(() => {
        if (curRef.current !== activeRef.current) moveTo(activeRef.current);
      });
    }, 0));
  };

  return (
    <div
      ref={wrapRef}
      className={`tp-tabs${compact ? ' compact' : ''}${tone === 'green' ? ' green' : ''} ${className}`.trim()}
      role="tablist"
      aria-label={ariaLabel}
    >
      <span ref={pillRef} className="tp-pill" aria-hidden="true" />
      {options.map((opt, idx) => (
        <button
          key={opt.value}
          ref={(el) => { btnRefs.current[idx] = el; }}
          type="button"
          role="tab"
          aria-selected={opt.value === value}
          className={idx === activeIdx ? 'on' : ''}
          onClick={() => pick(idx, opt.value)}
        >
          <span>{opt.label}</span>
          {opt.badge > 0 && <em className="tp-badge">{opt.badge}</em>}
        </button>
      ))}
    </div>
  );
}
