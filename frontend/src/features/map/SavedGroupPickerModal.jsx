// 장소 저장 시 그룹(폴더)을 선택하거나 새 그룹을 바로 만드는 모달.
import { useState } from 'react';
import Modal from '../../components/Modal.jsx';

export default function SavedGroupPickerModal({
  title = '어느 그룹에 저장할까요?',
  placeName = '',
  groups,
  initialGroupId,
  onCreateGroup,
  onConfirm,
  onClose,
}) {
  const [selected, setSelected] = useState(initialGroupId || groups[0]?.id || 'fav');
  const [adding, setAdding] = useState(false);
  const [newName, setNewName] = useState('');

  const addNow = () => {
    const created = onCreateGroup(newName);
    if (!created) return;
    setSelected(created.id);
    setNewName('');
    setAdding(false);
  };

  return (
    <Modal
      title={title}
      onClose={onClose}
      className="cl-modal"
      foot={
        <div className="modal-foot cl-foot-split">
          <button type="button" className="btn-ghost" onClick={onClose}>취소</button>
          <button type="button" className="btn-primary" onClick={() => onConfirm(selected)}>
            이 그룹에 저장
          </button>
        </div>
      }
    >
      <div className="cl-form">
        {placeName && <p className="gm-note" style={{ margin: 0 }}><b>{placeName}</b> 위치를 저장할 그룹을 골라 주세요.</p>}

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
    </Modal>
  );
}
