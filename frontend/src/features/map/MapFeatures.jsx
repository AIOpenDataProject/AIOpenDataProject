import PinPreview from './PinPreview.jsx';
import { useEffect } from 'react';
import Modal from '../../components/Modal.jsx';
import Icon, { ICON } from '../../components/Icon.jsx';
import * as mapApi from '../../lib/kakao.js';
import { drawLayer } from './mapLayers.js';
import { validPoint } from './logic.js';
import PlaceSaveSheet from './PlaceSaveSheet.jsx';

export default function MapFeatures({ tools, savedGroups, viewer, visible, ready, picking, point, onClearPoint, onCreateGroup, onActivate, base, weather, locating, showResearch, sheetHeight, wide }) {
  const { pins, panel } = tools;
  const pinsWithIcons = pins.map((p) => {
    const pk = `pin:${Number(p.lat).toFixed(5)},${Number(p.lng).toFixed(5)}`;
    return { ...p, iconId: savedGroups ? savedGroups.iconOf(pk) : 'star' };
  });
  const iconSig = pinsWithIcons.map((p) => `${p.id}:${p.iconId}`).join('|');
  useEffect(() => {
    if (!ready || !visible || picking) return undefined;
    return drawLayer(pinsWithIcons, (pin) => { onActivate(); tools.select(pin); });
  }, [ready, visible, picking, pins, iconSig]); // eslint-disable-line react-hooks/exhaustive-deps
  const request = panel?.kind === 'amenities' ? panel.request : null;
  useEffect(() => {
    if (!ready || !visible || picking || !request) return undefined;
    const origin = validPoint(request.place) ? [{ ...request.place, id: 'origin', name: request.place.name, kind: 'origin' }] : [];
    return drawLayer([...origin, ...request[request.kind]], tools.selectAmenity, panel.selected?.id);
  }, [ready, visible, picking, request, panel?.selected?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!ready || !visible || picking || !request) return;
    const points = [...request[request.kind], request.place].filter(validPoint);
    mapApi.fitPoints(points, wide ? { top: 180, right: 60, bottom: 200, left: 480 } : { top: 180, right: 35, bottom: 240, left: 35 });
  }, [ready, visible, picking, request, wide]);
  const showPin = (pin) => { onActivate(); tools.select(pin); mapApi.flyTo(pin.lat, pin.lng, 4); };
  if (!visible || picking || !viewer) return null;
  const bottom = wide ? 24 : sheetHeight + 12;
  return <>
    {point && !panel && (
  <PinPreview
    point={point}
    title="선택한 위치"
    className="drop"
    icon={<svg className="drop-preview-ico" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 21.5S5 15 5 10a7 7 0 0 1 14 0c0 5-7 11.5-7 11.5z" /><circle cx="12" cy="10" r="2.5" /></svg>}
    bottom={bottom}
    ready={ready}
    onClose={onClearPoint}
  >
    {(resolvedAddress) => (
      <>
        <button
          type="button"
          className="pin-action-btn"
          onClick={() => tools.edit(point)}
        >
          <Icon path={ICON.save} size={15} stroke="currentColor" />
          <span>장소 저장</span>
        </button>
        <button
          type="button"
          className="pin-action-btn primary"
          onClick={() => onCreateGroup({ ...point, name: resolvedAddress })}
        >
          <Icon path={ICON.group} size={15} stroke="currentColor" />
          <span>모임 만들기</span>
        </button>
      </>
    )}
  </PinPreview>
)}
    {panel?.kind === 'list' && <Modal title="저장한 위치" className="map-feature-dialog" onClose={tools.close}>
      <p className="map-feature-note">{tools.member ? '회원 계정에 저장한 나의 위치예요.' : '이 브라우저에 저장한 나의 위치예요.'}</p>
      {!pins.length && <p className="map-feature-empty">지도를 길게 누르거나(PC는 오른쪽 클릭) 위치를 고른 뒤 저장해 보세요.</p>}
      <div className="map-pin-list">{pins.map((pin) => <button type="button" key={pin.id} onClick={() => showPin(pin)}><b>{pin.name}</b>{pin.memo && <span>{pin.memo}</span>}</button>)}</div>
    </Modal>}
    {panel?.kind === 'edit' && (
      <PlaceSaveSheet
        key={panel.point.id || panel.point.lat + ':' + panel.point.lng}
        point={panel.point}
        member={tools.member}
        savedGroups={savedGroups}
        onSave={async (value) => { const err = await tools.save(value); if (!err) onClearPoint(); return err; }}
        onDelete={panel.point.id ? () => tools.remove(panel.point.id) : undefined}
        onClose={tools.close}
      />
    )}
    {panel?.kind === 'saved' && (
  <PinPreview
    point={panel.point}
    title={panel.point.name}
    image={panel.point.photo}
    bottom={bottom}
    ready={ready}
    onClose={tools.close}
  >
    {(resolvedAddress) => (
      <>
        <button
          type="button"
          className="pin-action-btn"
          onClick={() => tools.edit(panel.point)}
        >
          <Icon path={ICON.edit} size={15} stroke="currentColor" />
          <span>수정</span>
        </button>
        <button
          type="button"
          className="pin-action-btn"
          onClick={() => onCreateGroup({ ...panel.point, name: panel.point.name || resolvedAddress })}
        >
          <Icon path={ICON.group} size={15} stroke="currentColor" />
          <span>모임 만들기</span>
        </button>
      </>
    )}
  </PinPreview>
)}
    {request && <section className="map-feature-card map-amenity-card" style={{ bottom: wide ? 24 : 116 }} aria-label="주변 편의시설 지도">
      <div className="map-feature-card-head"><b>{request.place.name} 주변</b><button type="button" className="icon-btn" aria-label="편의시설 표시 닫기" onClick={tools.close}><Icon path={ICON.close} /></button></div>
      <div className="map-feature-actions">{['parking', 'toilet'].map((kind) => <button type="button" key={kind} aria-pressed={request.kind === kind} disabled={!request[kind].length}
        className={request.kind === kind ? 'btn-primary' : 'btn-ghost'} onClick={() => tools.changeAmenity(kind)}>{kind === 'parking' ? '주차장' : '화장실'} {request[kind].length}</button>)}</div>
      <p className="map-feature-note">{panel.selected ? panel.selected.name + (panel.selected.distance === null ? '' : ' · ' + panel.selected.distance + 'm') : '지도에 표시된 P·WC 마커를 누르면 이름과 거리를 확인할 수 있어요.'}</p>
    </section>}
  </>;
}
