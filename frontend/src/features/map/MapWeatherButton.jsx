import { AIR_CLASS, airOk } from '../../lib/logic.js';

export default function MapWeatherButton({
  weather, baseLabel, onClick,
}) {
  const available = weather?.available
    && Number.isFinite(weather.temp_c);

  const value = available
    ? `${Math.round(weather.temp_c)}°`
    : weather ? '--°' : '…';

  const air = weather?.air;
  const airLabel = airOk(air) ? (air.grade >= 4 ? '매우나쁨' : `미세 ${air.label}`) : null;

  return (
    <button
      type="button"
      className="fab map-weather-fab"
      aria-label={`${baseLabel} 기준 ${value}${airOk(air) ? `, 미세먼지 ${air.label}` : ''}, 날씨 상세 보기`}
      title={`${baseLabel} 기준 날씨 상세 보기`}
      onClick={onClick}
    >
      <strong className="mono">{value}</strong>
      {airLabel ? <small className={`air-text ${AIR_CLASS[air.grade]}`}>{airLabel}</small> : <small>날씨</small>}
    </button>
  );
}