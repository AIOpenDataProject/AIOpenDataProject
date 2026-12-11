// 모집 정원 스테퍼: −/+ 를 누르면 숫자가 위아래로 밀리며 바뀌고, 최소·최대에서는 해당 버튼이 흐려져 더 움직이지 않는다.
// 숫자를 누르면 키보드로 직접 명수를 입력할 수 있다.
import { useEffect, useRef, useState } from 'react';
import './stepper.css';

export default function CapacityStepper({ value, min = 2, max = 30, step = 1, onChange, onWarn }) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(String(value));
  // 숫자 굴리기: 바뀌기 직전 값(out)과 방향(up: 늘어남)
  const [roll, setRoll] = useState(null);
  const last = useRef(value);

  useEffect(() => {
    if (!editing) setDraft(String(value));
  }, [value, editing]);

  useEffect(() => {
    if (value === last.current) return undefined;
    setRoll({ out: last.current, up: value > last.current, n: Date.now() });
    last.current = value;
    const t = setTimeout(() => setRoll(null), 280);
    return () => clearTimeout(t);
  }, [value]);

  const commit = () => {
    setEditing(false);
    const parsed = parseInt(draft, 10);
    if (!Number.isFinite(parsed)) {
      setDraft(String(value));
      return;
    }
    if (parsed < min) {
      onWarn?.(`최소 ${min}명부터 설정할 수 있어요.`);
      onChange(min);
      return;
    }
    if (parsed > max) {
      onWarn?.(`최대 ${max}명까지 설정할 수 있어요.`);
      onChange(max);
      return;
    }
    onChange(parsed);
  };

  // 한 칸(step)씩, 끝에서는 최소·최대에 맞춰 멈춘다
  const bump = (delta) => {
    const next = Math.min(max, Math.max(min, value + delta));
    if (next !== value) onChange(next);
  };
  const atMin = value <= min, atMax = value >= max;

  return (
    <div className="gm-stepper">
      <button type="button" className="btn-ghost st-btn" aria-label="인원 줄이기" disabled={atMin}
        title={atMin ? `최소 ${min}명이에요` : undefined} onClick={() => bump(-step)}>
        −
      </button>
      {editing ? (
        <input
          type="number"
          inputMode="numeric"
          className="cl-stepper-input"
          min={min}
          max={max}
          value={draft}
          autoFocus
          aria-label="모집 정원 직접 입력"
          onChange={(e) => setDraft(e.target.value)}
          onBlur={commit}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              commit();
            } else if (e.key === 'Escape') {
              setEditing(false);
              setDraft(String(value));
            }
          }}
        />
      ) : (
        <button
          type="button"
          className="cl-stepper-val"
          title="눌러서 직접 입력"
          aria-live="polite"
          onClick={() => {
            setDraft(String(value));
            setEditing(true);
          }}
        >
          <span className="st-roll">
            {roll && <b key={`o${roll.n}`} className={`st-num ${roll.up ? 'out-up' : 'out-down'}`} aria-hidden="true">{roll.out}명</b>}
            <b key={`i${roll ? roll.n : 0}`} className={`st-num${roll ? (roll.up ? ' in-up' : ' in-down') : ''}`}>{value}명</b>
          </span>
        </button>
      )}
      <button type="button" className="btn-ghost st-btn" aria-label="인원 늘리기" disabled={atMax}
        title={atMax ? `최대 ${max}명이에요` : undefined} onClick={() => bump(step)}>
        +
      </button>
    </div>
  );
}
