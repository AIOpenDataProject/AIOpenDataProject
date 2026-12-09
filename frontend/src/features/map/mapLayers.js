import * as mapApi from '../../lib/kakao.js';
import { validPoint } from './logic.js';
import { savedIconSvg } from './savedGroups.js';

// 마커 위에서 끌면 지도 이동을 유지하고 짧은 탭·키보드 활성화만 선택으로 처리한다.
function tap(button, fn) {
  let start = null;
  button.addEventListener('pointerdown', (e) => { start = { x: e.clientX, y: e.clientY, id: e.pointerId, time: Date.now() }; });
  button.addEventListener('pointercancel', () => { start = null; });
  button.addEventListener('pointerup', (e) => {
    const old = start; start = null;
    if (old?.id === e.pointerId && Math.hypot(e.clientX - old.x, e.clientY - old.y) < 10 && Date.now() - old.time < 500) fn();
  });
  button.addEventListener('click', (e) => { if (e.detail === 0) fn(); });
}
export function drawLayer(points, onSelect, selectedId = null) {
  const map = mapApi.getMap();
  if (!map || !window.kakao?.maps) return () => {};
  const overlays = points.filter(validPoint).map((point) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'map-tool-marker ' + (point.kind || 'saved') + (point.id === selectedId ? ' active' : '');
    button.dataset.mapInteractive = 'true';
    button.setAttribute('aria-label', point.name);
    button.title = point.name;
    if (point.kind === 'parking') button.textContent = 'P';
    else if (point.kind === 'toilet') button.textContent = 'WC';
    else if (point.kind === 'origin') button.textContent = '장소';
    else button.innerHTML = savedIconSvg(point.iconId || 'star', 16, '#009b95', '#009b95');
    if (onSelect && point.kind !== 'origin') tap(button, () => onSelect(point));
    const overlay = new window.kakao.maps.CustomOverlay({
      position: new window.kakao.maps.LatLng(point.lat, point.lng), content: button, yAnchor: 1, zIndex: point.kind === 'origin' ? 15 : 30,
      clickable: false,
    });
    overlay.setMap(map);
    return overlay;
  });
  return () => overlays.forEach((overlay) => overlay.setMap(null));
}
