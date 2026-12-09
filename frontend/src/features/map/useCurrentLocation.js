import { useEffect, useRef, useState } from 'react';
import { DOCHEONG } from '../../lib/logic.js';
import { validPoint } from './logic.js';

export function getCurrentPoint(geolocation) {
  return new Promise((resolve, reject) => {
    if (!geolocation?.getCurrentPosition) { reject(new Error('이 브라우저에서는 현재 위치를 사용할 수 없어요.')); return; }
    geolocation.getCurrentPosition((position) => {
      const point = { lat: position.coords.latitude, lng: position.coords.longitude, label: '현재 위치' };
      validPoint(point) ? resolve(point) : reject(new Error('올바른 위치 정보를 받지 못했어요.'));
    }, (error) => reject(new Error(error?.code === 1 ? '위치 권한이 허용되지 않았어요.' : error?.code === 3 ? '현재 위치 확인 시간이 초과됐어요.' : '현재 위치를 가져오지 못했어요.')),
    // 정밀 위치(GPS)는 PC에서 몇 초씩 걸려서 끈다. 운동시설 거리 계산에는 수백 m 오차여도 괜찮다.
    // '내 위치'를 누르면 옮긴 위치가 바로 반영돼야 해서 예전 위치는 다시 쓰지 않는다(maximumAge 0).
    { enableHighAccuracy: false, timeout: 5000, maximumAge: 0 });
  });
}
export default function useCurrentLocation({ viewer, base, onLocation }) {
  const [pending, setPending] = useState(null);
  const serial = useRef(0), owner = useRef(viewer), alive = useRef(true);
  owner.current = viewer;
  useEffect(() => { alive.current = true; return () => { alive.current = false; serial.current += 1; }; }, []);
  useEffect(() => { serial.current += 1; setPending(null); }, [viewer]);
  const request = async () => {
    if (!viewer || pending?.owner === viewer) return;
    const version = ++serial.current, uid = viewer;
    setPending({ owner: uid });
    try {
      const point = await getCurrentPoint(navigator.geolocation);
      if (alive.current && serial.current === version && owner.current === uid) onLocation(point, '현재 위치의 날씨와 거리로 추천을 갱신했어요.');
    } catch (error) {
      if (alive.current && serial.current === version && owner.current === uid) {
        const fallback = validPoint(base) ? { ...base, label: base.label === '현재 위치' ? '마지막 확인 위치' : base.label } : { ...DOCHEONG };
        onLocation(fallback, error.message + ' ' + fallback.label + ' 기준으로 조회해요.');
      }
    } finally { if (alive.current && serial.current === version && owner.current === uid) setPending(null); }
  };
  return { request, loading: pending?.owner === viewer };
}
