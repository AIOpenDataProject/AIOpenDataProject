import { useEffect, useState } from 'react';
import Icon, { ICON } from '../../components/Icon.jsx';

export default function PinPreview({
  point, title, image, bottom, ready, onClose, children, className = '', icon = null,
}) {
  const { lat, lng } = point;
  const key = lat + ':' + lng;
  const [address, setAddress] = useState({ key: null, text: '', resolved: '' });

  useEffect(() => {
    if (!ready) return;

    const services = window.kakao?.maps?.services;
    if (!services?.Geocoder) {
      setAddress({
        key,
        text: '주소 검색 기능을 불러오지 못했어요.',
        resolved: '',
      });
      return;
    }

    let alive = true;
    const geocoder = new services.Geocoder();

    // 경도, 위도 순서입니다.
    geocoder.coord2Address(lng, lat, (result, status) => {
      if (!alive) return;

      let text = '주소를 조회하지 못했어요.';
      let resolved = '';

      if (status === services.Status.OK) {
        const row = result?.[0];
        const road = row?.road_address?.address_name || '';
        const jibun = row?.address?.address_name || '';
        resolved = road || jibun;
        text = road
          || (jibun
            ? jibun + ' (지번)'
            : '주소 정보가 없는 위치예요.');
      } else if (status === services.Status.ZERO_RESULT) {
        text = '주소 정보가 없는 위치예요.';
      }

      setAddress({ key, text, resolved });
    });

    return () => { alive = false; };
  }, [lat, lng, key, ready]);

  const text = address.key === key
    ? address.text
    : '주소 확인 중…';
  const resolved = address.key === key ? address.resolved : '';

  return (
    <section
      className={`preview map-pin-preview${className ? ` ${className}` : ''}`}
      style={{ bottom }}
      aria-label={title}
    >
      <div className="preview-head">
        {image && <img className="preview-thumb" src={image} alt="" width="48" height="48" decoding="async" />}
        <div className="row-main">
          <div className="row-name" style={{ fontSize: 16 }}>
            {icon}{title}
          </div>
          <div className="row-summary" aria-live="polite">
            {text}
          </div>
          {point.memo && (
            <div className="row-summary">{point.memo}</div>
          )}
        </div>

        <button
          type="button"
          className="preview-close"
          aria-label="위치 정보 닫기"
          onClick={onClose}
        >
          <Icon path={ICON.close} size={20} />
        </button>
      </div>

      <div className="preview-actions">
        {typeof children === 'function' ? children(resolved) : children}
      </div>
    </section>
  );
}