// 장소 저장 시 그룹(폴더) + 아이콘을 선택하거나 새 그룹을 바로 만드는 모달.
import { useState } from 'react';
import Modal from '../../components/Modal.jsx';
import { SAVED_ICONS, SavedIconGlyph } from './savedGroups.js';

export default function SavedGroupPickerModal({
  title = '어느 그룹에 저장할까요?',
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
      className="cl-modal"
      foot={
        <div className="modal-foot cl-foot-split">
          <button type="button" className="btn-ghost" onClick={onClose}>취소</button>
          <button type="button" className="btn-primary" onClick={() => onConfirm(selected, iconId)}>
            {iconOnly ? '아이콘 적용' : '이 그룹에 저장'}
          </button>
        </div>
      }
    >
      <div className="cl-form">
        {placeName && (
          <p className="gm-note" style={{ margin: 0 }}>
            <b>{placeName}</b> {iconOnly ? '표시 아이콘을 골라 주세요.' : '저장할 그룹과 아이콘을 골라 주세요.'}
          </p>
        )}

        {!iconOnly && (
          <div className="cl-field">
            <span>저장 그룹</span>
            <div className="cl-chip-wrap">
              {groups.map((g) => (
                <button
                  key={g.id}
                  type="button"
                  className={`cl-pill${selected === g.id ? ' on' : ''}`}
                  onClick={() => setSelected(g.id)}
                >
                  {g.name}
                </button>
              ))}
              <button
                type="button"
                className="cl-pill"
                onClick={() => setAdding((v) => !v)}
              >
                + 새 그룹 만들기
              </button>
            </div>
            {adding && (
              <div className="sg-new-row">
                <input
                  className="cl-input"
                  value={newName}
                  maxLength={20}
                  autoFocus
                  placeholder="새 그룹 이름 (예: 주말 러닝 코스)"
                  onChange={(e) => setNewName(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      addNow();
                    }
                  }}
                />
                <button type="button" className="btn-primary sg-add-btn" disabled={!newName.trim()} onClick={addNow}>
                  추가
                </button>
              </div>
            )}
          </div>
        )}

        <div className="cl-field">
          <span>표시 아이콘</span>
          <div className="sg-icon-grid">
            {SAVED_ICONS.map((ic) => (
              <button
                key={ic.id}
                type="button"
                className={`sg-icon-opt${iconId === ic.id ? ' on' : ''}`}
                onClick={() => setIconId(ic.id)}
              >
                <span className="sg-icon-disc">
                  <SavedIconGlyph id={ic.id} size={18} color={iconId === ic.id ? '#ffffff' : '#009b95'} />
                </span>
                <small>{ic.label}</small>
              </button>
            ))}
          </div>
        </div>
      </div>
    </Modal>
  );
}
