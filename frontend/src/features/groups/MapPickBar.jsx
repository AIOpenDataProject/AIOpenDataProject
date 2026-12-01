import { fmtM, nearestPlace } from './logic.js';
import usePointAddress from '../map/usePointAddress.js';

// 지도에서 모임 위치를 고르는 동안 지도 위에 뜨는 안내(위)와 확인 카드(아래)
// mode="drop": 평소 지도에서 빈 곳을 눌렀을 때. 위 안내 없이 '여기서 모임 만들기' 카드만 띄운다.
export default function MapPickBar({ point, places, onConfirm, onCancel, ready, showAddress, mode = 'pick' }) {
  const drop = mode === 'drop';
  const near = point && nearestPlace(places, point);
  const address = usePointAddress(showAddress ? point : null, ready);
  return <>
    {!drop && <div className="pick-guide" role="status">
      <b>지도에서 모임 위치를 눌러 주세요</b>
      <span>빈 곳을 누르면 그 지점, 시설 아이콘을 누르면 그 시설로 정해져요.</span>
    </div>}
    <div className={`pick-card${drop ? ' drop' : ''}`}>
      {point ? (
        <div className="pick-info">
          <b>{drop ? '선택한 위치' : '이 위치에서 모여요'}</b>
          <span>{near ? `가장 가까운 시설: ${near.place.name} (${fmtM(near.meters)})` : '근처에 등록된 시설이 없어요'}</span>
          {showAddress
            ? <span aria-live="polite">{address}</span>
            : <span className="mono">{point.lat.toFixed(5)}, {point.lng.toFixed(5)}</span>}
        </div>
      ) : <p className="pick-info"><span>아직 고른 위치가 없어요. 지도를 움직여 원하는 곳을 눌러 주세요.</span></p>}
      <div className="pick-actions">
        <button type="button" className="btn-ghost" onClick={onCancel}>{drop ? '닫기' : '취소'}</button>
        <button type="button" className="btn-primary" disabled={!point} onClick={onConfirm}>{drop ? '여기서 모임 만들기' : '이 위치로 정하기'}</button>
      </div>
    </div>
  </>;
}
