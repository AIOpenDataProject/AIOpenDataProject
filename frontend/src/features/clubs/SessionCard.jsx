// 운동 일정 카드 (정기 모임 카드와 같은 디자인 체계, 일정 중심)
// 가장 먼저: 운동 날짜·시작 시간 → 제목 → 장소 · 거리 → 참여 인원 · 모집 상태 (· 실제 모집 마감 시간이 있을 때만)
// 참여 신청은 카드가 아니라 상세 화면에서 한다.
import SportIcon from '../../components/SportIcon.jsx';
import { isLastSeat, joined, LAST_SEAT, parseDate, statusOf, STATUS } from '../groups/logic.js';
import { formatDistanceKm, haversineKm } from './sportGroups.js';
import { IC } from './HubParts.jsx';

const DAYS = ['일', '월', '화', '수', '목', '금', '토'];

// 실제 데이터에 있는 모집 마감 시각만 쓴다(없으면 null). 시작 시각과는 다른 값이다.
export const deadlineOf = (g) => {
  const raw = g.closesAt || g.deadline || g.recruitUntil || null;
  const t = raw ? new Date(raw).getTime() : NaN;
  return Number.isFinite(t) ? t : null;
};
export const sessionDistanceKm = (g, here) => (
  here && Number.isFinite(g.place?.lat) && Number.isFinite(g.place?.lng)
    ? haversineKm(here.lat, here.lng, g.place.lat, g.place.lng)
    : null
);
const fmtDeadline = (t) => {
  const d = new Date(t);
  return `${d.getMonth() + 1}/${d.getDate()} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')} 모집 마감`;
};

export default function SessionCard({ g, now, here, onOpen, past = false }) {
  const d = parseDate(g.date);
  const count = joined(g).length;
  const st = statusOf(g, now);
  const [label, color] = st === 'RECRUITING' && isLastSeat(count, g.max) ? LAST_SEAT : STATUS[st];
  const dist = formatDistanceKm(sessionDistanceKm(g, here));
  const deadline = deadlineOf(g);
  return (
    <button type="button" className={`hb-card hb-sess${past ? ' past' : ''}`} data-group-id={g.id} onClick={onOpen}>
      <span className="hb-card-top">
        <span className="hb-thumb"><SportIcon code={g.sport} size={28} /></span>
        <span className="hb-card-head">
          <span className="hb-when">{d.getMonth() + 1}월 {d.getDate()}일 ({DAYS[d.getDay()]}) {g.start}</span>
          <strong className="hb-title">{g.title}</strong>
        </span>
        <span className="hb-chev">{IC.chevron}</span>
      </span>
      <span className="hb-lines">
        <span className="hb-line">{IC.pin}{g.place?.name || '장소 미정'}{dist && <><i>·</i>{dist}</>}</span>
        <span className="hb-line">
          {IC.users}{count}/{g.max}명
          {!past && <><i>·</i><b style={{ color }}>{label}</b></>}
          {past && <><i>·</i>종료됨</>}
          {!past && deadline && <><i>·</i>{fmtDeadline(deadline)}</>}
        </span>
      </span>
    </button>
  );
}
