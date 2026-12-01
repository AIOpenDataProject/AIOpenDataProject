// 브라우저 기본 <select> 대신 쓰는 앱 모양 선택 버튼.
// 누르면 휴대폰은 아래에서 올라오는 목록, PC(900px 이상)는 버튼 바로 아래 작은 목록이 열린다.
// 항목은 설정 화면처럼 한 줄씩, 고른 줄은 오른쪽 동그라미가 채워진다. 고르면 바로 닫힌다.
// 사용: <PickerSelect label="지역" value={v} options={[['', '전북 전체'], ['전주시', '전주시']]} onChange={setV} />
import { useEffect, useId, useState } from 'react';
import './PickerSelect.css';

export default function PickerSelect({ label, value, options, onChange, className = '' }) {
  const [open, setOpen] = useState(false);
  const id = useId();
  const current = options.find(([v]) => v === value) || options[0];
  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => { if (e.key === 'Escape') setOpen(false); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);
  const pick = (v) => { setOpen(false); if (v !== value) onChange(v); };
  return (
    // 창(Modal) 안에서 Esc 를 누르면 이 목록만 닫고 창은 그대로 둔다
    <div className={`ps${open ? ' open' : ''} ${className}`} onKeyDown={(e) => { if (open && e.key === 'Escape') { e.stopPropagation(); setOpen(false); } }}>
      <button type="button" className={`ps-btn${value ? ' on' : ''}`} aria-haspopup="listbox" aria-expanded={open} aria-controls={id} aria-label={`${label}: ${current[1]}`} onClick={() => setOpen((o) => !o)}>
        <span>{current[1]}</span>
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6" /></svg>
      </button>
      {open && <>
        <div className="ps-scrim" onClick={() => setOpen(false)} />
        <div className="ps-panel" id={id} role="listbox" aria-label={label}>
          <div className="ps-head"><i aria-hidden="true" /><strong>{label}</strong></div>
          <div className="ps-list no-scrollbar">
            {options.map(([v, text]) => (
              <button key={v || 'all'} type="button" role="option" aria-selected={v === value} className="ps-item" onClick={() => pick(v)}>
                <span>{text}</span><span className={`ps-radio${v === value ? ' on' : ''}`} aria-hidden="true" />
              </button>
            ))}
          </div>
        </div>
      </>}
    </div>
  );
}
