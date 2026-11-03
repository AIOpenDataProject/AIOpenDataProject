import GroupCard from './GroupCard.jsx';
import { publicGroups } from './logic.js';

export default function GroupHighlights({ model, onViewAll }) {
  const list = publicGroups(model.groups, model.now, { recruitingOnly: true, limit: 3 });
  return <section className="v2-section gm-highlights" aria-label="모집 중인 운동 모임">
    <div className="v2-section-title"><div><h2>모집 중인 운동 모임</h2><p>함께 운동할 모임을 찾아보세요.</p></div>
      <button type="button" onClick={onViewAll}>전체보기 <span aria-hidden="true">›</span></button>
    </div>
    {list.length ? <div className="gm-highlights-grid">{list.map((g) => <GroupCard key={g.id} g={g} now={model.now} sportName={model.sportName} onOpen={() => model.openGroup(g.id)} />)}</div>
      : <div className="gm-empty-card"><p>지금 모집 중인 공개 모임이 없어요.</p><button type="button" className="btn-ghost" onClick={onViewAll}>모임 둘러보기</button></div>}
  </section>;
}
