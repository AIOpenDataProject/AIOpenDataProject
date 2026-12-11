import SportIcon from './SportIcon.jsx';
import { actHas } from '../lib/logic.js';

// 지도 위: AI 검색 버튼, 날씨 버튼, 종목 칩
// onSaved 가 있으면 맨 앞에 '저장' 칩. 저장이 눌려 있으면 전체·종목 칩은 눌리지 않은 상태로 보인다.
export default function MapTop({ weather, counts, total, act, onAct, onSearch, onWeather, savedOn = false, savedCount = 0, onSaved }) {
  return (
    <div className="map-top">
      <div className="map-top-row">
        <button className="search-btn" onClick={onSearch}>
          <svg width="17" height="17" fill="none" stroke="#007a75" strokeWidth="2.1" viewBox="0 0 24 24" aria-hidden="true" style={{ flex: 'none' }}><circle cx="11" cy="11" r="7" /><path d="m20 20-4-4" strokeLinecap="round" /></svg>
          <span className="search-hint">“오늘 저녁 자전거 타기 좋은 곳”</span>
        </button>
      </div>
      <div className="chips no-scrollbar">
        {onSaved && (
          <button className={`chip${savedOn ? ' on' : ''}`} aria-pressed={savedOn} onClick={onSaved}>
            저장<span className="n">{savedCount}</span>
          </button>
        )}
        <button className={`chip${!savedOn && act === 'ALL' ? ' on' : ''}`} onClick={() => onAct('ALL')}>
          전체<span className="n">{total}</span>
        </button>
        {counts.map(([code, c]) => {
          const on = !savedOn && actHas(act, code);
          return (
            <button key={code} className={`chip${on ? ' on' : ''}`} onClick={() => onAct(code)}>
              <SportIcon code={code} size={16} color={on ? '#fff' : undefined} />
              {c.name}<span className="n">{c.n}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
