import { AIR_CLASS, airDetail, airOk, airText, SLOTS, slotTime } from '../lib/logic.js';
import Modal from './Modal.jsx';

export default function WeatherModal({ out, onClose, weather, slot, baseLabel, onSlot }) {
  const any = Object.values(weather).find((w) => w?.available);
  const air = weather.now?.air;
  return (
    <Modal title="날씨 · 대기질" out={out} onClose={onClose}>
      <div className={`air-card ${airOk(air) ? AIR_CLASS[air.grade] : 'none'}`}>
        <span><b>지금 대기질</b><span className="air-badge">{airOk(air) ? air.label : '정보 없음'}</span></span>
        <em>
          {airOk(air)
            ? `${airText(air)} · ${airDetail(air)} · ${air.scope === 'PROVINCE' ? '전북 평균' : `${air.municipality} 측정소 평균`} · ${air.data_time?.slice(11) || ''} 측정`
            : `에어코리아 측정값을 받지 못했어요 (${air?.reason || '불러오는 중'})`}
        </em>
      </div>
      {SLOTS.map((s) => {
        const w = weather[s.id];
        const detail = w?.available
          ? `${slotTime(s.id)} · ${w.sky || '-'} · 강수 ${w.pop}% · 풍속 ${w.wind_ms}m/s · 습도 ${w.humidity}%`
          : `${slotTime(s.id)} · 예보 없음 (${w?.reason || '불러오는 중'})`;
        return (
          <button key={s.id} className={`wx-card${slot === s.id ? ' on' : ''}`} onClick={() => onSlot(s.id)}>
            <span><b>{s.label}</b><span className="wx-temp">{w?.available ? `${w.temp_c}°` : '--°'}</span></span>
            <em>{detail}</em>
          </button>
        );
      })}
      <div className="note" style={{ margin: '6px 0 24px' }}>
        {baseLabel} 기준 · 기상청 단기예보{any ? ` · 격자(${any.nx}, ${any.ny}) · ${any.issued_at.slice(11, 13)}시 발표` : ''}. 시간대를 고르면 추천 점수를 다시 계산합니다. 대기질은 실시간 측정값이라 지금부터 3시간 안 시간대에만 점수에 반영합니다.
      </div>
    </Modal>
  );
}
