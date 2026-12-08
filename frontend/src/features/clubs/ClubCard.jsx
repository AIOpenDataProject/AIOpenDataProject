// 정기 모임 목록 카드.
// - 모임 자체의 멤버 모집(정원 기준)과 개별 운동 일정의 참여 모집을 따로 보여 준다.
// - 가입 방식('자유 가입' / '승인 후 가입')은 배지 없이 작은 회색 글자로.
// - 거리와 정기 활동 일정은 배경 상자 없이 아이콘 + 글자로.
import SportIcon from '../../components/SportIcon.jsx';
import { formatDistanceKm, haversineKm } from './sportGroups.js';

const line = (children) => (
  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{children}</svg>
);
const PIN = line(<><path d="M12 21s-7-6.2-7-11.5A7 7 0 0 1 19 9.5C19 14.8 12 21 12 21z" /><circle cx="12" cy="9.5" r="2.5" /></>);
const CALENDAR = line(<><rect x="3.5" y="5" width="17" height="15.5" rx="2.5" /><path d="M3.5 10h17M8 3v4M16 3v4" /></>);
const CLOCK = line(<><circle cx="12" cy="12" r="8.5" /><path d="M12 7.5V12l3 2" /></>);

export const joinModeLabel = (club) => (club.joinMode === 'APPROVAL' ? '승인 후 가입' : '자유 가입');

export default function ClubCard({ club, here, sportName, onOpen }) {
  const distKm =
    here && club.homeSpot
      ? haversineKm(here.lat, here.lng, club.homeSpot.lat, club.homeSpot.lng)
      : null;
  const distText = formatDistanceKm(distKm);
  const openSessions = club.recruitingSessions || 0;
  const hasCap = Number.isFinite(club.maxMembers) && club.maxMembers > 0;
  const memberOpen = !hasCap || club.memberCount < club.maxMembers;
  const ageSuffix = club.ageLabel && club.ageLabel !== '누구나' ? ` · ${club.ageLabel}` : '';

  return (
    <button type="button" className="cl-card" data-club-id={club.id} onClick={onOpen}>
      <span className={`cl-thumb${club.coverImage ? ' has-img' : ''}`}>
        {club.coverImage ? (
          <img src={club.coverImage} alt={`${club.title} 대표 사진`} />
        ) : (
          <SportIcon code={club.sport} size={30} color="#009b95" />
        )}
      </span>
      <span className="cl-card-body">
        <span className="cl-card-top">
          <strong className="cl-title">{club.title}</strong>
        </span>
        <span className="cl-meta">
          <span>{club.regionName}</span>
          <span>·</span>
          <span>{sportName(club.sport)}{ageSuffix}</span>
        </span>
        {/* 모임 멤버 모집: 정원 기준 */}
        <span className="cl-member-line">
          <span>멤버 {club.memberCount}{hasCap ? `/${club.maxMembers}` : ''}명</span>
          <b className={memberOpen ? 'cl-recruiting' : 'cl-closed'}>{memberOpen ? '멤버 모집 중' : '멤버 마감'}</b>
          <span className="cl-join">{joinModeLabel(club)}</span>
        </span>
        {(distText || club.scheduleText) && (
          <span className="cl-info">
            {distText && <span>{PIN}{distText}</span>}
            {club.scheduleText && <span>{CALENDAR}{club.scheduleText}</span>}
          </span>
        )}
        {/* 개별 운동 일정의 참여 모집 */}
        {openSessions > 0 && (
          <span className="cl-sess-open">{CLOCK}참여 모집 중인 일정 {openSessions}개</span>
        )}
      </span>
    </button>
  );
}
