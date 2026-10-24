// 앱 시작점: 상태(state)를 들고 있고, 필터가 바뀌면 API를 다시 불러 화면을 그린다.
import { api } from './api.js';
import * as kmap from './map.js';
import { renderChips, renderDetail, renderList, renderWeather } from './ui.js';

// 위치 권한이 없을 때 기준 위치: 전북특별자치도청
const DEFAULT_BASE = { lat: 35.8203, lng: 127.1088, label: '전북특별자치도청 (기본 위치)' };

const state = {
  base: { ...DEFAULT_BASE },
  sports: [],
  selected: new Set(),
  items: [],
  bikeRoutes: null,
  weights: {},
};

const $ = (id) => document.getElementById(id);

// 시간대 버튼 -> at(ISO 시각, 한국 시간)
function slotToAt(slot) {
  if (slot === 'now') return null;
  const d = new Date();
  if (slot === 'tomorrow') d.setDate(d.getDate() + 1);
  const hour = slot === 'evening' ? 18 : 9;
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(hour)}:00:00+09:00`;
}

function params() {
  return {
    lat: state.base.lat,
    lng: state.base.lng,
    sports: [...state.selected].join(','),
    municipality: $('municipality').value,
    indoor: $('indoor').value,
    fee: $('free').checked ? 'FREE' : '',
    at: slotToAt($('slot').value),
    mode: $('mode').value,
    limit: 100,
  };
}

async function refresh() {
  $('base-label').textContent = `기준 위치: ${state.base.label}`;
  $('list').innerHTML = '<p class="muted">불러오는 중…</p>';
  showList();
  try {
    const p = params();
    const [rec, weather] = await Promise.all([
      api.recommendations(p),
      api.weather({ lat: p.lat, lng: p.lng, at: p.at }),
    ]);
    state.items = rec.items;
    state.weights = rec.score_weights;
    renderWeather($('weather'), weather);
    renderList($('list'), rec.items, openDetail);
    kmap.showPlaces(rec.items, openDetail);
  } catch (e) {
    $('list').innerHTML = `<p class="muted">오류: ${e.message}</p>`;
  }
}

function showList() {
  $('detail').hidden = true;
  $('list').hidden = false;
}

async function openDetail(item) {
  const p = params();
  const place = await api.place(item.place_id, { lat: p.lat, lng: p.lng, at: p.at, mode: p.mode });
  $('list').hidden = true;
  $('detail').hidden = false;
  renderDetail($('detail'), place, item, state.weights, showList);
  kmap.focus(place.lat, place.lng);
}

function toggleSport(code) {
  if (code === null) state.selected.clear();
  else if (state.selected.has(code)) state.selected.delete(code);
  else state.selected.add(code);
  renderChips($('sport-chips'), state.sports, state.selected, toggleSport);
  refresh();
}

function setBase(lat, lng, label) {
  state.base = { lat, lng, label };
  kmap.setBase(state.base);
  refresh();
}

function locate() {
  if (!navigator.geolocation) return;
  navigator.geolocation.getCurrentPosition(
    (pos) => setBase(pos.coords.latitude, pos.coords.longitude, '내 위치'),
    () => { $('base-label').textContent = '위치 권한이 없어 기본 위치를 써요'; },
    { timeout: 5000 },
  );
}

async function toggleBikeRoutes() {
  const on = $('bike-routes').checked;
  $('route-legend').hidden = !on;
  if (!on) return kmap.hideBikeRoutes();
  if (!state.bikeRoutes) state.bikeRoutes = (await api.bikeRoutes()).items;
  kmap.showBikeRoutes(state.bikeRoutes);
}

async function start() {
  const [config, sports, places] = await Promise.all([api.config(), api.sports(), api.places()]);
  state.sports = sports.items;
  renderChips($('sport-chips'), state.sports, state.selected, toggleSport);

  const towns = [...new Set(places.items.map((p) => p.municipality))].sort();
  for (const t of towns) $('municipality').insertAdjacentHTML('beforeend', `<option>${t}</option>`);

  await kmap.initMap($('map'), config.kakao_js_key, state.base);
  kmap.setBase(state.base);

  for (const id of ['municipality', 'indoor', 'free', 'slot', 'mode']) $(id).onchange = refresh;
  $('bike-routes').onchange = toggleBikeRoutes;
  $('btn-locate').onclick = locate;
  $('btn-map-center').onclick = () => {
    const c = kmap.getCenter();
    if (c) setBase(c.lat, c.lng, '지도 중심');
  };

  refresh();
  locate();
}

start();
