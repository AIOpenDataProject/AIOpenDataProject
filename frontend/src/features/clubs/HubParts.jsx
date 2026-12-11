// 운동 모임 화면 부품: 밑줄 슬라이딩 탭, 정렬 드롭다운, 모집 필터 토글, 선 아이콘.
import { useEffect, useLayoutEffect, useRef, useState } from 'react';

export const line = (children, size = 14) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{children}</svg>
);
export const IC = {
  pin: line(<><path d="M12 21s-7-6.2-7-11.5A7 7 0 0 1 19 9.5C19 14.8 12 21 12 21z" /><circle cx="12" cy="9.5" r="2.5" /></>),
  calendar: line(<><rect x="3.5" y="5" width="17" height="15.5" rx="2.5" /><path d="M3.5 10h17M8 3v4M16 3v4" /></>),
  users: line(<><circle cx="9" cy="8" r="3.4" /><path d="M2.8 20a6.2 6.2 0 0 1 12.4 0M15.5 4.9a3.4 3.4 0 0 1 0 6.2M17.6 14.4a6.2 6.2 0 0 1 3.6 5.6" /></>),
  clock: line(<><circle cx="12" cy="12" r="8.5" /><path d="M12 7.5V12l3 2" /></>),
  chevron: line(<path d="m9 6 6 6-6 6" />, 16),
  down: line(<path d="m6 9 6 6 6-6" />, 14),
  check: line(<path d="m5 12.5 4.5 4.5L19 7.5" />, 16),
  grid: line(<><rect x="4" y="4" width="6.5" height="6.5" rx="1.6" /><rect x="13.5" y="4" width="6.5" height="6.5" rx="1.6" /><rect x="4" y="13.5" width="6.5" height="6.5" rx="1.6" /><rect x="13.5" y="13.5" width="6.5" height="6.5" rx="1.6" /></>, 20),
  more: line(<path d="M6 12h.01M12 12h.01M18 12h.01" />, 22),
};

// 밑줄이 선택한 탭으로 미끄러지는 탭 (전환 250ms). 밑줄 길이는 그 탭 글자 길이에 맞춘다.
export function UnderlineTabs({ value, options, onChange, label }) {
  const wrap = useRef(null);
  const [ind, setInd] = useState(null);
  useLayoutEffect(() => {
    const el = wrap.current;
    if (!el) return undefined;
    const place = () => {
      const t = el.querySelector(`[data-v="${value}"] .hb-tab-label`);
      if (!t) return;
      const a = el.getBoundingClientRect(), r = t.getBoundingClientRect();
      setInd({ left: r.left - a.left, width: r.width });
    };
    place();
    const ro = new ResizeObserver(place);
    ro.observe(el);
    return () => ro.disconnect();
  }, [value]);
  return (
    <div className="hb-tabs" role="tablist" aria-label={label} ref={wrap}>
      {options.map((o) => (
        <button key={o.value} type="button" role="tab" data-v={o.value} aria-selected={value === o.value}
          className={value === o.value ? 'on' : ''} onClick={() => onChange(o.value)}>
          <span className="hb-tab-label">{o.label}{o.badge ? <em>{o.badge}</em> : null}</span>
        </button>
      ))}
      <span className="hb-tabs-ind" aria-hidden="true" style={ind ? { width: ind.width, transform: `translateX(${ind.left}px)` } : { opacity: 0 }} />
    </div>
  );
}

// 정렬 드롭다운: 지금 정렬 이름 + ⌄ 만 보이고, 누르면 오른쪽 정렬 오버레이 메뉴
export function SortMenu({ value, options, onChange }) {
  const [open, setOpen] = useState(false);
  const box = useRef(null);
  useEffect(() => {
    if (!open) return undefined;
    const onDown = (e) => { if (box.current && !box.current.contains(e.target)) setOpen(false); };
    const onKey = (e) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('pointerdown', onDown);
    window.addEventListener('keydown', onKey);
    return () => { document.removeEventListener('pointerdown', onDown); window.removeEventListener('keydown', onKey); };
  }, [open]);
  const current = options.find(([v]) => v === value) || options[0];
  return (
    <div className={`hb-sort${open ? ' open' : ''}`} ref={box}>
      <button type="button" className="hb-sort-btn" aria-haspopup="listbox" aria-expanded={open} onClick={() => setOpen((o) => !o)}>
        {current[1]}{IC.down}
      </button>
      {open && (
        <ul className="hb-sort-menu" role="listbox" aria-label="정렬">
          {options.map(([v, text]) => (
            <li key={v}>
              <button type="button" role="option" aria-selected={v === value} className={v === value ? 'on' : ''}
                onClick={() => { setOpen(false); if (v !== value) onChange(v); }}>
                <span>{text}</span>{v === value && IC.check}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

// 모집 필터 토글 (체크 표시가 있는 글자 버튼)
export function FilterToggle({ on, label, onToggle }) {
  return (
    <button type="button" className={`hb-toggle${on ? ' on' : ''}`} role="switch" aria-checked={on} onClick={onToggle}>
      <span className="hb-check" aria-hidden="true">{on && IC.check}</span>{label}
    </button>
  );
}
