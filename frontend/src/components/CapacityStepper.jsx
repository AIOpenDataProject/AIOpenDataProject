// 모집 정원 스테퍼: 숫자를 누르면 키보드로 직접 명수를 입력할 수 있다.
import { useEffect, useState } from 'react';

export default function CapacityStepper({ value, min = 2, max = 30, step = 1, onChange, onWarn }) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(String(value));

  useEffect(() => {
    if (!editing) setDraft(String(value));
  }, [value, editing]);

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

  const bump = (delta) => {
    const next = value + delta;
    if (next < min) return onWarn?.(`최소 ${min}명부터 설정할 수 있어요.`);
    if (next > max) return onWarn?.(`최대 ${max}명까지 설정할 수 있어요.`);
    return onChange(next);
  };

  return (
    <div className="gm-stepper">
      <button type="button" className="btn-ghost" aria-label="인원 줄이기" onClick={() => bump(-step)}>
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
          onClick={() => {
            setDraft(String(value));
            setEditing(true);
          }}
        >
          <b>{value}명</b>
        </button>
      )}
      <button type="button" className="btn-ghost" aria-label="인원 늘리기" onClick={() => bump(step)}>
        +
      </button>
    </div>
  );
}
