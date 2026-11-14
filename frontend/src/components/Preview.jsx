import { directionsUrl, summary } from '../lib/logic.js';
import Icon, { ICON } from './Icon.jsx';
import { RowMeta } from './Row.jsx';

// 지도에서 마커를 눌렀을 때 뜨는 카드
// groupCount: 이 장소의 예정된 공개 모임 수. onCreateGroup 이 있으면 아래에 '여기서 모임 만들기' 줄을 보여 준다.
export default function Preview({ it, mode, base, saved, bottom, onSave, onOpen, onClose, groupCount = 0, onCreateGroup, onShowGroups }) {
  return (
    <div className="preview" style={{ bottom }}>
      <div className="preview-head">
        <div className="row-main">
          <RowMeta it={it} mode={mode} />
          <div className="row-name" style={{ fontSize: 16 }}>{it.name}</div>
          <div className="row-summary">{summary(it)}</div>
        </div>
        <div className="score"><b>{it.score.total}</b><span>적합도</span></div>
        <button type="button" className="preview-close" aria-label="스팟 정보 닫기" onClick={onClose}>
          <Icon path={ICON.close} size={20} />
        </button>
      </div>
      <div className="preview-actions">
        <button className={`save-sq${saved ? ' on' : ''}`} aria-label="저장" onClick={onSave}>
          <Icon path={ICON.save} stroke={saved ? '#fff' : '#0f2a22'} fill={saved ? '#fff' : 'none'} />
        </button>
        <a className="btn-ghost btn-with-icon nav-btn" href={directionsUrl(it, base)} target="_blank" rel="noopener noreferrer">
          <Icon path={ICON.nav} size={17} />길찾기
        </a>
        <button className="btn-primary" onClick={onOpen}>상세 보기</button>
      </div>
      {onCreateGroup && it.kind !== 'ROUTE' && (
        <div className="preview-group">
          <span className="pg-icon"><Icon path={ICON.group} size={17} stroke="#0f6e7e" /></span>
          {groupCount > 0 ? (
            <button type="button" className="pg-text pg-link" onClick={onShowGroups}>
              이 장소 모임 <b>{groupCount}개</b> 보기
            </button>
          ) : <span className="pg-text">예정된 모임 없음</span>}
          <button type="button" className="pg-create" onClick={onCreateGroup}>+ 여기서 모임 만들기</button>
        </div>
      )}
    </div>
  );
}
