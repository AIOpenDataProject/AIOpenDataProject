// 카카오맵을 직접 다루는 함수 모음. React 컴포넌트(KakaoMap.jsx)가 이 함수들을 부른다.
// 마커는 데모 시안 모양의 CustomOverlay(종목 아이콘만), 자전거 코스는 경유지를 이은 점선.
import { watchBackgroundTap } from '../features/map/mapGestures.js';
let map = null;
let meOverlay = null;
let markers = new Map(); // place_id -> {overlay, el, item, info}
let selectedId = null;
let routeLine = null;
let routeLabel = null;
let programmatic = false;
let lastCenter = null;
let pinOverlay = null; // 모임 위치 핀 (지도에서 고르기·모임 위치 보기)
let lastMarkerTap = 0; // 마커를 누른 직후 지도 '빈 곳 클릭'이 같이 들어오는 것을 무시하기 위해

// 모임 상세의 작은 지도(GroupMiniMap)도 같은 SDK를 쓴다
export function loadSdk(appKey) {
  if (window.kakao?.maps?.Map) return Promise.resolve();
  return new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = `https://dapi.kakao.com/v2/maps/sdk.js?appkey=${appKey}&autoload=false&libraries=services`;
    script.onload = () => window.kakao.maps.load(resolve);
    script.onerror = () => reject(new Error('카카오맵 SDK를 불러오지 못했어요'));
    document.head.appendChild(script);
  });
}

const latLng = (lat, lng) => new window.kakao.maps.LatLng(lat, lng);

// 두 좌표 사이 거리(m). '이 지역에서 다시 검색' 버튼을 띄울지 판단할 때만 쓴다.
function meters(a, b) {
  const R = 6371000, p = Math.PI / 180;
  const dLat = (b.getLat() - a.getLat()) * p, dLng = (b.getLng() - a.getLng()) * p;
  const x = Math.sin(dLat / 2) ** 2 + Math.cos(a.getLat() * p) * Math.cos(b.getLat() * p) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(x));
}

// on: { moved(), dragStart(), backgroundClick({lat, lng}) } — 최신 함수를 부를 수 있게 ref 객체를 넘겨받는다
export async function initMap(el, appKey, center, on) {
  if (!appKey) throw new Error('카카오맵 키가 없어서 지도를 숨겼어요. .env 의 KAKAO_JS_KEY 를 채우면 지도가 나와요.');
  try {
    await loadSdk(appKey);
  } catch (e) {
    throw new Error(`${e.message}. 카카오 개발자 콘솔에 지금 주소(${location.origin})가 등록됐는지 확인하세요.`);
  }
  const { kakao } = window;
  map = new kakao.maps.Map(el, { center: latLng(center.lat, center.lng), level: 6 });
  lastCenter = map.getCenter();
  kakao.maps.event.addListener(map, 'dragstart', () => on.current.dragStart?.());
  let lastMapTransform = 0;
  kakao.maps.event.addListener(map, 'dragend', () => { lastMapTransform = Date.now(); });
  kakao.maps.event.addListener(map, 'zoom_changed', () => { lastMapTransform = Date.now(); });
  // 빈 곳을 한 번 누르면 그 지점의 위도·경도를 넘긴다 (확대·축소·드래그 직후는 무시)
  const emitBackground = (kind, x, y) => {
    if (Date.now() - lastMarkerTap < 400) return;
    if (Date.now() - lastMapTransform < 350) return;

    const point = map.getProjection().coordsFromContainerPoint(
      new kakao.maps.Point(x, y)
    );

    on.current[kind]?.({
      lat: point.getLat(),
      lng: point.getLng(),
    });
  };

  watchBackgroundTap(
    el,
    (x, y) => emitBackground('backgroundClick', x, y),
    (x, y) => emitBackground('backgroundLongPress', x, y),
  );
  kakao.maps.event.addListener(map, 'idle', () => {
    const c = map.getCenter();
    if (programmatic) {
      programmatic = false;
      lastCenter = c;
      return;
    }
    if (lastCenter && meters(c, lastCenter) > 700) on.current.moved?.();
  });
}

export const ready = () => !!map;
export const getMap = () => map;

// 지도 확장 모듈이 명시적으로 요청한 화면 범위 이동.
export function fitPoints(points, padding) {
  if (!map || !points.length) return;
  map.relayout();
  const bounds = new window.kakao.maps.LatLngBounds();
  points.forEach((p) => bounds.extend(latLng(p.lat, p.lng)));
  programmatic = true;
  map.setBounds(bounds, padding.top, padding.right, padding.bottom, padding.left);
}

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
  meOverlay = new window.kakao.maps.CustomOverlay({ position: latLng(base.lat, base.lng), content: el, zIndex: 5 });
  meOverlay.setMap(map);
}

export function flyTo(lat, lng, level) {
  if (!map) return;
  programmatic = true;
  if (level) map.setLevel(level, { animate: false });
  map.panTo(latLng(lat, lng));
}

function paint(entry, sel) {
  const { el, item, info } = entry;
  el.className = `mk${item.kind === 'ROUTE' ? ' route' : ''}${sel ? ' sel' : ''}`;
  el.style.background = sel ? info.color : '#fff';
  el.title = item.name;
  el.innerHTML = `<span class="ic" style="background:${info.color}"><svg viewBox="0 0 24 24" width="15" height="15" fill="#fff"><path d="${info.path}"/></svg></span><span class="tail" style="background:${sel ? info.color : '#fff'}"></span>`;
  entry.overlay.setZIndex(sel ? 1000 : 10);
}

// 손가락·마우스로 '짧게 누름'(10px 미만 이동, 0.5초 이내)만 탭으로 본다. 끌면 지도 이동으로 둔다.
// pointer 이벤트는 카카오맵이 터치 기본 동작을 막아도 전달되므로 휴대폰에서도 동작한다.
function onTap(el, fn) {
  let start = null;
  el.addEventListener('pointerdown', (e) => { start = { x: e.clientX, y: e.clientY, t: Date.now(), id: e.pointerId }; });
  el.addEventListener('pointerup', (e) => {
    const s = start;
    start = null;
    if (!s || s.id !== e.pointerId) return;
    if (Math.hypot(e.clientX - s.x, e.clientY - s.y) < 10 && Date.now() - s.t < 500) fn();
  });
  el.addEventListener('pointercancel', () => { start = null; });
}

// 장소 하나에 마커 하나: 같은 장소의 여러 종목 중 점수가 가장 높은 항목의 아이콘으로 표시
export function showMarkers(items, sportInfo, onClick) {
  if (!map) return;
  markers.forEach((m) => m.overlay.setMap(null));
  markers = new Map();
  for (const item of items) {
    if (markers.has(item.place_id)) continue;
    const el = document.createElement('div');
    const entry = { el, item, info: sportInfo(item.sport_code) };
    // clickable: false → 마커 위에서 손가락으로 끌어도 지도가 움직인다 (true면 마커가 지도 드래그를 막아서
    // 마커가 빽빽한 휴대폰 화면에서는 지도가 멈춘 것처럼 보였음). 대신 '짧게 누름'을 직접 판단해 마커 선택으로 처리한다.
    entry.overlay = new window.kakao.maps.CustomOverlay({
      position: latLng(item.lat, item.lng), content: el, yAnchor: 1, clickable: false,
    });
    onTap(el, () => {
      lastMarkerTap = Date.now();
      onClick(entry.item);
    });
    paint(entry, item.place_id === selectedId);
    entry.overlay.setMap(map);
    markers.set(item.place_id, entry);
  }
}

// 선택한 항목의 마커 강조. 같은 장소의 다른 종목을 고르면 그 종목 아이콘으로 바꾼다.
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
// pad: 지도를 가리는 패널·카드만큼 띄울 여백 {top, right, bottom, left} (px)
export function showRoute(points, color, fit, pad) {
  hideRoute();
  if (!map || !points || points.length < 2) return;
  const { kakao } = window;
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
    map.setBounds(bounds, pad.top, pad.right, pad.bottom, pad.left);
  }
}

export function hideRoute() {
  if (routeLine) routeLine.setMap(null);
  if (routeLabel) routeLabel.setMap(null);
  routeLine = routeLabel = null;
}

// 모임 위치 핀: 지도에서 고른 지점이나 모임 장소를 표시한다. 한 번에 하나만 보인다.
// drop: 사용자가 길게 눌러(우클릭) 고른 임시 위치. 말풍선 없이 흰 물방울 + 청록 테두리 + 플러스,
//       뾰족한 끝이 고른 좌표를 가리킨다. 위에서 살짝 떨어지며 나타나고, 지울 때는 작아지며 사라진다.
const DROP_PIN_SVG = '<svg width="40" height="48" viewBox="0 0 40 48" aria-hidden="true">'
  + '<path d="M20 47C20 47 4.5 31.2 4.5 19.5a15.5 15.5 0 0 1 31 0C35.5 31.2 20 47 20 47z" fill="#fff" stroke="#009b95" stroke-width="2.6" stroke-linejoin="round"/>'
  + '<path d="M20 12.5v14M13 19.5h14" stroke="#009b95" stroke-width="2.8" stroke-linecap="round"/></svg>';
export function setPin(lat, lng, label, { drop = false } = {}) {
  clearPin();
  if (!map) return;
  const el = document.createElement('div');
  if (drop) {
    el.className = 'drop-pin';
    el.setAttribute('role', 'img');
    el.setAttribute('aria-label', '선택한 위치');
    el.innerHTML = DROP_PIN_SVG;
  } else {
    el.className = 'meet-pin';
    const tag = document.createElement('span');
    tag.textContent = label || '모임 위치';
    el.appendChild(tag);
    const dot = document.createElement('i');
    el.appendChild(dot);
  }
  pinOverlay = new window.kakao.maps.CustomOverlay({ position: latLng(lat, lng), content: el, yAnchor: 1, zIndex: 20 });
  pinOverlay.setMap(map);
}

export function clearPin() {
  const overlay = pinOverlay;
  pinOverlay = null;
  if (!overlay) return;
  const el = overlay.getContent?.();
  const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  if (el?.classList?.contains('drop-pin') && !reduce) {
    el.classList.add('out'); // 작아지며 사라진 뒤 지도에서 뗀다
    setTimeout(() => overlay.setMap(null), 180);
  } else overlay.setMap(null);
}

// 지도 가운데 좌표 (길게 누르기가 어려울 때 '지도 가운데를 위치로 선택')
export function centerPoint() {
  if (!map) return null;
  const c = map.getCenter();
  return { lat: c.getLat(), lng: c.getLng() };
}
