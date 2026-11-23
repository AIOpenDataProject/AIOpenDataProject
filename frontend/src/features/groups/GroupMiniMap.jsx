// 모임 상세 안의 작은 지도. 메인 지도(lib/kakao.js 의 map)와는 따로 만든 카카오 지도라서
// 여기서 끌거나 확대해도 메인 지도 위치는 바뀌지 않는다. 마커 1개, 끌기·확대·축소 가능.
// 카카오 키가 없거나 외부 API가 꺼져 있으면(EXTERNAL_APIS_ENABLED) 아무것도 그리지 않는다.
import { useEffect, useRef, useState } from 'react';
import { api } from '../../lib/api.js';
import { loadSdk } from '../../lib/kakao.js';

let keyPromise = null; // 상세를 여러 번 열어도 설정은 한 번만 묻는다
const kakaoKey = () => (keyPromise ||= api.config().then((cfg) => cfg.kakao_js_key || null).catch(() => null));

export default function GroupMiniMap({ lat, lng, label }) {
  const el = useRef(null);
  const [state, setState] = useState('loading'); // loading | ready | off
  useEffect(() => {
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) { setState('off'); return undefined; }
    let alive = true;
    kakaoKey().then(async (key) => {
      if (!key) throw new Error('no key');
      await loadSdk(key);
      if (!alive || !el.current) return;
      const { kakao } = window;
      const center = new kakao.maps.LatLng(lat, lng);
      const map = new kakao.maps.Map(el.current, { center, level: 4 });
      map.addControl(new kakao.maps.ZoomControl(), kakao.maps.ControlPosition.RIGHT);
      const pin = document.createElement('div');
      pin.className = 'meet-pin';
      const tag = document.createElement('span');
      tag.textContent = label || '모임 위치';
      pin.append(tag, document.createElement('i'));
      new kakao.maps.CustomOverlay({ position: center, content: pin, yAnchor: 1, zIndex: 3 }).setMap(map);
      setState('ready');
      // 상세 화면이 열리는 애니메이션 뒤 크기가 정해지므로 한 번 더 맞춘다
      setTimeout(() => { if (alive) { map.relayout(); map.setCenter(center); } }, 320);
    }).catch(() => alive && setState('off'));
    return () => { alive = false; };
  }, [lat, lng, label]);
  if (state === 'off') return null;
  return <div ref={el} className="gm-minimap" aria-label={`${label || '모임 위치'} 지도`} data-state={state} />;
}
