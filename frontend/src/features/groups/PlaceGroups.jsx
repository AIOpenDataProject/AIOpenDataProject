import GroupCard from './GroupCard.jsx';
import { publicGroups } from './logic.js';

export default function PlaceGroups({ it, model }) {
  if (it.kind === 'ROUTE') return null;
  const list = publicGroups(model.groups, model.now, { placeId: it.place_id });
  return <section className="d-sec gm-at-place" aria-label="이 장소의 번개 모임">
    <h3>이 장소의 번개 모임</h3>
    {list.length ? list.map((g) => <GroupCard key={g.id} g={g} now={model.now} sportName={model.sportName} onOpen={() => model.openGroup(g.id)} />)
      : <p className="gm-note">아직 진행 예정인 공개 번개 모임이 없어요. 첫 번개 모임을 만들어 보세요.</p>}
    <button type="button" className="btn-primary gm-create-here" onClick={() => model.createGroup(it.place_id, it.sport_code)}>이 장소에서 번개 모임 만들기</button>
    <p className="gm-note">번개 모임 참여는 시설 예약이 아니에요.</p>
  </section>;
}
