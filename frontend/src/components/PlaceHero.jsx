// 장소 상세 맨 위 사진 칸. 카카오 로드뷰로 그 장소 주변의 실제 모습을 먼저 찾고,
// 로드뷰가 없거나 지도를 쓸 수 없으면(키 없음·등록 안 된 주소) 종목 대표 사진을 보여 준다.
import { useEffect, useRef, useState } from 'react';
import { api } from '../lib/api.js';
import { loadSdk } from '../lib/kakao.js';

let keyPromise = null; // 상세를 여러 번 열어도 설정은 한 번만 묻는다
const kakaoKey = () => (keyPromise ||= api.config().then((cfg) => cfg.kakao_js_key || null).catch(() => null));

// 로드뷰 촬영 지점에서 장소 쪽 방위각(도, 북쪽 0). 로드뷰가 장소를 바라보게 할 때 쓴다.
function bearing(lat1, lng1, lat2, lng2) {
  const p = Math.PI / 180;
  const y = Math.sin((lng2 - lng1) * p) * Math.cos(lat2 * p);
  const x = Math.cos(lat1 * p) * Math.sin(lat2 * p) - Math.sin(lat1 * p) * Math.cos(lat2 * p) * Math.cos((lng2 - lng1) * p);
  return (Math.atan2(y, x) / p + 360) % 360;
}

const RADIUS_M = 100; // 장소에서 이 거리 안에 촬영 지점이 있을 때만 로드뷰를 쓴다

export default function PlaceHero({ lat, lng, photo, isRoute }) {
  const el = useRef(null);
  const [state, setState] = useState('loading'); // loading | ready | off

  useEffect(() => {
    setState('loading');
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) { setState('off'); return undefined; }
    let alive = true;
    kakaoKey().then(async (key) => {
      if (!key) throw new Error('no key');
      await loadSdk(key);
      if (!alive || !el.current) return;
      const { kakao } = window;
      const target = new kakao.maps.LatLng(lat, lng);
      new kakao.maps.RoadviewClient().getNearestPanoId(target, RADIUS_M, (panoId) => {
        if (!alive || !el.current) return;
        if (!panoId) { setState('off'); return; }
        el.current.innerHTML = '';
        const rv = new kakao.maps.Roadview(el.current);
        kakao.maps.event.addListener(rv, 'init', () => {
          if (!alive) return;
          const at = rv.getPosition();
          rv.setViewpoint({ pan: bearing(at.getLat(), at.getLng(), lat, lng), tilt: 0, zoom: 0 });
          setState('ready');
        });
        rv.setPanoId(panoId, target);
      });
    }).catch(() => alive && setState('off'));
    return () => { alive = false; };
  }, [lat, lng]);

  const ready = state === 'ready';
  return (
    <figure className={`photo has-img place-hero${ready ? ' rv-ready' : ''}`}>
      {photo ? <img src={photo.src} alt="" /> : <span>{isRoute ? '코스 대표 지점 사진 준비 중' : '장소 사진 준비 중'}</span>}
      <div ref={el} className="roadview-view" aria-label="카카오 로드뷰" />
      <figcaption>
        {ready
          ? <span>카카오 로드뷰 · 주변 실제 모습 · 끌어서 둘러보기</span>
          : photo && <a href={photo.page} target="_blank" rel="noopener noreferrer">{isRoute ? '자전거 코스' : '종목'} 대표 사진 · {photo.by} · {photo.license}</a>}
      </figcaption>
    </figure>
  );
}
