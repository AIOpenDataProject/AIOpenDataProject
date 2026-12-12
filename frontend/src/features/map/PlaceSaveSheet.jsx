// 지도에서 고른 위치를 '장소'로 저장하는 시트.
// 휴대폰: 아래에서 올라오는 바텀시트 / PC: 가운데 모달 (Modal 이 화면 크기에 맞춰 바꾼다).
// 저장·그룹 만들기·아이콘 고르기·브라우저 저장은 기존 로직(onSave, savedGroups)을 그대로 쓴다.
import { useEffect, useState } from 'react';
import Modal from '../../components/Modal.jsx';
import { SAVED_ICONS, SavedIconGlyph } from './savedGroups.js';
import { compressPinPhoto } from './pinPhoto.js';
import './placeSave.css';

const line = (children, size = 16) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{children}</svg>
);
const INFO = line(<><circle cx="12" cy="12" r="9" /><path d="M12 11v5M12 7.6v.4" /></>, 15);
const PIN = line(<><path d="M12 21s-7-6.2-7-11.5A7 7 0 0 1 19 9.5C19 14.8 12 21 12 21z" /><circle cx="12" cy="9.5" r="2.5" /></>);
const CHECK = line(<path d="m5 12.5 4.5 4.5L19 7.5" />, 14);
const CAMERA = line(<><path d="M4 8.5A2.5 2.5 0 0 1 6.5 6h2l1.4-2h4.2l1.4 2h2A2.5 2.5 0 0 1 20 8.5v9A2.5 2.5 0 0 1 17.5 20h-11A2.5 2.5 0 0 1 4 17.5v-9z" /><circle cx="12" cy="13" r="3.2" /></>, 22);

// 고른 위치의 주소(도로명 우선). 카카오 지도 주소 검색을 못 쓰면 빈 값.
function useAddress(lat, lng) {
  const [found, setFound] = useState({ key: '', text: '' });
  const key = `${lat}:${lng}`;
  useEffect(() => {
    const services = window.kakao?.maps?.services;
    if (!services?.Geocoder || !Number.isFinite(lat) || !Number.isFinite(lng)) return undefined;
    let alive = true;
    new services.Geocoder().coord2Address(lng, lat, (result, status) => {
      if (!alive) return;
      const row = status === services.Status.OK ? result?.[0] : null;
      setFound({ key, text: row?.road_address?.address_name || row?.address?.address_name || '' });
    });
    return () => { alive = false; };
  }, [lat, lng, key]);
  return found.key === key ? found.text : '';
}

export default function PlaceSaveSheet({ point, onSave, onDelete, onClose, member, savedGroups }) {
  const pinKey = `pin:${Number(point.lat).toFixed(5)},${Number(point.lng).toFixed(5)}`;
  const [name, setName] = useState(point.name || '');
  const [memo, setMemo] = useState(point.memo || '');
  const [photo, setPhoto] = useState(point.photo || '');
  const [photoBusy, setPhotoBusy] = useState(false);
  const [error, setError] = useState('');
  const [groupId, setGroupId] = useState(() => (savedGroups ? savedGroups.groupOf(pinKey) : 'fav'));
  const [iconId, setIconId] = useState(() => (savedGroups ? savedGroups.iconOf(pinKey) : 'star'));
  const [addingGrp, setAddingGrp] = useState(false);
  const [newGrp, setNewGrp] = useState('');
  const [busy, setBusy] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const address = useAddress(point.lat, point.lng);
  const canSave = name.trim().length > 0 && !busy && !photoBusy;

  const handlePhotoChange = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setPhotoBusy(true);
    setError('');
    try {
      const dataUrl = await compressPinPhoto(file);
      setPhoto(dataUrl);
    } catch {
      setError('사진을 불러오지 못했어요.');
    } finally {
      setPhotoBusy(false);
    }
  };

  const addGroup = () => {
    const created = savedGroups?.createGroup(newGrp);
    if (!created) return;
    setGroupId(created.id);
    setNewGrp('');
    setAddingGrp(false);
  };
  const submit = async (e) => {
    e?.preventDefault();
    if (!canSave) return;
    setBusy(true);
    try {
      const err = await onSave({ ...point, name: name.trim(), memo, photo });
      if (!err && savedGroups) savedGroups.assignItem(pinKey, groupId, iconId);
      setError(err);
    } finally { setBusy(false); }
  };
  const handleDelete = async () => {
    if (!onDelete || busy) return;
    setBusy(true);
    try {
      const ok = await onDelete();
      if (ok !== false) savedGroups?.removeItem?.(pinKey);
    } finally { setBusy(false); }
  };

  return (
    <Modal
      title={point.id ? '저장한 장소 수정' : '장소 저장'}
      className="mp-save"
      onClose={onClose}
      foot={(
        <div className="mp-foot">
          {error && <p role="alert" className="mp-error">{error}</p>}
          <button type="submit" form="mp-save-form" className="mp-submit" disabled={!canSave}>
            {busy ? '저장 중…' : point.id ? '수정 내용 저장' : '장소 저장하기'}
          </button>
          {point.id && onDelete && (
            confirmDelete ? (
              <div className="mp-del-confirm" role="group" aria-label="저장 장소 삭제 확인">
                <span>이 장소를 삭제할까요?</span>
                <div className="mp-del-actions">
                  <button type="button" className="mp-del-cancel" disabled={busy} onClick={() => setConfirmDelete(false)}>취소</button>
                  <button type="button" className="mp-del-go" disabled={busy} onClick={handleDelete}>삭제</button>
                </div>
              </div>
            ) : (
              <button type="button" className="mp-del-link" disabled={busy} onClick={() => setConfirmDelete(true)}>
                이 장소 삭제
              </button>
            )
          )}
        </div>
      )}
    >
      <form id="mp-save-form" className="mp-form" onSubmit={submit}>
        <p className="mp-note">{INFO}{member ? '회원 계정에 저장돼 다른 기기에서도 볼 수 있어요.' : '체험 모드에서는 이 기기에만 저장돼요.'}</p>

        <label className="mp-field">
          <span className="mp-label">장소 이름</span>
          <input className="mp-input" autoFocus maxLength={50} value={name} onChange={(e) => setName(e.target.value)} placeholder="예: 우리 동네 운동장" />
        </label>

        <label className="mp-field">
          <span className="mp-label">메모 <em>선택</em></span>
          <textarea className="mp-input mp-memo" rows={2} maxLength={200} value={memo} onChange={(e) => setMemo(e.target.value)} placeholder="기억하고 싶은 내용을 남겨보세요." />
        </label>

        <div className="mp-field">
          <span className="mp-label">사진 <em>선택</em></span>
          <div className="mp-photo-picker">
            <div className="mp-photo-preview">
              {photo ? <img src={photo} alt="장소 사진 미리보기" width="64" height="64" decoding="async" /> : CAMERA}
            </div>
            <div className="mp-photo-btns">
              <label className={`mp-photo-btn${busy || photoBusy ? ' is-disabled' : ''}`}>
                {photoBusy ? '처리 중…' : photo ? '사진 바꾸기' : '사진 추가'}
                <input
                  type="file"
                  accept="image/*"
                  hidden
                  disabled={busy || photoBusy}
                  onChange={handlePhotoChange}
                />
              </label>
              {photo && (
                <button
                  type="button"
                  className="mp-photo-btn ghost"
                  disabled={busy || photoBusy}
                  onClick={() => setPhoto('')}
                >
                  지우기
                </button>
              )}
            </div>
          </div>
        </div>

        {savedGroups && <>
          <div className="mp-field">
            <span className="mp-label">저장 그룹</span>
            <div className="mp-chips">
              {savedGroups.groups.map((g) => (
                <button key={g.id} type="button" className={`mp-chip${groupId === g.id ? ' on' : ''}`} aria-pressed={groupId === g.id} onClick={() => setGroupId(g.id)}>
                  {groupId === g.id && CHECK}{g.name}
                </button>
              ))}
              {!addingGrp && <button type="button" className="mp-chip ghost" onClick={() => setAddingGrp(true)}>+ 새 그룹</button>}
            </div>
            {/* 새 그룹: 창을 다시 열지 않고 이 자리에서 펼친다 */}
            {addingGrp && (
              <div className="mp-newgrp">
                <input className="mp-input" autoFocus value={newGrp} maxLength={20} placeholder="새 그룹 이름" onChange={(e) => setNewGrp(e.target.value)}
                  onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); addGroup(); } if (e.key === 'Escape') { e.stopPropagation(); setAddingGrp(false); } }} />
                <button type="button" className="mp-mini" disabled={!newGrp.trim()} onClick={addGroup}>추가</button>
                <button type="button" className="mp-mini ghost" onClick={() => { setAddingGrp(false); setNewGrp(''); }}>취소</button>
              </div>
            )}
          </div>

          <div className="mp-field">
            <span className="mp-label">지도 아이콘</span>
            <div className="mp-icons" role="radiogroup" aria-label="지도 아이콘">
              {SAVED_ICONS.map((ic) => (
                <button key={ic.id} type="button" role="radio" aria-checked={iconId === ic.id} className={`mp-icon${iconId === ic.id ? ' on' : ''}`} aria-label={ic.label} title={ic.label} onClick={() => setIconId(ic.id)}>
                  <span className="mp-disc"><SavedIconGlyph id={ic.id} size={18} color={iconId === ic.id ? '#ffffff' : '#5b6470'} /></span>
                </button>
              ))}
            </div>
          </div>
        </>}

        <div className="mp-where">
          {PIN}
          <span className="mp-where-main">{address || '선택한 지도 위치'}</span>
        </div>
      </form>
    </Modal>
  );
}
