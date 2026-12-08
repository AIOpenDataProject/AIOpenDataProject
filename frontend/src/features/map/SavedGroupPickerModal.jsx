// 운동시설·지도 핀을 저장할 때 그룹 + 지도 아이콘을 고르는 시트 (아이콘만 바꿀 때도 쓴다).
// 지도 '장소 저장' 시트(PlaceSaveSheet)와 같은 모양: 휴대폰은 바텀시트, PC는 가운데 모달.
// 그룹 고르기·새 그룹 만들기·아이콘 고르기 로직은 그대로(onCreateGroup, onConfirm).
import { useState } from 'react';
import Modal from '../../components/Modal.jsx';
import { SAVED_ICONS, SavedIconGlyph } from './savedGroups.js';
import './placeSave.css';

const line = (children, size = 16) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{children}</svg>
);
const PIN = line(<><path d="M12 21s-7-6.2-7-11.5A7 7 0 0 1 19 9.5C19 14.8 12 21 12 21z" /><circle cx="12" cy="9.5" r="2.5" /></>);
const CHECK = line(<path d="m5 12.5 4.5 4.5L19 7.5" />, 14);

export default function SavedGroupPickerModal({
  title = '장소 저장',
  placeName = '',
  groups,
  initialGroupId,
  initialIconId = 'star',
  iconOnly = false,
  onCreateGroup,
  onConfirm,
  onClose,
}) {
  const [selected, setSelected] = useState(initialGroupId || groups[0]?.id || 'fav');
  const [iconId, setIconId] = useState(initialIconId || 'star');
  const [adding, setAdding] = useState(false);
  const [newName, setNewName] = useState('');

  const addNow = () => {
    const created = onCreateGroup?.(newName);
    if (!created) return;
    setSelected(created.id);
    setNewName('');
    setAdding(false);
  };

  return (
    <Modal
      title={iconOnly ? '아이콘 변경' : title}
      onClose={onClose}
      className="mp-save"
      foot={(
        <div className="mp-foot">
          <button type="button" className="mp-submit" onClick={() => onConfirm(selected, iconId)}>
            {iconOnly ? '아이콘 적용' : '장소 저장하기'}
          </button>
        </div>
      )}
    >
      <div className="mp-form">
        {placeName && (
          <div className="mp-where mp-where-top">
            {PIN}
            <span className="mp-where-main">{placeName}</span>
            <span className="mp-where-sub">{iconOnly ? '지도에 표시할 아이콘을 골라 주세요' : '저장할 그룹과 지도 아이콘을 골라 주세요'}</span>
          </div>
        )}

        {!iconOnly && (
          <div className="mp-field">
            <span className="mp-label">저장 그룹</span>
            <div className="mp-chips">
              {groups.map((g) => (
                <button key={g.id} type="button" className={`mp-chip${selected === g.id ? ' on' : ''}`} aria-pressed={selected === g.id} onClick={() => setSelected(g.id)}>
                  {selected === g.id && CHECK}{g.name}
                </button>
              ))}
              {!adding && <button type="button" className="mp-chip ghost" onClick={() => setAdding(true)}>+ 새 그룹</button>}
            </div>
            {adding && (
              <div className="mp-newgrp">
                <input className="mp-input" autoFocus value={newName} maxLength={20} placeholder="새 그룹 이름 (예: 주말 러닝 코스)" onChange={(e) => setNewName(e.target.value)}
                  onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); addNow(); } if (e.key === 'Escape') { e.stopPropagation(); setAdding(false); } }} />
                <button type="button" className="mp-mini" disabled={!newName.trim()} onClick={addNow}>추가</button>
                <button type="button" className="mp-mini ghost" onClick={() => { setAdding(false); setNewName(''); }}>취소</button>
              </div>
            )}
          </div>
        )}

        <div className="mp-field">
          <span className="mp-label">지도 아이콘</span>
          <div className="mp-icons" role="radiogroup" aria-label="지도 아이콘">
            {SAVED_ICONS.map((ic) => (
              <button key={ic.id} type="button" role="radio" aria-checked={iconId === ic.id} className={`mp-icon${iconId === ic.id ? ' on' : ''}`} onClick={() => setIconId(ic.id)}>
                <span className="mp-disc"><SavedIconGlyph id={ic.id} size={18} color={iconId === ic.id ? '#ffffff' : '#5b6470'} /></span>
                <small>{ic.label}</small>
              </button>
            ))}
          </div>
        </div>
      </div>
    </Modal>
  );
}
