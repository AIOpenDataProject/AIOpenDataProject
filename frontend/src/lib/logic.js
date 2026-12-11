// 화면에 필요한 계산(시간대, 필터, 문구 만들기). React와 상관없는 순수 함수만 둔다.
import { contains } from './kakao.js';
import { sportInfo } from './sports.js';

export const DOCHEONG = { lat: 35.8203, lng: 127.1088, label: '전북특별자치도청' };
export const SLOTS = [
  { id: 'now', label: '지금' },
  { id: 'eve', label: '저녁' },
  { id: 'tmr', label: '내일 오전' },
];
export const MODES = { WALK: '도보', BIKE: '자전거', CAR: '자동차' };
export const NEEDS = { parking: '주차', toilet: '화장실' };
export const PARTS = [
  ['sport', '종목 적합성'],
  ['weather', '날씨 적합성'],
  ['distance', '거리·접근성'],
  ['amenity', '편의시설'],
];
export const DIST_ALL = 30; // 거리 슬라이더 끝 = 제한 없음
export const EMPTY_FILTERS = { price: 'ALL', io: 'ALL', needs: [], maxDist: DIST_ALL, muni: null };
export const MUNIS = ['전주시', '군산시', '익산시', '정읍시', '남원시', '김제시', '완주군', '진안군', '무주군', '장수군', '임실군', '순창군', '고창군', '부안군'];
export const SUGGESTS = [
  ['근처에서 농구할 곳 찾아줘', '농구 · 현재 위치 기준'],
  ['오늘 저녁에 자전거 타기 좋은 곳', '자전거 · 저녁 시간대'],
  ['비 오는데 실내에서 운동할 수 있는 곳', '실내 · 내일 오전'],
  ['무료로 러닝할 수 있고 주차되는 곳', '러닝 · 무료 · 주차 가능'],
  ['가까운 데서 할 만한 운동 있어?', '전체 활동 · 5km 이내'],
];

export const keyOf = (item) => `${item.place_id}:${item.sport_code}`;

/* ───────── 시간대 ───────── */
const kstNow = () => new Date(Date.now() + 9 * 3600e3); // UTC 메서드로 읽으면 한국 시각
const kstDate = (addDays) => new Date(Date.now() + 9 * 3600e3 + addDays * 864e5).toISOString().slice(0, 10);

// 서버에 보낼 at 값. '지금'은 비워 두면 서버가 현재 시각을 쓴다.
export function slotAt(id) {
  if (id === 'now') return null;
  if (id === 'eve') return `${kstDate(kstNow().getUTCHours() >= 20 ? 1 : 0)}T20:00:00+09:00`;
  return `${kstDate(1)}T09:00:00+09:00`;
}
export function slotTime(id) {
  if (id === 'eve') return '20:00';
  if (id === 'tmr') return '09:00';
  return `${String(kstNow().getUTCHours()).padStart(2, '0')}:00`;
}
export const slotLabel = (id) => SLOTS.find((s) => s.id === id).label;
// 고른 시간대 기준 운영 상태 문구. 미래 시간대를 '운영 중'처럼 쓰지 않는다.
export function openLabel(status, slot) {
  const now = slot === 'now', sl = slotLabel(slot);
  if (status === 'OPEN') return now ? '지금 운영 중' : `${sl} 운영 예정`;
  if (status === 'CLOSED') return now ? '지금은 운영시간이 아니에요' : `${sl}에는 운영하지 않아요`;
  return '운영시간 확인 필요';
}

/* ───────── 필터 ───────── */
// 활동은 여러 개를 고를 수 있다. 'ALL' 또는 'RUN,BASKET'처럼 쉼표로 이은 문자열.
export const actCodes = (act) => (act && act !== 'ALL' ? act.split(',') : []);
export const actHas = (act, code) => (code === 'ALL' ? act === 'ALL' : actCodes(act).includes(code));
export function toggleAct(act, code) {
  if (code === 'ALL') return 'ALL';
  const cur = actCodes(act);
  const next = cur.includes(code) ? cur.filter((c) => c !== code) : [...cur, code];
  return next.length ? next.join(',') : 'ALL';
}

export function passes(it, { act, filters: f, bounds }) {
  if (act !== 'ALL' && !actCodes(act).includes(it.sport_code)) return false;
  if (f.price !== 'ALL' && it.fee_type !== f.price) return false;
  if (f.io === 'INDOOR' && !it.is_indoor) return false;
  if (f.io === 'OUTDOOR' && it.is_indoor) return false;
  if (f.needs.includes('parking') && !it.has_parking) return false;
  if (f.needs.includes('toilet') && !it.has_toilet) return false;
  if (f.muni && it.municipality !== f.muni) return false;
  if (f.maxDist < DIST_ALL && it.distance_km > f.maxDist) return false;
  if (bounds && !contains(bounds, it.lat, it.lng)) return false;
  return true;
}

export function filterLabels(f, mode) {
  const out = [];
  if (f.price !== 'ALL') out.push(f.price === 'FREE' ? '무료' : '유료');
  if (f.io !== 'ALL') out.push(f.io === 'INDOOR' ? '실내' : '야외');
  f.needs.forEach((n) => out.push(NEEDS[n]));
  if (f.muni) out.push(f.muni);
  if (f.maxDist < DIST_ALL) out.push(`${f.maxDist}km 이내`);
  if (mode !== 'WALK') out.push(MODES[mode]);
  return out;
}

// [[sport_code, {name, n}], ...] 많은 순
export function sportCounts(items) {
  const counts = new Map();
  for (const it of items) {
    const c = counts.get(it.sport_code) || { name: it.sport_name, n: 0 };
    c.n += 1;
    counts.set(it.sport_code, c);
  }
  return [...counts.entries()].sort((a, b) => b[1].n - a[1].n);
}

// 같은 종목 안에서 몇 위인지 (서버가 점수 높은 순으로 줌)
export function rank(items, it) {
  const same = items.filter((x) => x.sport_code === it.sport_code);
  return same.findIndex((x) => keyOf(x) === keyOf(it)) + 1;
}

/* ───────── 문구 ───────── */
export const feeLabel = (it) => (it.fee_type === 'FREE' ? '무료' : it.fee_type === 'PAID' ? '유료' : '이용료 확인 필요');

export function summary(it) {
  if (it.kind === 'ROUTE') return `${it.course_km}km 코스 · ${it.start_name} 출발`;
  return `${it.is_indoor ? '실내' : '야외'} · ${it.municipality} · ${it.address || '주소 정보 없음'}`;
}

/* ───────── 대기질 (에어코리아) ───────── */
// grade 1 좋음 2 보통 3 나쁨 4 매우나쁨. 미세먼지·초미세먼지 중 나쁜 쪽 등급
export const AIR_CLASS = { 1: 'good', 2: 'normal', 3: 'bad', 4: 'worst' };
export const airOk = (air) => Boolean(air?.available ?? air?.label);
export const airBad = (air) => airOk(air) && air.grade >= 3;
export function airText(air) {
  if (!airOk(air)) return null;
  return `미세먼지 ${air.pm10_label || '-'} · 초미세먼지 ${air.pm25_label || '-'}`;
}
export function airDetail(air) {
  if (!airOk(air)) return null;
  const v = (x) => (x === null || x === undefined ? '-' : x);
  return `PM10 ${v(air.pm10)}㎍/㎥ · PM2.5 ${v(air.pm25)}㎍/㎥`;
}

// 점수에 쓴 그 장소 시·군 예보. 없으면 기준 위치 예보
export const placeWeather = (it, weather) => (it?.region_weather?.available ? it.region_weather : weather);

export function tagsFor(it, baseWeather) {
  const weather = placeWeather(it, baseWeather);
  const out = [];
  out.push(['', it.kind === 'ROUTE' ? `${it.course_km}km 코스` : it.is_indoor ? '실내' : '야외']);
  out.push([it.fee_type === 'UNKNOWN' ? 'soft' : '', feeLabel(it)]);
  if (it.is_indoor && weather?.available && weather.pop >= 40) out.push(['good', '악천후 대안']);
  else if (it.is_indoor && airBad(it.air)) out.push(['good', '미세먼지 대안']);
  else if (!it.is_indoor && airBad(it.air)) out.push(['warn', `미세먼지 ${it.air.label}`]);
  if (it.open_status === 'CLOSED') out.push(['warn', '운영시간 아님']);
  if (it.has_parking) out.push(['', '주차']);
  if (!it.has_toilet) out.push(['soft', '화장실 미확인']);
  return out.slice(0, 4);
}

// 추천 이유 (서버 점수 + 예보로 만든 규칙 문장)
// 상세 화면용: 추천 이유를 항목별로 짧게 나눈다. 점수 규칙(scoring)과 같은 값만 쓰고 새로 지어내지 않는다.
// tone: good(점수에 유리) · warn(불리하거나 확인 필요) · info(참고)
export function whyReasons(it, { weather: baseW, slot, mode }) {
  const w = placeWeather(it, baseW);
  const sl = slotLabel(slot), r = [];
  r.push({ k: '거리', tone: 'info', v: `약 ${it.distance_km}km · ${MODES[mode]} ${it.travel_min_est}분` });
  if (!w?.available) r.push({ k: '날씨', tone: 'warn', v: '예보를 받지 못해 날씨 점수는 빼고 계산했어요' });
  else if (it.is_indoor) r.push({ k: '날씨', tone: 'good', v: `실내라 비 영향이 적어요 (${sl} 강수확률 ${w.pop}%)` });
  else if (w.pop <= 20) r.push({ k: '날씨', tone: 'good', v: `${sl} 강수확률 ${w.pop}% · 기온 ${w.temp_c}°C` });
  else r.push({ k: '날씨', tone: 'warn', v: `${sl} 강수확률 ${w.pop}%로 높아 야외 활동엔 불리해요` });
  if (airOk(it.air)) {
    const where = it.air.scope === 'PROVINCE' ? '전북 평균' : it.air.municipality;
    if (it.is_indoor && airBad(it.air)) r.push({ k: '대기질', tone: 'good', v: `${where} 미세먼지 '${it.air.label}' · 실내라 감점 없음` });
    else if (airBad(it.air)) r.push({ k: '대기질', tone: 'warn', v: `${where} 미세먼지 '${it.air.label}' · 날씨 점수 감점` });
    else r.push({ k: '대기질', tone: 'good', v: `${where} '${it.air.label}'` });
  }
  if (it.kind === 'ROUTE' && w?.available) r.push({ k: '코스', tone: 'info', v: `코스 ${it.course_km}km · ${sl} 풍속 ${w.wind_ms}m/s` });
  if (it.open_status === 'CLOSED') r.push({ k: '운영', tone: 'warn', v: '고른 시간대에는 운영시간이 아니에요' });
  else if (it.open_status === 'UNKNOWN' && it.kind !== 'ROUTE') r.push({ k: '운영', tone: 'warn', v: '운영시간 정보가 없어 방문 전 확인이 필요해요' });
  else if (it.open_status === 'OPEN') r.push({ k: '운영', tone: 'good', v: slot === 'now' ? '지금 운영 중이에요' : `${sl}에 운영 예정이에요` });
  const missing = [!it.has_parking && '주차장', !it.has_toilet && '화장실'].filter(Boolean);
  if (missing.length) r.push({ k: '편의시설', tone: 'warn', v: `반경 500m 안에 ${missing.join('·')} 확인 안 됨` });
  else r.push({ k: '편의시설', tone: 'good', v: '반경 500m 안에 주차장·화장실 있음' });
  return r;
}

// 추천 카드용 한두 문장 요약. whyReasons 와 같은 규칙·값만 쓰고, 주의 사항(비·미세먼지·운영 등)은 빼지 않는다.
// [이어 쓰는 꼴, 끝맺는 꼴]
function goodClause(r, it, slot) {
  if (r.k === '날씨') return it.is_indoor ? ['실내라 날씨 영향이 적고', '실내라 날씨 영향이 적어요'] : ['비 올 확률이 낮고', '비 올 확률이 낮아요'];
  if (r.k === '대기질') {
    if (airBad(it.air)) return ['미세먼지가 나빠도 실내라 괜찮고', '미세먼지가 나빠도 실내라 괜찮아요'];
    return it.air.grade <= 1 ? ['대기질이 좋고', '대기질이 좋아요'] : [`대기질이 ${it.air.label}이고`, `대기질이 ${it.air.label}이에요`];
  }
  if (r.k === '운영') return slot === 'now' ? ['지금 운영 중이고', '지금 운영 중이에요'] : [`${slotLabel(slot)}에 운영하고`, `${slotLabel(slot)}에 운영해요`];
  if (r.k === '편의시설') return ['가까이에 주차장·화장실이 있고', '가까이에 주차장·화장실이 있어요'];
  return null;
}
function warnClause(r, it, w) {
  if (r.k === '날씨') return w?.available ? '비가 올 가능성이 있어요' : '날씨 예보를 받지 못해 날씨는 빼고 계산했어요';
  if (r.k === '대기질') return `미세먼지가 '${it.air.label}'이에요`;
  if (r.k === '운영') return it.open_status === 'CLOSED' ? '이 시간대에는 운영시간이 아니에요' : '운영시간은 방문 전에 확인해 주세요';
  if (r.k === '편의시설') return `주변에 ${[!it.has_parking && '주차장', !it.has_toilet && '화장실'].filter(Boolean).join('·')} 확인이 안 돼요`;
  return null;
}
const WARN_ORDER = ['날씨', '대기질', '운영', '편의시설'];
export function shortWhy(it, ctx) {
  const reasons = whyReasons(it, ctx);
  const goods = reasons.filter((r) => r.tone === 'good').map((r) => goodClause(r, it, ctx.slot)).filter(Boolean).slice(0, 2);
  const warns = reasons.filter((r) => r.tone === 'warn').sort((a, b) => WARN_ORDER.indexOf(a.k) - WARN_ORDER.indexOf(b.k));
  const out = [];
  if (goods.length === 2) out.push(`${goods[0][0]} ${goods[1][1]}.`);
  else if (goods.length === 1) out.push(`${goods[0][1]}.`);
  if (warns.length) {
    const c = warnClause(warns[0], it, placeWeather(it, ctx.weather));
    if (c) out.push(`${out.length ? '다만 ' : ''}${c}.`);
  }
  return out.join(' ');
}

// 목록용 짧은 주소: 앞의 '전북특별자치도'·'전라북도'만 뺀다 (전체 주소는 상세 화면에 그대로)
export const shortAddr = (addr) => (addr ? addr.replace(/^(전북특별자치도|전라북도)\s*/, '') : '');

export function whyText(it, { items, weather: baseW, slot, mode }) {
  const w = placeWeather(it, baseW);
  const sl = slotLabel(slot), s = [];
  s.push(`기준 위치에서 약 ${it.distance_km}km, ${MODES[mode]}로 ${it.travel_min_est}분 정도입니다.`);
  if (!w?.available) s.push('기상청 예보를 받지 못해 날씨 점수 없이 계산했습니다.');
  else if (it.is_indoor) s.push(`실내 시설이라 ${sl} 강수확률 ${w.pop}%의 영향을 거의 받지 않습니다.`);
  else if (w.pop <= 20) s.push(`${sl} 강수확률이 ${w.pop}%로 낮고 기온은 ${w.temp_c}°C입니다.`);
  else s.push(`다만 ${sl} 강수확률이 ${w.pop}%로 높아 야외 활동에는 불리할 수 있습니다.`);
  if (airOk(it.air)) {
    const where = it.air.scope === 'PROVINCE' ? '전북 평균' : `${it.air.municipality} 측정소 평균`;
    if (it.is_indoor && airBad(it.air)) s.push(`지금 ${where} 미세먼지가 '${it.air.label}'이라 실내 시설이 유리합니다.`);
    else if (airBad(it.air)) s.push(`지금 ${where} 미세먼지가 '${it.air.label}'이라 날씨 점수를 깎았습니다.`);
    else s.push(`지금 ${where} 대기질은 '${it.air.label}'입니다.`);
  }
  if (it.kind === 'ROUTE' && w?.available) s.push(`코스 거리는 ${it.course_km}km이고 ${sl} 풍속은 ${w.wind_ms}m/s입니다.`);
  if (it.open_status === 'CLOSED') s.push('고른 시간대에는 운영시간이 아닙니다.');
  else if (it.open_status === 'UNKNOWN' && it.kind !== 'ROUTE') s.push('운영시간 정보가 없어 방문 전에 확인이 필요합니다.');
  const missing = [!it.has_parking && '주차장', !it.has_toilet && '화장실'].filter(Boolean);
  if (missing.length) s.push(`반경 500m 안에서 ${missing.join('·')}을 확인하지 못해 편의시설 점수를 낮게 줬습니다.`);
  s.push(`${it.sport_name} 후보 중 ${rank(items, it)}순위입니다.`);
  return s.join(' ');
}

/* ───────── 카카오맵 길찾기 ───────── */
// 카카오맵 링크(https://apis.map.kakao.com/web/guide/#routeurl). 휴대폰에서는 카카오맵 앱이 있으면 앱으로 열린다.
// 기준 위치가 실제 내 위치일 때만 출발지를 넣고, 아니면 카카오맵이 출발지를 묻게 둔다.
const linkName = (s) => encodeURIComponent(String(s).replace(/,/g, ' '));
export function directionsUrl(it, base) {
  const name = it.kind === 'ROUTE' ? `${it.start_name}(${it.name} 출발지)` : it.name;
  const to = `${linkName(name)},${it.lat},${it.lng}`;
  if (base?.label === '현재 위치') return `https://map.kakao.com/link/from/${linkName('내 위치')},${base.lat},${base.lng}/to/${to}`;
  return `https://map.kakao.com/link/to/${to}`;
}

/* ───────── 검색어 → 조건 (정해진 낱말로 읽음) ───────── */
export function parseQuery(q, items, baseLabel) {
  const chips = [], f = { ...EMPTY_FILTERS, needs: [] };
  // 종목: 긴 낱말부터 맞춰 봄 ('파크골프'가 '골프'보다 먼저)
  const words = [];
  for (const [code, c] of sportCounts(items)) {
    [c.name, ...sportInfo(code).words].forEach((wd) => wd && words.push([wd, code, c.name]));
  }
  words.sort((a, b) => b[0].length - a[0].length);
  const hit = words.find(([wd]) => q.includes(wd));
  chips.push(['활동', hit ? hit[2] : '전체']);
  let slot = 'now';
  if (/저녁|야간|밤|퇴근/.test(q)) slot = 'eve';
  else if (/내일|아침|오전/.test(q)) slot = 'tmr';
  chips.push(['시간대', slotLabel(slot)]);
  if (/실내|비 ?오|우천|장마/.test(q)) { f.io = 'INDOOR'; chips.push(['장소', '실내']); }
  if (/야외|바깥/.test(q)) { f.io = 'OUTDOOR'; chips.push(['장소', '야외']); }
  if (/무료|공짜/.test(q)) { f.price = 'FREE'; chips.push(['이용료', '무료']); }
  if (/주차/.test(q)) { f.needs.push('parking'); chips.push(['편의시설', '주차']); }
  if (/화장실/.test(q)) { f.needs.push('toilet'); chips.push(['편의시설', '화장실']); }
  const muni = MUNIS.find((m) => q.includes(m) || q.includes(m.slice(0, 2)));
  if (muni) { f.muni = muni; chips.push(['지역', muni]); }
  if (/가까|근처|주변/.test(q)) { f.maxDist = 5; chips.push(['반경', '5km 이내']); }
  chips.push(['기준 위치', baseLabel]);
  return { act: hit ? hit[1] : 'ALL', slot, filters: f, chips };
}
