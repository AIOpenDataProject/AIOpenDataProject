import Modal from '../../components/Modal.jsx';
import SportIcon from '../../components/SportIcon.jsx';

function copyText(text, okMsg, toast) {
  const fail = () => toast?.('복사가 안 되면 문구를 길게 눌러 복사해 주세요');
  if (!navigator.clipboard) return fail();
  return navigator.clipboard.writeText(text).then(() => toast?.(okMsg), fail);
}

export default function ClubShareSheet({ club, sportName, toast, onClose }) {
  const url = `${window.location.origin}${window.location.pathname}?club=${encodeURIComponent(club.id)}`;
  const shareMsg = [
    `[FLO 정기 모임] ${club.title}`,
    `${sportName(club.sport)} · ${club.regionName}${club.scheduleText ? ` · ${club.scheduleText}` : ''}`,
    club.homePlaceName ? `자주 모이는 곳: ${club.homePlaceName}` : '',
    club.code ? `초대 코드: ${club.code}` : '',
    `바로 보기: ${url}`,
  ]
    .filter(Boolean)
    .join('\n');

  const nativeShare = async () => {
    if (navigator.share) {
      try {
        await navigator.share({ title: `[FLO] ${club.title}`, text: shareMsg, url });
        return;
      } catch { /* 취소 시 무시 */ }
    }
    copyText(url, '정기 모임 링크를 복사했어요 · 누르면 바로 연결돼요', toast);
  };

  return (
    <Modal title="정기 모임 공유하기" onClose={onClose} className="cl-share-modal">
      <div className="cl-share-wrap">
        <div className="cl-share-card">
          <div className="cl-share-brand">
            <span>FLO</span>
            <em>정기 모임</em>
          </div>
          <div className="cl-share-hero">
            <span className={`cl-share-icon${club.coverImage ? ' has-img' : ''}`}>
              {club.coverImage ? (
                <img src={club.coverImage} alt={club.title} />
              ) : (
                <SportIcon code={club.sport} size={32} color="#009b95" />
              )}
            </span>
            <div>
              <strong>{club.title}</strong>
              <p>
                {sportName(club.sport)} · {club.regionName} · 멤버 {club.memberCount}명
              </p>
            </div>
          </div>
          <div className="cl-share-meta">
            {club.scheduleText && <span>🗓 {club.scheduleText}</span>}
            {club.homePlaceName && <span>📍 {club.homePlaceName}</span>}
            <span>🎯 {club.ageLabel || '누구나'}</span>
          </div>
          {club.code && (
            <div className="cl-share-code">
              <span>초대 코드</span>
              <b className="mono">{club.code}</b>
            </div>
          )}
        </div>

        <p className="cl-share-hint">링크를 누르면 이 정기 모임 화면으로 바로 연결돼요.</p>

        <div className="cl-share-actions">
          <button
            type="button"
            className="btn-primary"
            onClick={() => copyText(url, '링크를 복사했어요 · 누르면 바로 연결돼요', toast)}
          >
            링크 복사하기
          </button>
          <button
            type="button"
            className="btn-ghost"
            onClick={() => copyText(shareMsg, '초대 문구를 복사했어요 · 단톡방에 붙여 넣으세요', toast)}
          >
            초대 문구 복사
          </button>
          {typeof navigator !== 'undefined' && typeof navigator.share === 'function' && (
            <button type="button" className="btn-ghost" onClick={nativeShare}>
              앱으로 공유
            </button>
          )}
        </div>
      </div>
    </Modal>
  );
}
