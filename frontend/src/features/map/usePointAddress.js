import { useEffect, useState } from 'react';

export default function usePointAddress(point, ready) {
  const lat = point?.lat;
  const lng = point?.lng;
  const key = Number.isFinite(lat) && Number.isFinite(lng) ? lat + ':' + lng : null;
  const [address, setAddress] = useState(null);

  useEffect(() => {
    if (!ready || key === null) return;

    const services = window.kakao?.maps?.services;
    if (!services?.Geocoder) {
      setAddress({ key, text: '주소 검색 기능을 불러오지 못했어요.' });
      return;
    }

    let alive = true;
    const geocoder = new services.Geocoder();
    geocoder.coord2Address(lng, lat, (result, status) => {
      if (!alive) return;

      let text = '주소를 조회하지 못했어요.';
      if (status === services.Status.OK) {
        const row = result?.[0];
        const parcel = row?.address?.address_name;
        text = row?.road_address?.address_name
          || (parcel ? parcel + ' (지번)' : '주소 정보가 없는 위치예요.');
      } else if (status === services.Status.ZERO_RESULT) {
        text = '주소 정보가 없는 위치예요.';
      }
      setAddress({ key, text });
    });

    return () => { alive = false; };
  }, [lat, lng, key, ready]);

  if (key === null) return '';
  return address?.key === key ? address.text : '주소 확인 중…';
}
