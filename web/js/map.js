// 카카오맵 담당: 지도 만들기, 마커, 자전거 코스 점선.
// 키가 없거나 SDK 로딩에 실패하면 지도 없이 목록만 쓸 수 있게 한다.

let map = null;
let markers = [];
let baseMarker = null;
let routeLines = [];

function loadSdk(appKey) {
  return new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = `https://dapi.kakao.com/v2/maps/sdk.js?appkey=${appKey}&autoload=false`;
    script.onload = () => window.kakao.maps.load(resolve);
    script.onerror = () => reject(new Error('카카오맵 SDK를 불러오지 못했어요'));
    document.head.appendChild(script);
  });
}

export async function initMap(el, appKey, center) {
  if (!appKey) {
    el.innerHTML = '<div class="map-empty">카카오맵 키가 없어서 지도를 숨겼어요.<br>.env 의 KAKAO_JS_KEY 를 채우면 지도가 나와요.</div>';
    return false;
  }
  try {
    await loadSdk(appKey);
  } catch (e) {
    el.innerHTML = `<div class="map-empty">${e.message}<br>카카오 개발자 콘솔에 이 주소(도메인)가 등록됐는지 확인하세요.</div>`;
    return false;
  }
  map = new kakao.maps.Map(el, {
    center: new kakao.maps.LatLng(center.lat, center.lng),
    level: 7,
  });
  return true;
}

export function getCenter() {
  if (!map) return null;
  const c = map.getCenter();
  return { lat: c.getLat(), lng: c.getLng() };
}

export function setBase(base) {
  if (!map) return;
  const pos = new kakao.maps.LatLng(base.lat, base.lng);
  if (baseMarker) baseMarker.setMap(null);
  baseMarker = new kakao.maps.CustomOverlay({
    position: pos,
    content: '<div style="width:14px;height:14px;border-radius:50%;background:#1971c2;border:3px solid #fff;box-shadow:0 0 4px rgba(0,0,0,.4)"></div>',
  });
  baseMarker.setMap(map);
  map.setCenter(pos);
}

// 장소 하나에 마커 하나 (같은 장소의 여러 종목은 점수가 가장 높은 것 기준)
export function showPlaces(items, onClick) {
  if (!map) return;
  markers.forEach((m) => m.setMap(null));
  markers = [];
  const seen = new Set();
  for (const item of items) {
    if (seen.has(item.place_id)) continue;
    seen.add(item.place_id);
    const marker = new kakao.maps.Marker({
      position: new kakao.maps.LatLng(item.lat, item.lng),
      title: item.name,
    });
    kakao.maps.event.addListener(marker, 'click', () => onClick(item));
    marker.setMap(map);
    markers.push(marker);
  }
}

export function focus(lat, lng) {
  if (!map) return;
  map.panTo(new kakao.maps.LatLng(lat, lng));
}

// 자전거 코스: 경유지를 직선으로 이은 점선 (실제 도로 모양 아님)
export function showBikeRoutes(routes) {
  hideBikeRoutes();
  if (!map) return;
  for (const route of routes) {
    const line = new kakao.maps.Polyline({
      path: route.points.map((p) => new kakao.maps.LatLng(p.lat, p.lng)),
      strokeWeight: 4,
      strokeColor: '#e8590c',
      strokeOpacity: 0.85,
      strokeStyle: 'dash',
    });
    line.setMap(map);
    routeLines.push(line);
  }
  // 코스가 모두 보이도록 지도 범위를 맞춤
  const bounds = new kakao.maps.LatLngBounds();
  routes.forEach((r) => r.points.forEach((p) => bounds.extend(new kakao.maps.LatLng(p.lat, p.lng))));
  if (!bounds.isEmpty()) map.setBounds(bounds);
}

export function hideBikeRoutes() {
  routeLines.forEach((l) => l.setMap(null));
  routeLines = [];
}
