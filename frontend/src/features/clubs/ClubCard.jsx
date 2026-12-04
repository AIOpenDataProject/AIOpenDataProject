import SportIcon from '../../components/SportIcon.jsx';
import { formatDistanceKm, haversineKm } from './sportGroups.js';

export default function ClubCard({ club, here, sportName, onOpen }) {
  const distKm =
    here && club.homeSpot
      ? haversineKm(here.lat, here.lng, club.homeSpot.lat, club.homeSpot.lng)
      : null;
  const distText = formatDistanceKm(distKm);
  const recruiting = (club.recruitingSessions || 0) > 0;
  const ageSuffix = club.ageLabel && club.ageLabel !== '누구나' ? ` · ${club.ageLabel}` : '';

  return (
    <button type="button" className="cl-card" data-club-id={club.id} onClick={onOpen}>
      <span className={`cl-thumb${club.coverImage ? ' has-img' : ''}`}>
        {club.coverImage ? (
          <img src={club.coverImage} alt={`${club.title} 대표 사진`} />
        ) : (
          <SportIcon code={club.sport} size={30} color="#0f6e7e" />
        )}
      </span>
      <span className="cl-card-body">
        <span className="cl-card-top">
          <strong className="cl-title">{club.title}</strong>
          {club.joinMode === 'APPROVAL' && <span className="cl-tag">승인제</span>}
        </span>
        <span className="cl-desc">{club.desc || '함께 꾸준히 운동할 이웃을 찾고 있어요.'}</span>
        <span className="cl-meta">
          <span>{club.regionName}</span>
          <span>·</span>
          <span>{sportName(club.sport)}{ageSuffix}</span>
          <span>·</span>
          <span>{club.memberCount}명</span>
          {recruiting && (
            <>
              <span>·</span>
              <b className="cl-recruiting">모집 중</b>
            </>
          )}
        </span>
        {(distText || club.scheduleText) && (
          <span className="cl-chips">
            {distText && <span className="cl-mini-chip cl-mini-teal">{distText}</span>}
            {club.scheduleText && <span className="cl-mini-chip">{club.scheduleText}</span>}
          </span>
        )}
      </span>
    </button>
  );
}
