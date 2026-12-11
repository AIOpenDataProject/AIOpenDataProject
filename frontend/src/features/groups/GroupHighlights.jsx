// 홈의 '다가오는 운동 모임': 모집 중인 공개 모임을 작은 카드로 보여 준다(휴대폰 2개, PC 4개).
// 설정한 관심 종목(model.preferSports) 모임을 먼저, 같은 쪽끼리는 시작 시간 순.
import SportIcon from '../../components/SportIcon.jsx';
import { dayWord, isLastSeat, joined, LAST_SEAT, publicGroups } from './logic.js';

const line = (children) => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{children}</svg>
);
const USERS = line(<><circle cx="9" cy="8" r="3.4" /><path d="M2.8 20a6.2 6.2 0 0 1 12.4 0M15.5 4.9a3.4 3.4 0 0 1 0 6.2M17.6 14.4a6.2 6.2 0 0 1 3.6 5.6" /></>);
const CHEVRON = line(<path d="m9 6 6 6-6 6" />);

function UpcomingCard({ g, now, onOpen }) {
  const last = isLastSeat(joined(g).length, g.max);
  return (
    <button type="button" className="up-card" data-group-id={g.id} onClick={onOpen}>
      <span className="up-top">
        <span className="up-ico"><SportIcon code={g.sport} size={26} /></span>
        <span className="up-status" style={last ? { color: LAST_SEAT[1] } : undefined}>{last ? LAST_SEAT[0] : '모집 중'}</span>
      </span>
      <span className="up-when">{dayWord(g.date, now)} · {g.start}</span>
      <strong className="up-title">{g.title}</strong>
      <span className="up-place">{g.place?.name || '장소 미정'}</span>
      <span className="up-foot">
        {USERS}
        <span>{joined(g).length}/{g.max}명 참여</span>
        <span className="up-chev">{CHEVRON}</span>
      </span>
    </button>
  );
}

export default function GroupHighlights({ model, onViewAll }) {
  const prefer = model.preferSports || [];
  const list = publicGroups(model.groups, model.now, { recruitingOnly: true })
    .sort((a, b) => prefer.includes(b.sport) - prefer.includes(a.sport)).slice(0, 4);
  return <section className="v2-section gm-highlights rc-section" aria-label="다가오는 번개 모임">
    <div className="v2-section-title"><div><h2>다가오는 번개 모임</h2><p>가볍게 참여하는 번개 운동</p></div>
      <button type="button" onClick={onViewAll}>전체보기 <span aria-hidden="true">›</span></button>
    </div>
    {list.length ? <div className="up-grid">{list.map((g) => <UpcomingCard key={g.id} g={g} now={model.now} onOpen={() => model.openGroup(g.id)} />)}</div>
      : <div className="gm-empty-card"><p>지금 모집 중인 공개 번개 모임이 없어요.</p><button type="button" className="btn-ghost" onClick={onViewAll}>번개 모임 둘러보기</button></div>}
  </section>;
}
