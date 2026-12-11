// 정기 모임 카드 (지속적으로 활동하는 커뮤니티)
// 위: 종목 아이콘 · 모임명 · 지역·종목·연령대
// 가운데: 멤버 수/최대 · 가입 방식, 거리 · 정기 활동 요일·시간
// 아래: 멤버 모집 상태(모임 가입) · 모집 중인 일정 N개(개별 일정 참여)
import SportIcon from '../../components/SportIcon.jsx';
import { formatDistanceKm, haversineKm } from './sportGroups.js';
import { IC } from './HubParts.jsx';

export const joinModeLabel = (club) => (club.joinMode === 'APPROVAL' ? '승인 후 가입' : '자유 가입');

// 멤버 모집 상태는 실제 데이터로: 운영 중이고, 정원이 없거나 정원보다 멤버가 적을 때만 '멤버 모집 중'
export const memberRecruiting = (club) => {
  if (club.status && club.status !== 'ACTIVE') return false;
  const cap = Number(club.maxMembers);
  return !(Number.isFinite(cap) && cap > 0) || club.memberCount < cap;
};

export const clubDistanceKm = (club, here) => (
  here && club.homeSpot && Number.isFinite(club.homeSpot.lat)
    ? haversineKm(here.lat, here.lng, club.homeSpot.lat, club.homeSpot.lng)
    : null
);

export default function ClubCard({ club, here, sportName, onOpen }) {
  const distText = formatDistanceKm(clubDistanceKm(club, here));
  const openSessions = club.recruitingSessions || 0;
  const cap = Number(club.maxMembers);
  const hasCap = Number.isFinite(cap) && cap > 0;
  const recruiting = memberRecruiting(club);
  const meta = [club.regionName, sportName(club.sport), club.ageLabel && club.ageLabel !== '누구나' ? club.ageLabel : ''].filter(Boolean).join(' · ');

  return (
    <button type="button" className="hb-card" data-club-id={club.id} onClick={onOpen}>
      <span className="hb-card-top">
        <span className={`hb-thumb${club.coverImage ? ' has-img' : ''}`}>
          {club.coverImage ? <img src={club.coverImage} alt="" /> : <SportIcon code={club.sport} size={28} />}
        </span>
        <span className="hb-card-head">
          <strong className="hb-title">{club.title}</strong>
          <span className="hb-sub">{meta}</span>
        </span>
        <span className="hb-chev">{IC.chevron}</span>
      </span>
      <span className="hb-lines">
        <span className="hb-line">{IC.users}멤버 {club.memberCount}{hasCap ? `/${cap}` : ''}명<i>·</i>{joinModeLabel(club)}</span>
        {(distText || club.scheduleText) && (
          <span className="hb-line">
            {distText && <>{IC.pin}{distText}</>}
            {distText && club.scheduleText && <i>·</i>}
            {club.scheduleText && <>{IC.calendar}{club.scheduleText}</>}
          </span>
        )}
      </span>
      <span className="hb-foot">
        <span className={recruiting ? 'hb-state on' : 'hb-state'}>{recruiting ? '멤버 모집 중' : '멤버 마감'}</span>
        {openSessions > 0 && <span className="hb-foot-right">모집 중인 정기 일정 <b>{openSessions}개</b></span>}
      </span>
    </button>
  );
}
