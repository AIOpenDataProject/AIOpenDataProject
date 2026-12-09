import SportIcon from '../../components/SportIcon.jsx';
import { dayWord, isLastSeat, joined, LAST_SEAT, statusOf, STATUS } from './logic.js';

export default function GroupCard({ g, now, sportName, onOpen }) {
  const st = statusOf(g, now);
  const [label, color] = st === 'RECRUITING' && isLastSeat(joined(g).length, g.max) ? LAST_SEAT : STATUS[st];
  return (
    <button type="button" className="gm-card" data-group-id={g.id} onClick={onOpen}>
      <span className="gm-thumb"><SportIcon code={g.sport} size={30} /></span>
      <span className="gm-card-body">
        <span className="gm-when">{dayWord(g.date, now)} · {g.start}</span>
        <span className="gm-title">{g.title}</span>
        <span className="gm-sub">{g.place.name}</span>
        <span className="gm-sub">{sportName(g.sport)} · <b>{joined(g).length}/{g.max}명</b> · <b style={{ color }}>{label}</b>{g.visibility === 'PRIVATE' && ' · 초대 전용'}{g.demo && ' · 예시'}</span>
      </span>
    </button>
  );
}
