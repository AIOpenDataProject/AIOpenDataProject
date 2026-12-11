import { useEffect, useState } from 'react';
import { keyOf } from '../lib/logic.js';
import EditableList, { EditToggleButton } from './EditableList.jsx';
import Icon, { ICON } from './Icon.jsx';
import Row from './Row.jsx';

// 저장한 장소·코스 목록. 프로필 탭의 '저장한 장소'에서 쓴다.
// 저장 목록 자체는 App 의 saved(localStorage 'playlist.saved.v3.<사용자>')를 그대로 받는다
// (지도에 저장 마커를 그리는 기능도 같은 saved 를 읽는다).
export function SavedList({
  saved,
  byKey,
  ctx,
  onOpen,
  onToggle,
  onDelete,
  onReorder,
  onGoMap,
  editing = false,
}) {
  const list = saved.map((k) => byKey.get(k)).filter(Boolean);
  const handleDelete = onDelete || onToggle;

  return list.length ? (
    <EditableList
      className="ed-card-list"
      ariaLabel="저장한 장소 목록"
      items={list}
      getKey={keyOf}
      getLabel={(it) => it.name}
      editing={editing}
      onReorder={onReorder}
      onDelete={(it) => handleDelete(keyOf(it))}
      renderItem={(it) => (
        <Row
          it={it}
          mode={ctx.mode}
          weather={ctx.weather}
          onOpen={() => onOpen(keyOf(it))}
          onUnsave={() => handleDelete(keyOf(it))}
        />
      )}
    />
  ) : (
    <div className="empty">
      <div className="empty-icon"><Icon path={ICON.save} size={24} stroke="#4e6c62" /></div>
      아직 저장한 장소가 없어요.<br />지도에서 마음에 드는 곳을 저장해 보세요.<br />
      <button className="btn-primary" style={{ marginTop: 18, padding: '0 22px' }} onClick={onGoMap}>지도에서 찾기</button>
    </div>
  );
}

export default function SavedTab(props) {
  const { saved } = props;
  const [editing, setEditing] = useState(false);
  useEffect(() => { if (!saved.length) setEditing(false); }, [saved.length]);

  return (
    <section className="tab-screen saved">
      <div className="tab-head">
        <div className="saved-head-row">
          <h1>저장</h1>
          {saved.length > 0 && (
            <EditToggleButton editing={editing} onToggle={() => setEditing((v) => !v)} />
          )}
        </div>
        <p>{saved.length ? `${saved.length}개의 장소·코스를 담아두었습니다` : '관심 있는 장소와 코스를 모아둡니다'}</p>
      </div>
      <div className="tab-body no-scrollbar"><SavedList {...props} editing={editing} /></div>
    </section>
  );
}
