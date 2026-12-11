// 지도(빈 곳·저장한 장소)에서 '모임 만들기'를 눌렀을 때 뜨는 공용 선택 시트.
// ClubsHub 의 "어떤 모임을 만들까요?" 모달과 같은 카드 모양(.cl-choose-*)을 그대로 쓴다.
import { useState } from 'react';
import Modal from '../../components/Modal.jsx';

export default function MeetupCreateChooser({
  clubs = [],
  sportName = (code) => code,
  onSelectClub,
  onCreateLightning,
  onClose,
}) {
  const [expanded, setExpanded] = useState(false);
  const count = clubs.length;

  const handleClubCard = () => {
    if (count === 1) onSelectClub(clubs[0]);
    else if (count > 1) setExpanded((open) => !open);
  };

  return (
    <Modal title="어떤 모임을 만들까요?" onClose={onClose} className="cl-choose-modal">
      <div className="cl-choose-list">
        <div className="cl-choose-group">
          <button
            type="button"
            className={`cl-choose-card${count > 0 ? ' primary' : ''}`}
            disabled={count === 0}
            aria-expanded={count > 1 ? expanded : undefined}
            onClick={handleClubCard}
          >
            <span className="cl-choose-ico" aria-hidden="true">🏅</span>
            <div>
              <strong>
                정기 모임에서 만들기
                {count > 1 && <em>{count}</em>}
              </strong>
              <p>
                {count === 0
                  ? '가입한 정기 모임이 없어요'
                  : count === 1
                    ? `${clubs[0].title} · 정기 일정 등록`
                    : '내 정기 모임에서 정기 일정을 열어요'}
              </p>
            </div>
            {count > 0 && (
              <span className={`cl-choose-arrow${count > 1 && expanded ? ' open' : ''}`} aria-hidden="true">
                ›
              </span>
            )}
          </button>

          {count > 1 && expanded && (
            <div className="cl-choose-sub" role="group" aria-label="내 정기 모임 목록">
              {clubs.map((club) => (
                <button
                  key={club.id}
                  type="button"
                  className="cl-choose-sub-item"
                  onClick={() => onSelectClub(club)}
                >
                  <span className="cl-choose-sub-name">{club.title}</span>
                  <span className="cl-choose-sub-sport">{sportName(club.sport)}</span>
                  <span className="cl-choose-arrow" aria-hidden="true">›</span>
                </button>
              ))}
            </div>
          )}
        </div>

        <button
          type="button"
          className={`cl-choose-card${count === 0 ? ' primary' : ''}`}
          onClick={onCreateLightning}
        >
          <span className="cl-choose-ico" aria-hidden="true">⚡</span>
          <div>
            <strong>번개 모임 만들기</strong>
            <p>이 위치에서 1회성 번개 모임을 열어요</p>
          </div>
          <span className="cl-choose-arrow" aria-hidden="true">›</span>
        </button>
      </div>
    </Modal>
  );
}
