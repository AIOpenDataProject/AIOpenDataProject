// 카카오맵 담당: 지도 만들기, 마커(데모 시안 모양의 CustomOverlay), 자전거 코스 점선.
// 키가 없거나 SDK 로딩에 실패하면 false 를 돌려주고, 화면은 목록만으로 동작한다.

let map = null;
let meOverlay = null;
let markers = new Map(); // place_id -> {overlay, el, item}
let selectedId = null;
let routeLine = null;
let routeLabel = null;
let programmatic = false;
let lastCenter = null;
let handlers = {};

function loadSdk(appKey) {
  return new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = `https://dapi.kakao.com/v2/maps/sdk.js?appkey=${appKey}&autoload=false`;
    script.onload = () => window.kakao.maps.load(resolve);
    script.onerror = () => reject(new Error('카카오맵 SDK를 불러오지 못했어요'));
    document.head.appendChild(script);
  });
}

const latLng = (lat, lng) => new kakao.maps.LatLng(lat, lng);

// 두 좌표 사이 거리(m). '이 지역에서 다시 검색' 버튼을 띄울지 판단할 때만 쓴다.
function meters(a, b) {
  const R = 6371000, p = Math.PI / 180;
  const dLat = (b.getLat() - a.getLat()) * p, dLng = (b.getLng() - a.getLng()) * p;
  const x = Math.sin(dLat / 2) ** 2 + Math.cos(a.getLat() * p) * Math.cos(b.getLat() * p) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(x));
}

// on: { moved(), dragStart() }
export async function initMap(el, appKey, center, on = {}) {
  handlers = on;
  if (!appKey) throw new Error('카카오맵 키가 없어서 지도를 숨겼어요. .env 의 KAKAO_JS_KEY 를 채우면 지도가 나와요.');
  try {
    await loadSdk(appKey);
  } catch (e) {
    throw new Error(`${e.message}. 카카오 개발자 콘솔에 지금 주소(${location.host})가 등록됐는지 확인하세요.`);
  }
  map = new kakao.maps.Map(el, { center: latLng(center.lat, center.lng), level: 6 });
  lastCenter = map.getCenter();
  kakao.maps.event.addListener(map, 'dragstart', () => handlers.dragStart && handlers.dragStart());
  kakao.maps.event.addListener(map, 'idle', () => {
    const c = map.getCenter();
    if (programmatic) {
      programmatic = false;
      lastCenter = c;
      return;
    }
    if (lastCenter && meters(c, lastCenter) > 700 && handlers.moved) handlers.moved();
  });
  return true;
}

export const ready = () => !!map;

export function relayout() {
  if (map) map.relayout();
}

export function getBounds() {
  return map ? map.getBounds() : null;
}

export function contains(bounds, lat, lng) {
  return bounds.contain(latLng(lat, lng));
}

export function markCenter() {
  if (map) lastCenter = map.getCenter();
}

export function setMe(base) {
  if (!map) return;
  if (meOverlay) meOverlay.setMap(null);
  const el = document.createElement('div');
  el.className = 'me-dot';
  meOverlay = new kakao.maps.CustomOverlay({ position: latLng(base.lat, base.lng), content: el, zIndex: 5 });
  meOverlay.setMap(map);
}

export function flyTo(lat, lng, level) {
  if (!map) return;
  programmatic = true;
  if (level) map.setLevel(level, { animate: false });
  map.panTo(latLng(lat, lng));
}

function markerHtml(item, info, score, sel) {
  return `<span class="ic" style="background:${info.color}"><svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="#fff" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round">${info.icon}</svg></span>${score}<span class="tail" style="background:${sel ? info.color : '#fff'}"></span>`;
}

function paint(entry, sel) {
  const { el, item, info } = entry;
  el.className = `mk${item.kind === 'ROUTE' ? ' route' : ''}${sel ? ' sel' : ''}`;
  el.style.background = sel ? info.color : '#fff';
  el.innerHTML = markerHtml(item, info, item.score.total, sel);
  entry.overlay.setZIndex(sel ? 1000 : 10);
}

// 장소 하나에 마커 하나: 같은 장소의 여러 종목 중 점수가 가장 높은 항목으로 표시
export function showMarkers(items, sportInfo, onClick) {
  if (!map) return;
  markers.forEach((m) => m.overlay.setMap(null));
  markers = new Map();
  for (const item of items) {
    if (markers.has(item.place_id)) continue;
    const el = document.createElement('div');
    const entry = { el, item, info: sportInfo(item.sport_code) };
    entry.overlay = new kakao.maps.CustomOverlay({
      position: latLng(item.lat, item.lng), content: el, yAnchor: 1, clickable: true,
    });
    el.addEventListener('click', (e) => {
      e.stopPropagation();
      onClick(entry.item);
    });
    paint(entry, item.place_id === selectedId);
    entry.overlay.setMap(map);
    markers.set(item.place_id, entry);
  }
}

// 선택한 항목으로 마커 강조. 같은 장소의 다른 종목을 고르면 그 종목 아이콘으로 바꾼다.
export function select(item, sportInfo) {
  const prev = markers.get(selectedId);
  if (prev) paint(prev, false);
  selectedId = item ? item.place_id : null;
  const cur = item && markers.get(item.place_id);
  if (cur) {
    cur.item = item;
    cur.info = sportInfo(item.sport_code);
    paint(cur, true);
  }
}

// 자전거 코스: 경유지를 직선으로 이은 점선 (실제 도로 모양 아님)
// fitBottom: 지도 아래쪽을 가리는 시트·미리보기 높이(px). 그만큼 띄워서 코스 전체가 보이게 맞춘다.
export function showRoute(points, color, fit, fitBottom = 340) {
  hideRoute();
  if (!map || !points || points.length < 2) return;
  const path = points.map((p) => latLng(p.lat, p.lng));
  routeLine = new kakao.maps.Polyline({
    path, strokeWeight: 4, strokeColor: color, strokeOpacity: 0.9, strokeStyle: 'dash',
  });
  routeLine.setMap(map);
  const el = document.createElement('div');
  el.className = 'route-label';
  el.textContent = '경유지 직선 연결 · 실제 도로 아님';
  const mid = points[Math.floor(points.length / 2)]; // 가운데 경유지 위에 안내 표시
  routeLabel = new kakao.maps.CustomOverlay({ position: latLng(mid.lat, mid.lng), content: el, yAnchor: 2.4 });
  routeLabel.setMap(map);
  if (fit) {
    const bounds = new kakao.maps.LatLngBounds();
    path.forEach((p) => bounds.extend(p));
    programmatic = true;
    map.setBounds(bounds, 150, 60, fitBottom, 40);
  }
}

export function hideRoute() {
  if (routeLine) routeLine.setMap(null);
  if (routeLabel) routeLabel.setMap(null);
  routeLine = routeLabel = null;
}
