// 운동 종목 그룹핑(인기 종목 + 기타 묶음) 및 전북 지역·거리 계산 유틸리티.
// DB(N_SPORT) 원본 종목 코드는 그대로 유지하고, 화면 탐색·필터에서만 희소 종목을 '기타'로 묶는다.

export const PRIMARY_SPORTS = [
  'WALKING',
  'RUNNING',
  'BADMINTON',
  'FUTSAL',
  'SOCCER',
  'TENNIS',
  'BASKETBALL',
  'FITNESS',
  'CYCLING',
  'SWIMMING',
  'BASEBALL',
  'VOLLEYBALL',
  'GOLF',
  'CLIMBING',
];

export const OTHER_SPORT_CODE = 'OTHER';

export const SPORT_LABELS_FALLBACK = {
  WALKING: '걷기',
  RUNNING: '러닝',
  BADMINTON: '배드민턴',
  FUTSAL: '풋살',
  SOCCER: '축구',
  TENNIS: '테니스',
  BASKETBALL: '농구',
  FITNESS: '헬스',
  CYCLING: '자전거',
  SWIMMING: '수영',
  BASEBALL: '야구',
  VOLLEYBALL: '배구',
  GOLF: '골프',
  CLIMBING: '클라이밍',
  SOFT_TENNIS: '정구',
  JOKGU: '족구',
  GATEBALL: '게이트볼',
  PARK_GOLF: '파크골프',
  GROUND_GOLF: '그라운드골프',
  ATHLETICS: '육상',
  INLINE_SKATING: '인라인',
  ICE_SPORTS: '빙상',
  TRADITIONAL_ARCHERY: '국궁',
  LAWN_BOWLS: '론볼',
  HORSE_RIDING: '승마',
  SSIREUM: '씨름',
  OTHER: '기타',
};

export function isOtherSport(code) {
  return !!code && !PRIMARY_SPORTS.includes(code) && code !== 'ALL' && code !== OTHER_SPORT_CODE;
}

export function matchesSportFilter(sportCode, filterCode) {
  if (!filterCode || filterCode === 'ALL') return true;
  if (filterCode === OTHER_SPORT_CODE) return sportCode === OTHER_SPORT_CODE || isOtherSport(sportCode);
  return sportCode === filterCode;
}

export const JEONBUK_REGIONS = [
  { name: '전주시 완산구', lat: 35.8124, lng: 127.1195 },
  { name: '전주시 덕진구', lat: 35.8458, lng: 127.1296 },
  { name: '군산시', lat: 35.9676, lng: 126.7368 },
  { name: '익산시', lat: 35.9483, lng: 126.9576 },
  { name: '완주군', lat: 35.9047, lng: 127.1621 },
  { name: '정읍시', lat: 35.5699, lng: 126.8560 },
  { name: '남원시', lat: 35.4164, lng: 127.3905 },
  { name: '김제시', lat: 35.8036, lng: 126.8807 },
  { name: '고창군', lat: 35.4358, lng: 126.7021 },
  { name: '부안군', lat: 35.7316, lng: 126.7334 },
];

export const RADIUS_OPTIONS = [
  { km: 3, label: '가까운 동네 (3km)' },
  { km: 5, label: '우리 생활권 (5km)' },
  { km: 10, label: '시·군 인근 (10km)' },
  { km: 20, label: '전북 권역 (20km)' },
];

export const AGE_PRESETS = [
  { label: '누구나', min: null, max: null },
  { label: '10대', min: 14, max: 19 },
  { label: '20대', min: 20, max: 29 },
  { label: '30대', min: 30, max: 39 },
  { label: '20~30대', min: 20, max: 39 },
  { label: '40대', min: 40, max: 49 },
  { label: '50대 이상', min: 50, max: 99 },
];

export const SCHEDULE_PRESETS = [
  '매주 평일 저녁',
  '매주 주말 오전',
  '매주 수·금 저녁',
  '주 1~2회 자유',
  '격주 주말',
];

export function haversineKm(lat1, lng1, lat2, lng2) {
  if (![lat1, lng1, lat2, lng2].every(Number.isFinite)) return null;
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLng = ((lng2 - lng1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((lat1 * Math.PI) / 180) * Math.cos((lat2 * Math.PI) / 180) * Math.sin(dLng / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

export function formatDistanceKm(km) {
  if (!Number.isFinite(km)) return '';
  if (km < 1) return `${Math.round(km * 1000)}m`;
  return `${km.toFixed(1)}km`;
}

export function dateBlockParts(ymdStr) {
  if (!ymdStr) return { month: '', day: '', weekday: '' };
  const [y, m, d] = ymdStr.split('-').map(Number);
  const dt = new Date(y, (m || 1) - 1, d || 1);
  const w = ['일', '월', '화', '수', '목', '금', '토'][dt.getDay()] || '';
  return { month: `${m}월`, day: String(d).padStart(2, '0'), weekday: w };
}
