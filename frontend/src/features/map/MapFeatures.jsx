import { useEffect, useRef, useState } from 'react';
import Modal from '../../components/Modal.jsx';
import Icon, { ICON } from '../../components/Icon.jsx';
import * as mapApi from '../../lib/kakao.js';
import { drawLayer } from './mapLayers.js';
import { validPoint } from './logic.js';

function Editor({ point, onSave, onClose }) {
  const [name, setName] = useState(point.name || ''), [memo, setMemo] = useState(point.memo || ''), [error, setError] = useState('');
  const submit = (e) => { e.preventDefault(); setError(onSave({ ...point, name, memo })); };
  return <Modal title={point.id ? '저장한 위치 수정' : '위치 저장'} className="map-feature-dialog" onClose={onClose}>
    <form className="map-pin-form" onSubmit={submit}>
      <p className="map-feature-note">이 브라우저에 저장돼요. 같은 브라우저에서도 사용자별로 구분해요.</p>
      <label>이름<input required autoFocus maxLength={50} value={name} onChange={(e) => setName(e.target.value)} placeholder="예: 공원 입구, 주차한 곳" /></label>
      <label>메모<textarea maxLength={200} value={memo} onChange={(e) => setMemo(e.target.value)} placeholder="위치를 기억할 메모 (선택)" /></label>
      <p className="map-feature-note">{point.lat.toFixed(5)}, {point.lng.toFixed(5)}</p>
      {error && <p role="alert" className="map-feature-error">{error}</p>}
      <button type="submit" className="btn-primary">저장하기</button>
    </form>
  </Modal>;
}

export default function MapFeatures({ tools, viewer, visible, ready, picking, point, onClearPoint, onCreateGroup, onActivate, base, weather, locating, showResearch, sheetHeight, wide }) {
  const { pins, panel } = tools;
  const [confirmDelete, setConfirmDelete] = useState(false);
  const listPress = useRef(null);
  const listPointerUp = (event) => {
    const start = listPress.current; listPress.current = null;
    if (start?.id === event.pointerId && Math.hypot(event.clientX - start.x, event.clientY - start.y) < 10 && Date.now() - start.time < 500) {
      // 지도 드래그 직후 일부 모바일 브라우저는 click을 생략한다. 짧은 포인터 입력도 지원한다.
      setTimeout(tools.openList, 0);
    }
  };
  useEffect(() => { setConfirmDelete(false); }, [panel?.kind, panel?.point?.id, viewer]);
  useEffect(() => {
    if (!ready || !visible || picking) return undefined;
    return drawLayer(pins, (pin) => { onActivate(); tools.select(pin); });
  }, [ready, visible, picking, pins]); // eslint-disable-line react-hooks/exhaustive-deps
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
  const bottom = wide ? 24 : sheetHeight + 86;
  return <>
    <div className="map-feature-toolbar" style={{ top: showResearch ? 166 : 118 }}>
      <span title={base.label}>{locating ? '현재 위치 확인 중…' : base.label + ' 날씨 기준'}{!locating && weather && !weather.available && ' · 예보 없음'}</span>
      <button type="button" onPointerDown={(event) => { if (event.button === 0) listPress.current = { id: event.pointerId, x: event.clientX, y: event.clientY, time: Date.now() }; }}
        onPointerCancel={() => { listPress.current = null; }} onPointerUp={listPointerUp}
        onClick={(event) => { if (event.detail === 0) tools.openList(); }}>저장한 위치 {pins.length}</button>
    </div>
    {point && !panel && <section className="map-feature-card map-point-card" style={{ bottom }} aria-label="선택한 위치">
      <div className="map-feature-card-head"><b>선택한 위치</b><button type="button" className="icon-btn" aria-label="선택한 위치 닫기" onClick={onClearPoint}><Icon path={ICON.close} /></button></div>
      <p className="map-feature-note">{point.lat.toFixed(5)}, {point.lng.toFixed(5)}</p>
      <div className="map-feature-actions"><button type="button" className="btn-ghost" onClick={() => tools.edit(point)}>위치 저장</button>
        <button type="button" className="btn-primary" onClick={onCreateGroup}>여기서 모임 만들기</button></div>
    </section>}
    {panel?.kind === 'list' && <Modal title="저장한 위치" className="map-feature-dialog" onClose={tools.close}>
      <p className="map-feature-note">이 브라우저에 저장한 나의 위치예요.</p>
      {!pins.length && <p className="map-feature-empty">저장한 위치가 없어요. 지도 빈 곳을 누른 뒤 위치를 저장해 보세요.</p>}
      <div className="map-pin-list">{pins.map((pin) => <button type="button" key={pin.id} onClick={() => showPin(pin)}><b>{pin.name}</b><span>{pin.memo || pin.lat.toFixed(5) + ', ' + pin.lng.toFixed(5)}</span></button>)}</div>
    </Modal>}
    {panel?.kind === 'edit' && <Editor key={panel.point.id || panel.point.lat + ':' + panel.point.lng} point={panel.point} onSave={(value) => { const err = tools.save(value); if (!err) onClearPoint(); return err; }} onClose={tools.close} />}
    {panel?.kind === 'saved' && <section className="map-feature-card" style={{ bottom }} aria-label="저장한 위치 정보">
      <div className="map-feature-card-head"><b>{panel.point.name}</b><button type="button" className="icon-btn" aria-label="저장한 위치 정보 닫기" onClick={tools.close}><Icon path={ICON.close} /></button></div>
      {panel.point.memo && <p className="map-feature-note">{panel.point.memo}</p>}
      {confirmDelete ? <div className="map-feature-actions"><button type="button" className="btn-ghost" onClick={() => setConfirmDelete(false)}>유지하기</button><button type="button" className="btn-primary" onClick={() => tools.remove(panel.point.id)}>삭제 확인</button></div>
        : <div className="map-feature-actions"><button type="button" className="btn-ghost" onClick={() => tools.edit(panel.point)}>수정</button><button type="button" className="btn-ghost" onClick={() => setConfirmDelete(true)}>삭제</button></div>}
    </section>}
    {request && <section className="map-feature-card map-amenity-card" style={{ bottom: wide ? 24 : 116 }} aria-label="주변 편의시설 지도">
      <div className="map-feature-card-head"><b>{request.place.name} 주변</b><button type="button" className="icon-btn" aria-label="편의시설 표시 닫기" onClick={tools.close}><Icon path={ICON.close} /></button></div>
      <div className="map-feature-actions">{['parking', 'toilet'].map((kind) => <button type="button" key={kind} aria-pressed={request.kind === kind} disabled={!request[kind].length}
        className={request.kind === kind ? 'btn-primary' : 'btn-ghost'} onClick={() => tools.changeAmenity(kind)}>{kind === 'parking' ? '주차장' : '화장실'} {request[kind].length}</button>)}</div>
      <p className="map-feature-note">{panel.selected ? panel.selected.name + (panel.selected.distance === null ? '' : ' · ' + panel.selected.distance + 'm') : '지도에 표시된 P·WC 마커를 누르면 이름과 거리를 확인할 수 있어요.'}</p>
    </section>}
  </>;
}
