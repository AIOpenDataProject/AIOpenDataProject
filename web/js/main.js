// 화면 동작. 데모 시안(design/prototype_v1.html)의 화면·동작을 그대로 옮기고,
// 데이터는 가짜 목록 대신 서버 API(/api/...)에서 받아온다.
// 추천 점수·추천 이유는 서버의 규칙 기반 계산 결과다 (시안의 'AI' 표기는 디자인 그대로 둠).
import { api } from './api.js';
import * as kmap from './map.js';
import { sportInfo } from './sports.js';

const DOCHEONG = { lat: 35.8203, lng: 127.1088, label: '전북특별자치도청' };
const SLOTS = [
  { id: 'now', label: '지금' },
  { id: 'eve', label: '저녁' },
  { id: 'tmr', label: '내일 오전' },
];
const MODES = { WALK: '도보', BIKE: '자전거', CAR: '자동차' };
const NEEDS = { parking: '주차', toilet: '화장실' };
const PARTS = [
  ['sport', '종목 적합성'],
  ['weather', '날씨 적합성'],
  ['distance', '거리·접근성'],
  ['amenity', '편의시설'],
];
const DIST_ALL = 30; // 거리 슬라이더 끝 = 제한 없음
const SAVE_KEY = 'playlist.saved.v3';
const ICON_SAVE = '<path d="M7 4h10a1 1 0 011 1v15l-6-4-6 4V5a1 1 0 011-1z"/>';
const ICON_BACK = '<path d="M15 5l-7 7 7 7"/>';
const SUGGESTS = [
  ['근처에서 농구할 곳 찾아줘', '농구 · 현재 위치 기준'],
  ['오늘 저녁에 자전거 타기 좋은 곳', '자전거 · 저녁 시간대'],
  ['비 오는데 실내에서 운동할 수 있는 곳', '실내 · 내일 오전'],
  ['무료로 러닝할 수 있고 주차되는 곳', '러닝 · 무료 · 주차 가능'],
  ['가까운 데서 할 만한 운동 있어?', '전체 활동 · 5km 이내'],
];

const $ = (id) => document.getElementById(id);
const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const keyOf = (item) => `${item.place_id}:${item.sport_code}`;
const icon = (path, size = 18, stroke = '#0f2a22', width = 1.7, fill = 'none') =>
  `<svg viewBox="0 0 24 24" width="${size}" height="${size}" fill="${fill}" stroke="${stroke}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round">${path}</svg>`;

const state = {
  base: { ...DOCHEONG },
  mode: 'WALK',
  slot: 'now',
  tab: 'map',
  act: 'ALL',
  filters: { price: 'ALL', io: 'ALL', needs: [], maxDist: DIST_ALL, muni: null },
  bounds: null,
  selected: null, // key
  items: [],
  byKey: new Map(),
  weights: {},
  weather: {}, // slot id -> /api/weather 결과
  saved: loadSaved(),
  sheet: 1, // SNAPS 인덱스
  sheetPx: null, // 드래그 중 높이
  detail: null, // {key, data}
  parsed: null,
  q: '',
  loading: true,
  error: null,
};

/* ───────── 시간대 ───────── */
function kstNow() {
  return new Date(Date.now() + 9 * 3600e3); // UTC 메서드로 읽으면 한국 시각
}
function kstDate(addDays) {
  return new Date(Date.now() + 9 * 3600e3 + addDays * 864e5).toISOString().slice(0, 10);
}
function slotAt(id) {
  if (id === 'now') return null;
  if (id === 'eve') return `${kstDate(kstNow().getUTCHours() >= 20 ? 1 : 0)}T20:00:00+09:00`;
  return `${kstDate(1)}T09:00:00+09:00`;
}
function slotTime(id) {
  if (id === 'eve') return '20:00';
  if (id === 'tmr') return '09:00';
  return `${String(kstNow().getUTCHours()).padStart(2, '0')}:00`;
}
const slotLabel = (id = state.slot) => SLOTS.find((s) => s.id === id).label;
const curWeather = () => state.weather[state.slot];

/* ───────── 저장 ───────── */
function loadSaved() {
  try {
    return JSON.parse(localStorage.getItem(SAVE_KEY)) || [];
  } catch (e) {
    return [];
  }
}
function toggleSave(key) {
  const i = state.saved.indexOf(key);
  if (i < 0) {
    state.saved.push(key);
    toast('저장했습니다');
  } else {
    state.saved.splice(i, 1);
    toast('저장을 해제했습니다');
  }
  try {
    localStorage.setItem(SAVE_KEY, JSON.stringify(state.saved));
  } catch (e) { /* 저장 공간을 못 쓰는 브라우저면 이번 접속 동안만 유지 */ }
  renderAll(false);
  if (state.detail) renderDetail();
}

/* ───────── 데이터 ───────── */
let loadSeq = 0; // 위치·시간대를 연달아 바꿨을 때 늦게 도착한 옛 응답은 버림
async function load() {
  const seq = ++loadSeq;
  state.loading = true;
  state.error = null;
  renderAll(false);
  const { lat, lng } = state.base;
  try {
    const [rec] = await Promise.all([
      api.recommendations({ lat, lng, at: slotAt(state.slot), mode: state.mode }),
      loadWeather(),
    ]);
    if (seq !== loadSeq) return;
    state.items = rec.items;
    state.weights = rec.score_weights;
    state.byKey = new Map(rec.items.map((it) => [keyOf(it), it]));
  } catch (e) {
    if (seq !== loadSeq) return;
    state.error = e.message;
    state.items = [];
    state.byKey = new Map();
  }
  state.loading = false;
  if (state.selected && !state.byKey.has(state.selected)) state.selected = null;
  renderAll(true);
}

async function loadWeather() {
  const { lat, lng } = state.base;
  const results = await Promise.all(
    SLOTS.map((s) => api.weather({ lat, lng, at: slotAt(s.id) }).catch((e) => ({ available: false, reason: e.message }))),
  );
  SLOTS.forEach((s, i) => (state.weather[s.id] = results[i]));
}

/* ───────── 필터 ───────── */
function pass(it) {
  const f = state.filters;
  if (state.act !== 'ALL' && it.sport_code !== state.act) return false;
  if (f.price !== 'ALL' && it.fee_type !== f.price) return false;
  if (f.io === 'INDOOR' && !it.is_indoor) return false;
  if (f.io === 'OUTDOOR' && it.is_indoor) return false;
  if (f.needs.includes('parking') && !it.has_parking) return false;
  if (f.needs.includes('toilet') && !it.has_toilet) return false;
  if (f.muni && it.municipality !== f.muni) return false;
  if (f.maxDist < DIST_ALL && it.distance_km > f.maxDist) return false;
  if (state.bounds && !kmap.contains(state.bounds, it.lat, it.lng)) return false;
  return true;
}
const results = () => state.items.filter(pass); // 서버가 이미 점수 높은 순으로 줌

function filterLabels() {
  const f = state.filters, out = [];
  if (f.price !== 'ALL') out.push(f.price === 'FREE' ? '무료' : '유료');
  if (f.io !== 'ALL') out.push(f.io === 'INDOOR' ? '실내' : '야외');
  f.needs.forEach((n) => out.push(NEEDS[n]));
  if (f.muni) out.push(f.muni);
  if (f.maxDist < DIST_ALL) out.push(`${f.maxDist}km 이내`);
  if (state.mode !== 'WALK') out.push(MODES[state.mode]);
  return out;
}
const filterCount = () => {
  const f = state.filters;
  return (f.price !== 'ALL') + (f.io !== 'ALL') + f.needs.length + !!f.muni + (f.maxDist < DIST_ALL) + (state.mode !== 'WALK');
};

function sportCounts() {
  const counts = new Map();
  for (const it of state.items) {
    const c = counts.get(it.sport_code) || { name: it.sport_name, n: 0 };
    c.n += 1;
    counts.set(it.sport_code, c);
  }
  return [...counts.entries()].sort((a, b) => b[1].n - a[1].n);
}

function rank(it) {
  const same = state.items.filter((x) => x.sport_code === it.sport_code);
  return same.findIndex((x) => keyOf(x) === keyOf(it)) + 1;
}

/* ───────── 한 줄 표시 ───────── */
function feeLabel(it) {
  return it.fee_type === 'FREE' ? '무료' : it.fee_type === 'PAID' ? '유료' : '이용료 확인 필요';
}
function summary(it) {
  if (it.kind === 'ROUTE') return `${it.course_km}km 코스 · ${it.start_name} 출발`;
  return `${it.is_indoor ? '실내' : '야외'} · ${it.municipality} · ${it.address || '주소 정보 없음'}`;
}
function tagsFor(it) {
  const out = [];
  out.push(['', it.kind === 'ROUTE' ? `${it.course_km}km 코스` : it.is_indoor ? '실내' : '야외']);
  out.push([it.fee_type === 'UNKNOWN' ? 'soft' : '', feeLabel(it)]);
  const w = curWeather();
  if (it.is_indoor && w?.available && w.pop >= 40) out.push(['good', '악천후 대안']);
  if (it.open_status === 'CLOSED') out.push(['warn', '운영시간 아님']);
  if (it.has_parking) out.push(['', '주차']);
  if (!it.has_toilet) out.push(['soft', '화장실 미확인']);
  return out.slice(0, 4);
}
function rowHtml(it, i, opts = {}) {
  const info = sportInfo(it.sport_code), key = keyOf(it);
  const rankCell = i === undefined ? '' : `<div class="rank">${String(i + 1).padStart(2, '0')}</div>`;
  const right = opts.unsave
    ? `<button class="unsave" data-action="save" data-key="${esc(key)}" aria-label="저장 해제">${icon(ICON_SAVE, 17, '#0f2a22', 1.7, '#0f2a22')}</button>`
    : `<div class="score"><b>${it.score.total}</b><span>적합도</span></div>`;
  return `<div class="row" data-action="detail" data-key="${esc(key)}">
    ${rankCell}
    <div class="row-main">
      <div class="row-meta"><i style="background:${info.color}"></i><span class="act" style="color:${info.color}">${esc(it.sport_name)}</span><span class="sep">·</span><span>${it.distance_km}km</span><span class="sep">·</span><span>${MODES[state.mode]} ${it.travel_min_est}분</span></div>
      <div class="row-name">${esc(it.name)}</div>
      <div class="row-summary">${esc(summary(it))}</div>
      <div class="tags">${tagsFor(it).map(([k, t]) => `<span class="tag ${k}">${esc(t)}</span>`).join('')}</div>
    </div>
    ${right}
  </div>`;
}

// 추천 이유 (서버 점수 + 예보로 만든 규칙 문장)
function whyText(it, detail) {
  const w = curWeather(), sl = slotLabel(), s = [];
  s.push(`기준 위치에서 약 ${it.distance_km}km, ${MODES[state.mode]}로 ${it.travel_min_est}분 정도입니다.`);
  if (!w?.available) s.push('기상청 예보를 받지 못해 날씨 점수 없이 계산했습니다.');
  else if (it.is_indoor) s.push(`실내 시설이라 ${sl} 강수확률 ${w.pop}%의 영향을 거의 받지 않습니다.`);
  else if (w.pop <= 20) s.push(`${sl} 강수확률이 ${w.pop}%로 낮고 기온은 ${w.temp_c}°C입니다.`);
  else s.push(`다만 ${sl} 강수확률이 ${w.pop}%로 높아 야외 활동에는 불리할 수 있습니다.`);
  if (it.kind === 'ROUTE' && w?.available) s.push(`코스 거리는 ${it.course_km}km이고 ${sl} 풍속은 ${w.wind_ms}m/s입니다.`);
  if (it.open_status === 'CLOSED') s.push('고른 시간대에는 운영시간이 아닙니다.');
  else if (it.open_status === 'UNKNOWN' && it.kind !== 'ROUTE') s.push('운영시간 정보가 없어 방문 전에 확인이 필요합니다.');
  const missing = [!it.has_parking && '주차장', !it.has_toilet && '화장실'].filter(Boolean);
  if (missing.length) s.push(`반경 500m 안에서 ${missing.join('·')}을 확인하지 못해 편의시설 점수를 낮게 줬습니다.`);
  s.push(`${it.sport_name} 후보 중 ${rank(it)}순위입니다.`);
  return s.join(' ');
}

/* ───────── 그리기 ───────── */
function renderAll(markers) {
  renderTop();
  renderChips();
  renderSheet();
  renderPreview();
  renderRec();
  renderSaved();
  renderTabbar();
  if (markers) renderMarkers();
}

function renderTop() {
  const w = curWeather();
  $('temp-label').textContent = w?.available ? `${Math.round(w.temp_c)}°` : '--°';
  $('rain-label').textContent = w?.available ? `강수 ${w.pop}%` : '날씨 없음';
  const n = filterCount();
  $('filter-count').hidden = !n;
  $('filter-count').textContent = n;
  document.querySelectorAll('[data-slots]').forEach((el) => {
    el.innerHTML = SLOTS.map((s) => `<button class="${s.id === state.slot ? 'on' : ''}" data-action="slot" data-slot="${s.id}">${s.label}</button>`).join('');
  });
}

function renderChips() {
  const chip = (code, label, n, on) => {
    const info = code === 'ALL' ? null : sportInfo(code);
    const ic = info ? icon(info.icon, 14, on ? '#fff' : info.color, 1.9) : '';
    return `<button class="chip${on ? ' on' : ''}" data-action="act" data-act="${code}">${ic}${esc(label)}<span class="n">${n}</span></button>`;
  };
  $('chips').innerHTML = chip('ALL', '전체', state.items.length, state.act === 'ALL')
    + sportCounts().map(([code, c]) => chip(code, c.name, c.n, state.act === code)).join('');
}

function snaps() {
  const h = $('screen').clientHeight;
  return [136, Math.round(h * 0.355), Math.round(h * 0.616), Math.round(h * 0.834)];
}
function sheetHeight() {
  return state.sheetPx ?? snaps()[state.sheet];
}

function renderSheet() {
  const res = results();
  const h = sheetHeight();
  $('sheet').style.height = `${h}px`;
  $('preview').style.bottom = `${h + 12}px`;
  $('fabs').style.bottom = `${h + 12 + (state.selected ? 136 : 0)}px`;
  $('sheet-title').textContent = state.bounds ? '이 지역의 활동' : state.act === 'ALL' ? '내 주변 추천' : `${sportCounts().find(([c]) => c === state.act)?.[1].name || ''} 추천`;
  const fl = filterLabels();
  $('sheet-sub').textContent = `${res.length}개 후보 · ${slotLabel()} 기준 · ${fl.length ? fl.join(' · ') : state.base.label}`;
  $('sheet-list').innerHTML = listBody(res, true);
}

function listBody(res, ranked) {
  if (state.loading) return '<div class="empty">추천 목록을 계산하는 중이에요…</div>';
  if (state.error) return `<div class="empty">목록을 불러오지 못했어요.<br>${esc(state.error)}<br><button class="more-btn" data-action="reload">다시 시도</button></div>`;
  if (!res.length) return '<div class="empty">조건에 맞는 장소가 없어요.<br>필터를 줄이거나 지도를 옮겨 다시 검색해 보세요.</div>';
  return res.map((it, i) => rowHtml(it, ranked ? i : undefined)).join('');
}

function renderPreview() {
  const it = state.selected && state.byKey.get(state.selected);
  const el = $('preview');
  el.hidden = !it;
  if (!it) return;
  const info = sportInfo(it.sport_code), on = state.saved.includes(state.selected);
  el.innerHTML = `<div style="display:flex;gap:14px;align-items:flex-start">
      <div class="row-main">
        <div class="row-meta"><i style="background:${info.color}"></i><span class="act" style="color:${info.color}">${esc(it.sport_name)}</span><span class="sep">·</span><span>${it.distance_km}km</span><span class="sep">·</span><span>${MODES[state.mode]} ${it.travel_min_est}분</span></div>
        <div class="row-name" style="font-size:16px">${esc(it.name)}</div>
        <div class="row-summary">${esc(summary(it))}</div>
      </div>
      <div class="score"><b>${it.score.total}</b><span>적합도</span></div>
    </div>
    <div class="preview-actions">
      <button class="save-sq${on ? ' on' : ''}" data-action="save" data-key="${esc(state.selected)}" aria-label="저장">${icon(ICON_SAVE, 18, on ? '#fff' : '#0f2a22', 1.7, on ? '#fff' : 'none')}</button>
      <button class="btn-primary" data-action="detail" data-key="${esc(state.selected)}">상세 보기</button>
    </div>`;
}

function renderMarkers() {
  kmap.showMarkers(results(), sportInfo, (it) => selectItem(keyOf(it), false));
  const it = state.selected && state.byKey.get(state.selected);
  kmap.select(it || null, sportInfo);
}

function renderRec() {
  const res = results(), el = $('rec-list');
  if (state.loading || state.error || !res.length) {
    el.innerHTML = listBody(res, false);
    return;
  }
  const top = res[0], info = sportInfo(top.sport_code);
  el.innerHTML = `<div class="hero" data-action="detail" data-key="${esc(keyOf(top))}">
      <div class="hero-kicker"><i style="background:${info.color}"></i>AI 추천 · ${slotLabel()} 기준 1위</div>
      <div class="hero-main">
        <div style="min-width:0">
          <div class="hero-name">${esc(top.name)}</div>
          <div class="hero-meta">${esc(top.sport_name)} · ${top.distance_km}km · ${top.kind === 'ROUTE' ? `${top.course_km}km 코스` : top.is_indoor ? '실내' : '야외'}</div>
        </div>
        <div class="hero-score"><b>${top.score.total}</b><span>적합도</span></div>
      </div>
      <p>${esc(whyText(top))}</p>
    </div>
    <div class="rest-label">그 외 후보 ${res.length - 1}개 · 같은 입력이면 같은 점수가 재현됩니다</div>
    ${res.slice(1).map((it, i) => rowHtml(it, i + 1)).join('')}`;
}

function renderSaved() {
  const list = state.saved.map((k) => state.byKey.get(k)).filter(Boolean);
  $('saved-sub').textContent = state.saved.length ? `${state.saved.length}개의 장소·코스를 담아두었습니다` : '관심 있는 장소와 코스를 모아둡니다';
  $('saved-list').innerHTML = list.length
    ? list.map((it) => rowHtml(it, undefined, { unsave: true })).join('')
    : `<div class="empty"><div class="empty-icon">${icon(ICON_SAVE, 24, '#4e6c62')}</div>아직 저장한 장소가 없어요.<br>지도에서 마음에 드는 곳을 저장해 보세요.<br><button class="btn-primary" style="margin-top:18px;padding:0 22px" data-action="tab" data-tab="map">지도에서 찾기</button></div>`;
}

function renderTabbar() {
  const tabs = [
    ['map', '탐색', '<path d="M12 21s7-6.3 7-11a7 7 0 10-14 0c0 4.7 7 11 7 11z"/><circle cx="12" cy="10" r="2.4"/>'],
    ['rec', '추천', '<path d="M4 18V9M10 18V4M16 18v-6M22 18H2"/>'],
    ['saved', '저장', ICON_SAVE],
  ];
  $('tabbar').innerHTML = tabs.map(([id, label, path]) => {
    const on = state.tab === id;
    const badge = id === 'saved' && state.saved.length ? `<span class="tab-badge">${state.saved.length}</span>` : '';
    return `<button class="${on ? 'on' : ''}" data-action="tab" data-tab="${id}"><span class="tab-icon">${icon(path, 24, on ? '#0f2a22' : '#9bb5aa', on ? 2 : 1.6)}${badge}</span>${label}</button>`;
  }).join('');
}

/* ───────── 선택 · 상세 ───────── */
async function selectItem(key, fly) {
  state.selected = key;
  const it = key && state.byKey.get(key);
  kmap.select(it || null, sportInfo);
  renderPreview();
  renderSheet();
  if (!it) {
    kmap.hideRoute();
    return;
  }
  if (fly) kmap.flyTo(it.lat, it.lng, 5);
  if (it.kind === 'ROUTE') {
    const r = await routeDetail(it);
    if (r && state.selected === key) kmap.showRoute(r.points, sportInfo('CYCLING').color, fly, sheetHeight() + 160);
  } else {
    kmap.hideRoute();
  }
}

const routeCache = new Map();
async function routeDetail(it) {
  const { lat, lng } = state.base;
  const ck = `${it.route_id}:${state.mode}:${lat}:${lng}`;
  if (!routeCache.has(ck)) routeCache.set(ck, await api.bikeRoute(it.route_id, { lat, lng, mode: state.mode }));
  return routeCache.get(ck);
}

async function openDetail(key) {
  const it = state.byKey.get(key);
  if (!it) return;
  state.detail = { key, data: null };
  const el = $('detail');
  el.hidden = false;
  el.classList.remove('out');
  renderDetail();
  try {
    const { lat, lng } = state.base;
    const data = it.kind === 'ROUTE'
      ? await routeDetail(it)
      : await api.place(it.place_id, { lat, lng, at: slotAt(state.slot), mode: state.mode });
    if (state.detail?.key === key) {
      state.detail.data = data;
      renderDetail();
    }
  } catch (e) {
    if (state.detail?.key === key) {
      state.detail.error = e.message;
      renderDetail();
    }
  }
}

function closeOverlay(id, after) {
  const el = $(id);
  el.classList.add('out');
  setTimeout(() => {
    el.hidden = true;
    el.classList.remove('out');
    if (after) after();
  }, 300);
}

const kv = (k, v, dim) => `<div class="kv"><span>${esc(k)}</span><span class="${dim ? 'dim' : ''}">${esc(v)}</span></div>`;
const hoursText = (pair) => (pair ? `${pair[0]}–${pair[1]}` : null);
const OPEN_TEXT = { OPEN: '운영 중', CLOSED: '운영시간 아님', UNKNOWN: '확인 필요' };

function amenityRow(label, list) {
  if (!list) return kv(label, '불러오는 중…', true);
  if (!list.length) return kv(label, '반경 500m 안에서 확인 안 됨', true);
  return kv(label, `있음 · ${list[0].name} ${list[0].distance_m}m`);
}

function renderDetail() {
  if (!state.detail) return;
  const it = state.byKey.get(state.detail.key);
  const d = state.detail.data, el = $('detail');
  if (!it) return;
  const info = sportInfo(it.sport_code), isRoute = it.kind === 'ROUTE';
  const w = curWeather(), sl = slotLabel(), on = state.saved.includes(state.detail.key);
  const siblings = isRoute ? [] : state.items.filter((x) => x.place_id === it.place_id);
  const issued = w?.available ? `${w.issued_at.slice(11, 13)}시 발표` : '예보 없음';

  const bars = PARTS.map(([k, label]) => {
    const max = state.weights[k] || 0, v = it.score[k];
    if (v === null || v === undefined) return `<div class="bar"><span>${label}</span><span class="track"><i style="width:0"></i></span><span class="num" style="color:#89a399">정보 없음</span></div>`;
    return `<div class="bar"><span>${label}</span><span class="track"><i style="width:${max ? Math.round((v / max) * 100) : 0}%"></i></span><span class="num">${v}/${max}</span></div>`;
  }).join('');

  const wx = w?.available
    ? [['기온', `${w.temp_c}°`], ['강수', `${w.pop}%`], ['풍속', `${w.wind_ms}`], ['습도', `${w.humidity}%`]]
      .map(([k, v]) => `<div class="wx"><div>${k}</div><b>${v}</b></div>`).join('')
    : '';
  const wxNote = !w?.available
    ? `<div class="note">이 시간대 예보를 받지 못했어요 (${esc(w?.reason || '알 수 없음')}). 날씨 점수는 빼고 계산했습니다.</div>`
    : it.is_indoor
      ? '<div class="note"><b>실내 시설</b>이라 날씨 점수를 만점으로 계산했습니다.</div>'
      : `<div class="note">${esc(w.sky || '')}${w.precip_type && w.precip_type !== '없음' ? ` · ${esc(w.precip_type)}` : ''} · 기준 위치 격자(${w.nx}, ${w.ny}) 예보를 모든 장소에 같이 씁니다.</div>`;

  let infoSec = '';
  if (isRoute) {
    const pts = d?.points || [];
    infoSec = `<div class="d-sec"><h3>코스 정보</h3>
      ${kv('코스 거리', `${it.course_km}km`)}
      ${kv('출발 지점', it.start_name)}
      ${kv('기준 위치에서 출발지까지', `${it.distance_km}km · ${MODES[state.mode]} ${it.travel_min_est}분`)}
      ${kv(`${sl} 풍속`, w?.available ? `${w.wind_ms}m/s` : '예보 없음', !w?.available)}
      <p class="d-desc">${esc(d?.route_path || '')}</p>
      <div class="note"><b>지도의 점선은 경유지를 직선으로 이은 것</b>이라 실제 도로 모양과 다릅니다.</div>
    </div>
    <div class="d-sec"><h3>경유지 ${pts.length ? `${pts.length}곳` : ''}</h3>
      ${d ? pts.map((p, i) => `<div class="wp"><span class="wp-dot"><i style="border-color:${i === 0 ? info.color : '#bcd3c9'};background:${i === 0 ? info.color : '#fff'}"></i><s></s></span><span class="wp-text">${esc(p.name)}<em>${i === 0 ? '출발 · ' : ''}${esc(p.address || '')}</em></span></div>`).join('') : '<div class="note">불러오는 중…</div>'}
    </div>`;
  } else {
    const h = d?.hours;
    const park = d?.park;
    infoSec = `<div class="d-sec"><h3>이용 정보</h3>
      ${kv('실내 / 야외', it.is_indoor ? '실내' : '야외')}
      ${kv(`${sl} 운영 상태`, OPEN_TEXT[it.open_status], it.open_status !== 'OPEN')}
      ${d ? kv('평일 운영시간', hoursText(h.weekday) || '정보 없음', !h.weekday) : ''}
      ${d ? kv('주말 운영시간', hoursText(h.weekend) || '정보 없음', !h.weekend) : ''}
      ${d && h.closed_days ? kv('휴무일', h.closed_days) : ''}
      ${kv('이용료', d?.fee_text || feeLabel(it), !d?.fee_text && it.fee_type === 'UNKNOWN')}
      ${d?.application_method ? kv('신청 방법', d.application_method) : ''}
      ${d?.phone ? kv('전화', d.phone) : ''}
      ${park ? kv('공원 구분', park.category || '정보 없음', !park.category) : ''}
      ${park?.area_m2 ? kv('공원 면적', `${Math.round(park.area_m2).toLocaleString()}㎡`) : ''}
      ${park?.sport_facilities ? `<p class="d-desc">공원 운동시설: ${esc(park.sport_facilities)}</p>` : ''}
    </div>`;
  }

  el.innerHTML = `<div class="topbar">
      <button class="icon-btn" data-action="close-detail" aria-label="뒤로">${icon(ICON_BACK, 22, '#0f2a22', 1.9)}</button>
      <div class="topbar-title">${esc(it.name)}</div>
    </div>
    <div class="detail-body no-scrollbar" id="detail-body">
      <div class="photo"><span>${isRoute ? '코스 대표 지점 사진 준비 중' : '장소 사진 준비 중'}</span></div>
      <div class="d-head">
        <div class="d-act" style="color:${info.color}"><i style="background:${info.color}"></i>${esc(it.sport_name)}${isRoute ? ' · 자전거 추천코스' : ''}</div>
        <h1>${esc(it.name)}</h1>
        <div class="d-addr">${esc(isRoute ? `${it.start_name} 출발 · ` : '')}${esc(it.address || '주소 정보 없음')}${it.address_kind === 'PARCEL' ? ' [지번]' : ''}</div>
      </div>
      ${siblings.length > 1 ? `<div class="act-tabs no-scrollbar">${siblings.map((s) => {
        const si = sportInfo(s.sport_code);
        return `<button class="act-tab${s.sport_code === it.sport_code ? ' on' : ''}" data-action="detail" data-key="${esc(keyOf(s))}"><span><i style="background:${si.color}"></i>${esc(s.sport_name)}</span><b>${s.score.total}</b></button>`;
      }).join('')}</div>` : ''}
      <div class="d-score"><b>${it.score.total}</b><div>${esc(it.sport_name)} 적합도 · ${sl} 기준<br><span>${esc(it.sport_name)} 후보 중 ${rank(it)}순위 · 장소의 절대 품질 점수가 아닙니다</span></div></div>
      <div class="d-sec first"><div class="bars-list">${bars}</div></div>
      <div class="why">
        <div class="why-kicker"><i></i>AI 추천 이유</div>
        <p>${esc(whyText(it))}</p>
        <div class="src">근거 · 전북 공공데이터(${isRoute ? '군산시 자전거 추천코스' : '체육시설·도시공원'}, 주차장·공중화장실) / 기상청 단기예보(${issued}) — 정해진 규칙으로 계산하며, 확인되지 않은 정보는 만들어내지 않습니다</div>
      </div>
      <div class="d-sec" style="border-top:0"><h3>${sl} 날씨 · 기상청 단기예보</h3>${wx ? `<div class="wx-grid">${wx}</div>` : ''}${wxNote}</div>
      ${infoSec}
      <div class="d-sec"><h3>편의시설 · ${isRoute ? '출발지' : '장소'} 반경 500m</h3>
        ${amenityRow('주차장', d?.nearby_parking)}
        ${amenityRow('화장실', d?.nearby_toilets)}
        ${state.detail.error ? `<div class="note">상세 정보를 불러오지 못했어요: ${esc(state.detail.error)}</div>` : ''}
      </div>
      <div class="d-sec"><h3>리뷰</h3>
        <div class="rating"><b>—</b><span>아직 리뷰가 없어요</span></div>
        <div class="note">리뷰 기능은 중간발표 이후에 열 예정이에요. 지금은 공공데이터와 날씨만으로 점수를 계산합니다.</div>
        <button class="btn-outline" data-action="review">리뷰 쓰기</button>
      </div>
    </div>
    <div class="bottom-bar">
      <button class="btn-save${on ? ' on' : ''}" data-action="save" data-key="${esc(state.detail.key)}">${on ? '저장됨' : '저장'}</button>
      <button class="btn-primary" data-action="map-view">지도에서 보기</button>
    </div>`;
}

/* ───────── 검색 ───────── */
const MUNIS = ['전주시', '군산시', '익산시', '정읍시', '남원시', '김제시', '완주군', '진안군', '무주군', '장수군', '임실군', '순창군', '고창군', '부안군'];

function parseQuery(q) {
  const chips = [], f = { price: 'ALL', io: 'ALL', needs: [], maxDist: DIST_ALL, muni: null };
  // 종목: 긴 낱말부터 맞춰 봄 ('파크골프'가 '골프'보다 먼저)
  const words = [];
  for (const [code, c] of sportCounts()) {
    [c.name, ...sportInfo(code).words].forEach((wd) => wd && words.push([wd, code, c.name]));
  }
  words.sort((a, b) => b[0].length - a[0].length);
  const hit = words.find(([wd]) => q.includes(wd));
  const act = hit ? hit[1] : 'ALL';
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
  chips.push(['기준 위치', state.base.label]);
  return { act, slot, f, chips };
}

async function runQuery(q) {
  q = (q || '').trim();
  if (!q) return;
  state.q = q;
  const p = parseQuery(q);
  state.parsed = p;
  state.act = p.act;
  state.filters = p.f;
  state.bounds = null;
  $('research').hidden = true;
  const slotChanged = p.slot !== state.slot;
  state.slot = p.slot;
  renderSearch();
  if (slotChanged) await load();
  else renderAll(true);
  renderSearch();
}

function openSearch() {
  const el = $('search');
  el.hidden = false;
  el.classList.remove('out');
  renderSearch();
  setTimeout(() => $('q')?.focus(), 320);
}

function renderSearch() {
  const el = $('search');
  if (el.hidden) return;
  const prevQ = state.q || ($('q') ? $('q').value : '');
  let body;
  if (!state.parsed) {
    body = `<div class="search-help">원하는 운동과 조건을 말하듯 적으면 종목·시간대·장소 조건으로 바꿔 찾아 드려요.<br>(정해진 낱말로 조건을 읽는 방식이에요)</div>
      ${SUGGESTS.map(([t, sub]) => `<button class="suggest" data-action="suggest" data-q="${esc(t)}">${esc(t)}<em>${esc(sub)}</em></button>`).join('')}`;
  } else {
    const res = results();
    body = `<div class="parsed">
        <div class="parsed-kicker">AI가 이해한 조건</div>
        <div class="parsed-chips">${state.parsed.chips.map(([k, v]) => `<span>${esc(k)} <b>${esc(v)}</b></span>`).join('')}</div>
      </div>
      <div class="rest-label" style="padding-top:0">${res.length}개 후보 · ${slotLabel()} 기준</div>
      ${state.loading ? '<div class="empty">계산하는 중이에요…</div>' : res.slice(0, 6).map((it, i) => rowHtml(it, i)).join('')}
      <button class="btn-primary" style="width:100%;margin-top:16px" data-action="apply-search">지도에서 ${res.length}개 모두 보기</button>`;
  }
  el.innerHTML = `<div class="topbar">
      <button class="icon-btn" data-action="close-search" aria-label="뒤로">${icon(ICON_BACK, 22, '#0f2a22', 1.9)}</button>
      <div class="topbar-title">AI 검색</div>
    </div>
    <div class="search-input-row">
      <input id="q" type="search" placeholder="예: 오늘 저녁 군산에서 자전거" value="${esc(prevQ)}" enterkeyhint="search">
      <button class="btn-primary" data-action="run-search">찾기</button>
    </div>
    <div class="search-body no-scrollbar">${body}</div>`;
}

/* ───────── 모달 (필터 · 날씨) ───────── */
let modal = null;
function openModal(kind) {
  modal = kind;
  $('modal-root').hidden = false;
  renderModal(true);
}
function closeModal() {
  const root = $('modal-root');
  root.querySelector('.scrim')?.classList.add('out');
  root.querySelector('.modal')?.classList.add('out');
  setTimeout(() => {
    modal = null;
    root.hidden = true;
    root.innerHTML = '';
  }, 300);
}

function renderModal(first) {
  if (!modal) return;
  const root = $('modal-root');
  const opt = (on, action, value, label) => `<button class="opt${on ? ' on' : ''}" data-action="${action}" data-v="${esc(value)}">${esc(label)}</button>`;
  let title, body, foot = '';
  if (modal === 'filter') {
    const f = state.filters, n = results().length;
    title = '조건 필터';
    body = `<div class="f-group"><div class="f-label">활동</div><div class="opts">
        ${opt(state.act === 'ALL', 'f-act', 'ALL', '전체')}${sportCounts().map(([c, s]) => opt(state.act === c, 'f-act', c, s.name)).join('')}</div></div>
      <div class="f-group"><div class="f-label">이용료</div><div class="opts">${[['ALL', '전체'], ['FREE', '무료'], ['PAID', '유료']].map(([v, l]) => opt(f.price === v, 'f-price', v, l)).join('')}</div></div>
      <div class="f-group"><div class="f-label">실내 / 야외</div><div class="opts">${[['ALL', '전체'], ['INDOOR', '실내'], ['OUTDOOR', '야외']].map(([v, l]) => opt(f.io === v, 'f-io', v, l)).join('')}</div></div>
      <div class="f-group"><div class="f-label">편의시설 · 반경 500m 안에 있는 곳만</div><div class="opts">${Object.entries(NEEDS).map(([v, l]) => opt(f.needs.includes(v), 'f-need', v, l)).join('')}</div></div>
      <div class="f-group"><div class="f-label">이동 수단 · 걸리는 시간과 거리 점수에 반영</div><div class="opts">${Object.entries(MODES).map(([v, l]) => opt(state.mode === v, 'f-mode', v, l)).join('')}</div></div>
      <div class="f-group"><div class="f-label">거리 <b id="dist-label">${f.maxDist < DIST_ALL ? `${f.maxDist}km 이내` : '제한 없음'}</b></div>
        <input id="dist" type="range" min="1" max="${DIST_ALL}" step="1" value="${f.maxDist}"></div>`;
    foot = `<div class="modal-foot"><button class="btn-ghost" data-action="f-reset">초기화</button><button class="btn-primary" data-action="f-apply">${n ? `${n}개 결과 보기` : '조건 적용'}</button></div>`;
  } else {
    title = '기상청 단기예보';
    const any = Object.values(state.weather).find((w) => w?.available);
    body = SLOTS.map((s) => {
      const w = state.weather[s.id];
      const detail = w?.available
        ? `${slotTime(s.id)} · ${w.sky || '-'} · 강수 ${w.pop}% · 풍속 ${w.wind_ms}m/s · 습도 ${w.humidity}%`
        : `${slotTime(s.id)} · 예보 없음 (${w?.reason || '불러오는 중'})`;
      return `<button class="wx-card${state.slot === s.id ? ' on' : ''}" data-action="slot" data-slot="${s.id}"><span><b>${s.label}</b><span class="mono">${w?.available ? `${w.temp_c}°` : '--°'}</span></span><em>${esc(detail)}</em></button>`;
    }).join('') + `<div class="note" style="margin:6px 0 24px">${esc(state.base.label)} 기준${any ? ` · 격자(${any.nx}, ${any.ny}) · ${any.issued_at.slice(11, 13)}시 발표` : ''}. 시간대를 고르면 추천 점수를 다시 계산합니다.</div>`;
  }
  const html = `<div class="modal-head"><h2>${title}</h2><button class="modal-close" data-action="close-modal" aria-label="닫기">${icon('<path d="M6 6l12 12M18 6L6 18"/>', 18, '#0f2a22', 1.9)}</button></div>
    <div class="modal-body no-scrollbar">${body}</div>${foot}`;
  if (first) {
    root.innerHTML = `<div class="scrim" data-action="close-modal"></div><div class="modal">${html}</div>`;
  } else {
    const m = root.querySelector('.modal'), scroll = m.querySelector('.modal-body')?.scrollTop || 0;
    m.innerHTML = html;
    m.querySelector('.modal-body').scrollTop = scroll;
  }
}

/* ───────── 토스트 ───────── */
let toastTimer;
function toast(msg) {
  const el = $('toast');
  clearTimeout(toastTimer);
  el.textContent = msg;
  el.hidden = false;
  el.style.animation = 'none';
  void el.offsetWidth;
  el.style.animation = '';
  toastTimer = setTimeout(() => (el.hidden = true), 2000);
}

/* ───────── 탭 · 시간대 ───────── */
function setTab(tab) {
  state.tab = tab;
  $('map-screen').hidden = tab !== 'map';
  $('rec-screen').hidden = tab !== 'rec';
  $('saved-screen').hidden = tab !== 'saved';
  renderTabbar();
  if (tab === 'map') setTimeout(kmap.relayout, 30);
}

async function setSlot(id) {
  if (id === state.slot) {
    if (modal === 'weather') closeModal();
    return;
  }
  state.slot = id;
  if (modal === 'weather') closeModal();
  await load();
  toast(`${slotLabel()} 기준으로 다시 계산했습니다`);
  if (state.detail) renderDetail();
}

/* ───────── 바텀시트 드래그 ───────── */
let drag = null;
function bindSheetDrag() {
  const grab = $('grab');
  grab.addEventListener('pointerdown', (e) => {
    drag = { y: e.clientY, base: sheetHeight(), moved: false };
    try { grab.setPointerCapture(e.pointerId); } catch (err) { /* 일부 브라우저 */ }
  });
  window.addEventListener('pointermove', (e) => {
    if (!drag) return;
    const s = snaps();
    const next = Math.min(s[3], Math.max(120, drag.base + (drag.y - e.clientY)));
    if (Math.abs(next - drag.base) > 3) drag.moved = true;
    state.sheetPx = next;
    $('sheet').classList.add('dragging');
    renderSheetSize();
  });
  window.addEventListener('pointerup', () => {
    if (!drag) return;
    const moved = drag.moved;
    drag = null;
    $('sheet').classList.remove('dragging');
    const s = snaps();
    if (moved) {
      const h = state.sheetPx;
      state.sheet = s.reduce((best, v, i) => (Math.abs(v - h) < Math.abs(s[best] - h) ? i : best), 0);
    } else {
      state.sheet = (state.sheet + 1) % s.length; // 손잡이를 누르면 다음 높이로
    }
    state.sheetPx = null;
    renderSheetSize();
  });
}
function renderSheetSize() {
  const h = sheetHeight();
  $('sheet').style.height = `${h}px`;
  $('preview').style.bottom = `${h + 12}px`;
  $('fabs').style.bottom = `${h + 12 + (state.selected ? 136 : 0)}px`;
}

/* ───────── 위치 ───────── */
function useBase(base, msg) {
  state.base = base;
  try { sessionStorage.setItem('playlist.base', JSON.stringify(base)); } catch (e) { /* 무시 */ }
  routeCache.clear();
  kmap.setMe(base);
  kmap.flyTo(base.lat, base.lng, 6);
  state.bounds = null;
  $('research').hidden = true;
  load();
  if (msg) toast(msg);
}

function askLocation() {
  if (!navigator.geolocation) {
    useBase({ ...DOCHEONG }, '위치를 쓸 수 없어 전북특별자치도청 기준으로 봅니다');
    return;
  }
  navigator.geolocation.getCurrentPosition(
    (pos) => useBase({ lat: pos.coords.latitude, lng: pos.coords.longitude, label: '현재 위치' }, '현재 위치 기준으로 조회했습니다'),
    () => useBase({ ...DOCHEONG }, '위치를 가져오지 못해 전북특별자치도청 기준으로 봅니다'),
    { enableHighAccuracy: true, timeout: 8000, maximumAge: 60000 },
  );
}

/* ───────── 로그인 (시안과 같은 화면 흐름, 실제 회원 기능은 아직 없음) ───────── */
function finishLogin() {
  try { sessionStorage.setItem('playlist.auth', '1'); } catch (e) { /* 무시 */ }
  $('login').hidden = true;
  $('perm').hidden = false;
  setTimeout(kmap.relayout, 50);
}
function doLogin() {
  const email = $('email').value.trim(), pw = $('pw').value;
  let err = '';
  if (!email) err = '이메일을 입력해 주세요';
  else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) err = '이메일 형식을 확인해 주세요';
  else if (pw.length < 4) err = '비밀번호는 4자 이상 입력해 주세요';
  $('auth-err').hidden = !err;
  $('auth-err').textContent = err;
  $('email-field').classList.toggle('error', !!err && !email);
  $('pw-field').classList.toggle('error', !!err && !!email);
  if (!err) finishLogin();
}

/* ───────── 이벤트 (data-action 한 곳에서 처리) ───────── */
const actions = {
  'open-search': openSearch,
  'close-search': () => closeOverlay('search'),
  'run-search': () => runQuery($('q').value),
  suggest: (el) => runQuery(el.dataset.q),
  'apply-search': () => {
    state.parsed = null;
    closeOverlay('search');
    setTab('map');
    state.sheet = 2;
    renderSheetSize();
    toast('검색 조건을 지도에 적용했습니다');
  },
  'open-weather': () => openModal('weather'),
  'open-filter': () => openModal('filter'),
  'close-modal': closeModal,
  slot: (el) => setSlot(el.dataset.slot),
  act: (el) => {
    state.act = el.dataset.act;
    state.selected = null;
    kmap.hideRoute();
    renderAll(true);
    $('chips').querySelector('.on')?.scrollIntoView({ inline: 'nearest', block: 'nearest' });
  },
  'f-act': (el) => { state.act = el.dataset.v; renderAll(true); renderModal(); },
  'f-price': (el) => { state.filters.price = el.dataset.v; renderAll(true); renderModal(); },
  'f-io': (el) => { state.filters.io = el.dataset.v; renderAll(true); renderModal(); },
  'f-need': (el) => {
    const needs = state.filters.needs, i = needs.indexOf(el.dataset.v);
    if (i < 0) needs.push(el.dataset.v);
    else needs.splice(i, 1);
    renderAll(true);
    renderModal();
  },
  'f-mode': async (el) => {
    state.mode = el.dataset.v;
    routeCache.clear();
    renderModal();
    await load();
    renderModal();
  },
  'f-reset': async () => {
    state.act = 'ALL';
    state.filters = { price: 'ALL', io: 'ALL', needs: [], maxDist: DIST_ALL, muni: null };
    state.bounds = null;
    const modeChanged = state.mode !== 'WALK';
    state.mode = 'WALK';
    if (modeChanged) await load();
    else renderAll(true);
    renderModal();
  },
  'f-apply': () => {
    closeModal();
    selectItem(null);
    setTimeout(() => toast(`${results().length}개 후보로 좁혔습니다`), 10);
  },
  locate: () => {
    state.bounds = null;
    $('research').hidden = true;
    selectItem(null);
    kmap.flyTo(state.base.lat, state.base.lng, 6);
    renderAll(true);
    toast(`${state.base.label} 기준으로 조회했습니다`);
  },
  research: () => {
    state.bounds = kmap.getBounds();
    kmap.markCenter();
    $('research').hidden = true;
    if (state.sheet < 1) state.sheet = 1;
    renderAll(true);
    toast(`${results().length}개 후보를 찾았습니다`);
  },
  reload: () => load(),
  detail: (el) => openDetail(el.dataset.key),
  'close-detail': () => closeOverlay('detail', () => (state.detail = null)),
  save: (el) => toggleSave(el.dataset.key),
  review: () => toast('리뷰 기능은 중간발표 이후에 열립니다'),
  'map-view': () => {
    const key = state.detail.key;
    closeOverlay('detail', () => (state.detail = null));
    setTab('map');
    state.bounds = null;
    $('research').hidden = true;
    state.sheet = Math.min(state.sheet, 1);
    renderSheetSize();
    setTimeout(() => selectItem(key, true), 120);
  },
  tab: (el) => setTab(el.dataset.tab),
  login: doLogin,
  guest: finishLogin,
  help: () => toast('가입한 이메일로 재설정 링크를 보냅니다'),
  'toggle-pw': () => {
    const pw = $('pw'), show = pw.type === 'password';
    pw.type = show ? 'text' : 'password';
    $('pw-icon').innerHTML = show
      ? '<path d="M3 12s3.5-6 9-6 9 6 9 6-3.5 6-9 6-9-6-9-6z"/><circle cx="12" cy="12" r="2.6"/>'
      : '<path d="M4 4l16 16M9.6 5.4A9.7 9.7 0 0112 5.2c5.5 0 9 6 9 6a17 17 0 01-2.8 3.4M6.6 7.1A17 17 0 013 11.2s3.5 6 9 6a9.4 9.4 0 003.3-.6"/>';
  },
  'perm-allow': () => {
    $('perm').hidden = true;
    askLocation();
  },
  'perm-deny': () => {
    $('perm').hidden = true;
    useBase({ ...DOCHEONG }, '전북특별자치도청 기준으로 조회했습니다');
  },
};

function bindEvents() {
  document.addEventListener('click', (e) => {
    const el = e.target.closest('[data-action]');
    if (!el || el.id === 'grab') return;
    const fn = actions[el.dataset.action];
    if (!fn) return;
    // 목록 줄 안의 저장 버튼을 누르면 줄의 상세 열기는 하지 않음
    e.stopPropagation();
    fn(el);
  });
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter') return;
    if (e.target.id === 'q') runQuery(e.target.value);
    if (e.target.id === 'email' || e.target.id === 'pw') doLogin();
  });
  document.addEventListener('input', (e) => {
    if (e.target.id === 'dist') {
      state.filters.maxDist = +e.target.value;
      $('dist-label').textContent = state.filters.maxDist < DIST_ALL ? `${state.filters.maxDist}km 이내` : '제한 없음';
      renderAll(true);
      const btn = document.querySelector('[data-action="f-apply"]');
      const n = results().length;
      if (btn) btn.textContent = n ? `${n}개 결과 보기` : '조건 적용';
    }
    if (e.target.id === 'email' || e.target.id === 'pw') {
      $('auth-err').hidden = true;
      $(`${e.target.id === 'email' ? 'email' : 'pw'}-field`).classList.toggle('filled', !!e.target.value);
      $('email-field').classList.remove('error');
      $('pw-field').classList.remove('error');
    }
  });
  window.addEventListener('resize', () => {
    renderSheetSize();
    kmap.relayout();
  });
}

function tickClock() {
  const n = kstNow();
  $('clock').textContent = `${String(n.getUTCHours()).padStart(2, '0')}:${String(n.getUTCMinutes()).padStart(2, '0')}`;
}

/* ───────── 시작 ───────── */
async function start() {
  bindEvents();
  bindSheetDrag();
  tickClock();
  setInterval(tickClock, 30000);
  renderAll(false);

  let saved = null;
  try {
    saved = JSON.parse(sessionStorage.getItem('playlist.base'));
    if (sessionStorage.getItem('playlist.auth')) $('login').hidden = true;
  } catch (e) { /* 무시 */ }
  if (saved) state.base = saved;
  else if ($('login').hidden) $('perm').hidden = false;

  try {
    const cfg = await api.config();
    await kmap.initMap($('map'), cfg.kakao_js_key, state.base, {
      moved: () => { if (state.tab === 'map') $('research').hidden = false; },
      dragStart: () => { if (state.selected) selectItem(null); },
    });
    kmap.setMe(state.base);
  } catch (e) {
    $('map-msg').hidden = false;
    $('map-msg').textContent = e.message;
  }
  if (saved) load(); // 처음이면 위치 권한을 고른 뒤 불러옴
}

start();
