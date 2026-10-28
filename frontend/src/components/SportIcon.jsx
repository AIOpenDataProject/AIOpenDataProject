import { sportInfo } from '../lib/sports.js';

// 종목 아이콘 (채워진 모양). color 를 주지 않으면 종목 색
export default function SportIcon({ code, size = 16, color }) {
  const info = sportInfo(code);
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} fill={color || info.color} aria-hidden="true" style={{ flex: 'none' }}>
      <path d={info.path} />
    </svg>
  );
}
