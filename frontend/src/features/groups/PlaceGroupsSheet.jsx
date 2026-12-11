import Modal from '../../components/Modal.jsx';
import Icon, { ICON } from '../../components/Icon.jsx';
import GroupCard from './GroupCard.jsx';

// 지도 마커 카드의 모임 버튼을 누르면 아래에서 올라오는 시트 (넓은 화면에서는 가운데 창).
// 이 장소의 예정된 공개 모임 목록, 없으면 안내 문구. 아래 고정 버튼으로 이 장소에서 모임 만들기.
export default function PlaceGroupsSheet({ place, groups, now, sportName, onOpenGroup, onCreate, onClose }) {
  const foot = (
    <div className="modal-foot">
      <button type="button" className="btn-primary" onClick={onCreate}>+ 이 장소에서 번개 모임 만들기</button>
    </div>
  );
  return (
    <Modal title="번개 모임" onClose={onClose} foot={foot} className="pg-sheet">
      <p className="pg-sheet-place"><Icon path={ICON.pin} size={15} stroke="#009b95" />{place.name}</p>
      {groups.length ? (
        <>
          <p className="gm-note">예정된 공개 번개 모임 {groups.length}개 · 누르면 자세히 볼 수 있어요</p>
          <div className="pg-sheet-list">
            {groups.map((g) => <GroupCard key={g.id} g={g} now={now} sportName={sportName} onOpen={() => onOpenGroup(g.id)} />)}
          </div>
        </>
      ) : (
        <div className="pg-sheet-empty">
          <span><Icon path={ICON.group} size={24} stroke="#009b95" /></span>
          <b>예정된 번개 모임 없음</b>
          <p>이 장소에서 첫 번개 모임을 만들어 보세요.</p>
        </div>
      )}
    </Modal>
  );
}
