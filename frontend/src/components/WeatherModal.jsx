import { SLOTS, slotTime } from '../lib/logic.js';
import Modal from './Modal.jsx';

export default function WeatherModal({ out, onClose, weather, slot, baseLabel, onSlot }) {
  const any = Object.values(weather).find((w) => w?.available);
  return (
    <Modal title="기상청 단기예보" out={out} onClose={onClose}>
      {SLOTS.map((s) => {
        const w = weather[s.id];
        const detail = w?.available
          ? `${slotTime(s.id)} · ${w.sky || '-'} · 강수 ${w.pop}% · 풍속 ${w.wind_ms}m/s · 습도 ${w.humidity}%`
          : `${slotTime(s.id)} · 예보 없음 (${w?.reason || '불러오는 중'})`;
        return (
          <button key={s.id} className={`wx-card${slot === s.id ? ' on' : ''}`} onClick={() => onSlot(s.id)}>
            <span><b>{s.label}</b><span className="mono">{w?.available ? `${w.temp_c}°` : '--°'}</span></span>
            <em>{detail}</em>
          </button>
        );
      })}
      <div className="note" style={{ margin: '6px 0 24px' }}>
        {baseLabel} 기준{any ? ` · 격자(${any.nx}, ${any.ny}) · ${any.issued_at.slice(11, 13)}시 발표` : ''}. 시간대를 고르면 추천 점수를 다시 계산합니다.
      </div>
    </Modal>
  );
}
