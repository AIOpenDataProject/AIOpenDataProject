import GroupCard from './GroupCard.jsx';
import { publicGroups } from './logic.js';

// 상세 화면의 '이 장소의 운동 모임': 이 장소에 연결된 진행 예정 공개 모임 + 모임 만들기(청록 아웃라인)
export default function PlaceGroups({ it, model }) {
  if (it.kind === 'ROUTE') return null;
  const list = publicGroups(model.groups, model.now, { placeId: it.place_id });
  return <section className="dt-sec gm-at-place" aria-label="이 장소의 번개 모임">
    <div className="dt-sec-head"><h2>이 장소의 번개 모임</h2><span>{list.length}개</span></div>
    {list.length ? <div className="dt-groups">{list.map((g) => <GroupCard key={g.id} g={g} now={model.now} sportName={model.sportName} onOpen={() => model.openGroup(g.id)} />)}</div>
      : <div className="dt-empty">
        <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><circle cx="9" cy="8" r="3.4" /><path d="M2.8 20a6.2 6.2 0 0112.4 0M15.5 4.9a3.4 3.4 0 010 6.2M17.6 14.4a6.2 6.2 0 013.6 5.6" /></svg>
        <p>아직 예정된 공개 번개 모임이 없어요.</p>
      </div>}
    <button type="button" className="dt-outline-btn" onClick={() => model.createGroup(it.place_id, it.sport_code)}>+ 이 장소에서 번개 모임 만들기</button>
    <p className="dt-foot-note">번개 모임 참여는 시설 예약과 별개예요.</p>
  </section>;
}
