import { amenitiesFrom } from './logic.js';

export default function AmenityActions({ data, place, onShow }) {
  const amenities = amenitiesFrom(data);
  return <div className="map-amenity-actions">
    {['parking', 'toilet'].map((kind) => <button key={kind} type="button" className="btn-ghost" disabled={!amenities[kind].length}
      onClick={() => onShow({ ...amenities, place, kind })}>
      {kind === 'parking' ? '주차장' : '화장실'} 위치 보기{amenities[kind].length ? ' (' + amenities[kind].length + ')' : ''}
    </button>)}
    {data && !amenities.parking.length && !amenities.toilet.length && <p className="note">지도에 표시할 편의시설 좌표가 없어요.</p>}
  </div>;
}
