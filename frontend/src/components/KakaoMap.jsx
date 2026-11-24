import { useEffect, useRef, useState } from 'react';
import { api } from '../lib/api.js';
import * as kakao from '../lib/kakao.js';
import { sportInfo } from '../lib/sports.js';

// 카카오맵 영역. 지도 자체는 lib/kakao.js 가 다루고, 이 컴포넌트는 데이터가 바뀔 때 알려 준다.
export default function KakaoMap({ base, items, selected, visible, wide, onSelect, onBackgroundClick, onBackgroundLongPress, onMoved, onDragStart, onError, onReady }) {
  const el = useRef(null);
  const [ready, setReady] = useState(false);
  const handlers = useRef({});
  handlers.current = {
    moved: onMoved,
    dragStart: onDragStart,
    select: onSelect,
    backgroundClick: onBackgroundClick,
    backgroundLongPress: onBackgroundLongPress,
  };

  useEffect(() => {
    api.config()
      .then((cfg) => kakao.initMap(el.current, cfg.kakao_js_key, base, handlers))
      .then(() => setReady(true))
      .catch((e) => onError(e.message));
    // 지도는 처음 한 번만 만든다
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!ready) return;
    kakao.setMe(base);
    kakao.flyTo(base.lat, base.lng, 6);
  }, [ready, base]);

  useEffect(() => {
    if (ready) kakao.showMarkers(items, sportInfo, (it) => handlers.current.select(it));
  }, [ready, items]);

  useEffect(() => {
    if (ready) kakao.select(selected, sportInfo);
  }, [ready, selected, items]);

  // 지도 영역 크기가 바뀌면(탭 전환, 화면 폭 변경) 다시 그리기
  useEffect(() => {
    if (ready && visible) setTimeout(kakao.relayout, 30);
  }, [ready, visible, wide]);

  // 기준 위치·마커 설정 이후 App의 대기 중인 지도 이동을 실행하게 한다.
  useEffect(() => {
    if (ready) onReady?.(true);
  }, [ready, onReady]);

  return <div ref={el} className="map" />;
}
