import SportIcon from './SportIcon.jsx';

// 지도 위: AI 검색 버튼, 날씨 버튼, 종목 칩
export default function MapTop({ weather, counts, total, act, onAct, onSearch, onWeather }) {
  return (
    <div className="map-top">
      <div className="map-top-row">
        <button className="search-btn" onClick={onSearch}>
          <span className="ai-badge">AI</span>
          <span className="search-hint">“오늘 저녁 자전거 타기 좋은 곳”</span>
        </button>
        <button className="weather-btn" onClick={onWeather}>
          <span className="mono">{weather?.available ? `${Math.round(weather.temp_c)}°` : '--°'}</span>
          <span className="weather-sub">{weather?.available ? `강수 ${weather.pop}%` : '날씨 없음'}</span>
        </button>
      </div>
      <div className="chips no-scrollbar">
        <button className={`chip${act === 'ALL' ? ' on' : ''}`} onClick={() => onAct('ALL')}>
          전체<span className="n">{total}</span>
        </button>
        {counts.map(([code, c]) => {
          const on = act === code;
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
