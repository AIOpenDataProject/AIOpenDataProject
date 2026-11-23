export default function MapWeatherButton({
  weather, baseLabel, onClick,
}) {
  const available = weather?.available
    && Number.isFinite(weather.temp_c);

  const value = available
    ? `${Math.round(weather.temp_c)}°`
    : weather ? '--°' : '…';

  return (
    <button
      type="button"
      className="fab map-weather-fab"
      aria-label={`${baseLabel} 기준 ${value}, 날씨 상세 보기`}
      title={`${baseLabel} 기준 날씨 상세 보기`}
      onClick={onClick}
    >
      <strong className="mono">{value}</strong>
      <small>날씨</small>
    </button>
  );
}