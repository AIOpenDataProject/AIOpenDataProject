import PinPreview from './PinPreview.jsx';
import { useEffect, useState } from 'react';
import Modal from '../../components/Modal.jsx';
import Icon, { ICON } from '../../components/Icon.jsx';
import * as mapApi from '../../lib/kakao.js';
import { drawLayer } from './mapLayers.js';
import { validPoint } from './logic.js';
import { SAVED_ICONS, SavedIconGlyph } from './savedGroups.js';

function Editor({ point, onSave, onClose, member, savedGroups }) {
  const pinKey = `pin:${Number(point.lat).toFixed(5)},${Number(point.lng).toFixed(5)}`;
  const [name, setName] = useState(point.name || ''), [memo, setMemo] = useState(point.memo || ''), [error, setError] = useState('');
  const [groupId, setGroupId] = useState(() => (savedGroups ? savedGroups.groupOf(pinKey) : 'fav'));
  const [iconId, setIconId] = useState(() => (savedGroups ? savedGroups.iconOf(pinKey) : 'star'));
  const [addingGrp, setAddingGrp] = useState(false);
  const [newGrp, setNewGrp] = useState('');
  const [busy, setBusy] = useState(false);
  const addGroup = () => {
    const created = savedGroups?.createGroup(newGrp);
    if (!created) return;
    setGroupId(created.id);
    setNewGrp('');
    setAddingGrp(false);
  };
  const submit = async (e) => {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    try {
      const err = await onSave({ ...point, name, memo });
      if (!err && savedGroups) savedGroups.assignItem(pinKey, groupId, iconId);
      setError(err);
    } finally { setBusy(false); }
  };
  return <Modal title={point.id ? '저장한 위치 수정' : '위치 저장'} className="map-feature-dialog" onClose={onClose}>
    <form className="map-pin-form" onSubmit={submit}>
      <p className="map-feature-note">{member ? '회원 계정에 저장돼 다른 기기에서도 볼 수 있어요.' : '둘러보기 중에는 이 브라우저에만 저장돼요.'}</p>
      <label>이름<input required autoFocus maxLength={50} value={name} onChange={(e) => setName(e.target.value)} placeholder="예: 공원 입구, 주차한 곳" /></label>
      <label>메모<textarea maxLength={200} value={memo} onChange={(e) => setMemo(e.target.value)} placeholder="위치를 기억할 메모 (선택)" /></label>
      {savedGroups && (
        <>
          <div className="cl-field">
            <span>저장 그룹</span>
            <div className="cl-chip-wrap">
              {savedGroups.groups.map((g) => (
                <button key={g.id} type="button" className={`cl-pill${groupId === g.id ? ' on' : ''}`} onClick={() => setGroupId(g.id)}>{g.name}</button>
              ))}
              <button type="button" className="cl-pill" onClick={() => setAddingGrp((v) => !v)}>+ 새 그룹</button>
            </div>
            {addingGrp && (
              <div className="sg-new-row">
                <input className="cl-input" value={newGrp} maxLength={20} placeholder="새 그룹 이름" onChange={(e) => setNewGrp(e.target.value)} />
                <button type="button" className="btn-primary sg-add-btn" disabled={!newGrp.trim()} onClick={addGroup}>추가</button>
              </div>
            )}
          </div>
          <div className="cl-field">
            <span>지도 아이콘</span>
            <div className="sg-icon-grid">
              {SAVED_ICONS.map((ic) => (
                <button key={ic.id} type="button" className={`sg-icon-opt${iconId === ic.id ? ' on' : ''}`} onClick={() => setIconId(ic.id)}>
                  <span className="sg-icon-disc">
                    <SavedIconGlyph id={ic.id} size={17} color={iconId === ic.id ? '#ffffff' : '#009b95'} />
                  </span>
                  <small>{ic.label}</small>
                </button>
              ))}
            </div>
          </div>
        </>
      )}
      <p className="map-feature-note">{point.lat.toFixed(5)}, {point.lng.toFixed(5)}</p>
      {error && <p role="alert" className="map-feature-error">{error}</p>}
      <button type="submit" className="btn-primary" disabled={busy}>{busy ? '저장 중…' : '저장하기'}</button>
    </form>
  </Modal>;
}

export default function MapFeatures({ tools, savedGroups, viewer, visible, ready, picking, point, onClearPoint, onCreateGroup, onActivate, base, weather, locating, showResearch, sheetHeight, wide }) {
  const { pins, panel } = tools;
  const [confirmDelete, setConfirmDelete] = useState(false);
  useEffect(() => { setConfirmDelete(false); }, [panel?.kind, panel?.point?.id, viewer]);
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
    bottom={bottom}
    ready={ready}
    onClose={onClearPoint}
  >
    <button
      type="button"
      className="btn-ghost"
      onClick={() => tools.edit(point)}
    >
      위치 저장
    </button>
    <button
      type="button"
      className="btn-primary"
      onClick={onCreateGroup}
    >
      여기서 모임 만들기
    </button>
  </PinPreview>
)}
    {panel?.kind === 'list' && <Modal title="저장한 위치" className="map-feature-dialog" onClose={tools.close}>
      <p className="map-feature-note">{tools.member ? '회원 계정에 저장한 나의 위치예요.' : '이 브라우저에 저장한 나의 위치예요.'}</p>
      {!pins.length && <p className="map-feature-empty">지도 빈 곳을 한 번 누른 뒤 위치를 저장해 보세요.</p>}
      <div className="map-pin-list">{pins.map((pin) => <button type="button" key={pin.id} onClick={() => showPin(pin)}><b>{pin.name}</b><span>{pin.memo || pin.lat.toFixed(5) + ', ' + pin.lng.toFixed(5)}</span></button>)}</div>
    </Modal>}
    {panel?.kind === 'edit' && <Editor key={panel.point.id || panel.point.lat + ':' + panel.point.lng} point={panel.point} member={tools.member} savedGroups={savedGroups} onSave={async (value) => { const err = await tools.save(value); if (!err) onClearPoint(); return err; }} onClose={tools.close} />}
    {panel?.kind === 'saved' && (
  <PinPreview
    point={panel.point}
    title={panel.point.name}
    bottom={bottom}
    ready={ready}
    onClose={tools.close}
  >
    {confirmDelete ? <>
      <button
        type="button"
        className="btn-ghost"
        onClick={() => setConfirmDelete(false)}
      >
        유지하기
      </button>
      <button
        type="button"
        className="btn-primary"
        onClick={() => tools.remove(panel.point.id)}
      >
        삭제 확인
      </button>
    </> : <>
      <button
        type="button"
        className="btn-ghost"
        onClick={() => tools.edit(panel.point)}
      >
        수정
      </button>
      <button
        type="button"
        className="btn-ghost"
        onClick={() => setConfirmDelete(true)}
      >
        삭제
      </button>
    </>}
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
