// 설정의 '기본 위치'. 서버 저장 API가 아직 없어서 사용자별로 이 브라우저의 localStorage 에 둔다.
// (기준 위치 base 는 탭마다 sessionStorage 에 따로 있고, 기본 위치는 새 탭·다음 접속 때 base 의 처음 값이 된다)
import { DOCHEONG, MUNIS } from '../../lib/logic.js';

const KEY = 'playlist.home.';

// 저장 모양: { kind: 'gps' } 또는 { kind: 'fixed', id, lat, lng, label }
export function readHome(viewer) {
  if (!viewer) return null;
  try {
    const v = JSON.parse(localStorage.getItem(KEY + viewer));
    if (v?.kind === 'gps') return v;
    if (v?.kind === 'fixed' && Number.isFinite(v.lat) && Number.isFinite(v.lng) && v.label) return v;
  } catch { /* 저장소를 못 쓰거나 값이 깨진 경우 */ }
  return null;
}

export function writeHome(viewer, home) {
  if (!viewer) return;
  try { localStorage.setItem(KEY + viewer, JSON.stringify(home)); } catch { /* 이번 접속 동안만 유지 */ }
}

export const homeLabel = (home) => (!home ? '정하지 않음' : home.kind === 'gps' ? '현재 위치 (접속할 때마다 확인)' : home.label);

// 시·군 중심: 추천 목록에 이미 있는 시설 좌표의 평균. 시설이 없는 시·군은 빼고, 시설 수가 많은 순.
export function muniCenters(items) {
  const sum = new Map();
  for (const it of items) {
    if (!MUNIS.includes(it.municipality) || !Number.isFinite(it.lat) || !Number.isFinite(it.lng)) continue;
    const s = sum.get(it.municipality) || { lat: 0, lng: 0, n: 0, places: new Set() };
    if (s.places.has(it.place_id)) continue; // 같은 장소의 종목 여러 줄은 한 번만
    s.places.add(it.place_id);
    s.lat += it.lat; s.lng += it.lng; s.n += 1;
    sum.set(it.municipality, s);
  }
  return MUNIS.filter((m) => sum.has(m)).map((m) => {
    const s = sum.get(m);
    return { kind: 'fixed', id: `muni:${m}`, lat: +(s.lat / s.n).toFixed(6), lng: +(s.lng / s.n).toFixed(6), label: `${m} 중심`, count: s.n };
  });
}

export const DOCHEONG_HOME = { kind: 'fixed', id: 'docheong', ...DOCHEONG };

// 기본 이동수단 (WALK | BIKE | CAR). 사용자별로 이 브라우저에 저장
const MODE_KEY = 'playlist.mode.';
export function readMode(viewer) {
  try { const v = localStorage.getItem(MODE_KEY + viewer); return ['WALK', 'BIKE', 'CAR'].includes(v) ? v : null; } catch { return null; }
}
export function writeMode(viewer, mode) {
  try { localStorage.setItem(MODE_KEY + viewer, mode); } catch { /* 이번 접속 동안만 유지 */ }
}

// 설정 초기화: 이 브라우저에 둔 설정(기본 위치·이동수단, 둘러보기면 관심 종목)만 지운다. 저장한 장소는 그대로.
export function clearPrefs(viewer, guest) {
  try {
    localStorage.removeItem(KEY + viewer);
    localStorage.removeItem(MODE_KEY + viewer);
    if (guest) localStorage.removeItem(LIKES_KEY);
  } catch { /* 저장소를 못 쓰는 경우 */ }
}

// 둘러보기(로그인 없음)의 관심 운동 종목. 서버에 저장할 수 없어 이 브라우저에만 둔다.
const LIKES_KEY = 'playlist.guest.likes';
export function readGuestLikes() {
  try { const v = JSON.parse(localStorage.getItem(LIKES_KEY)); return Array.isArray(v) ? v : []; } catch { return []; }
}
export function writeGuestLikes(likes) {
  try { localStorage.setItem(LIKES_KEY, JSON.stringify(likes)); } catch { /* 이번 접속 동안만 유지 */ }
}
