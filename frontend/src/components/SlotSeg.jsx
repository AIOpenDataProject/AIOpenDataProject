import { SLOTS } from '../lib/logic.js';

// 지금 / 저녁 / 내일 오전
export default function SlotSeg({ slot, onChange, large }) {
  return (
    <div className={`seg${large ? ' seg-lg' : ''}`}>
      {SLOTS.map((s) => (
        <button key={s.id} className={s.id === slot ? 'on' : ''} onClick={() => onChange(s.id)}>{s.label}</button>
      ))}
    </div>
  );
}
