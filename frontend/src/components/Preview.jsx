import { directionsUrl, summary } from '../lib/logic.js';
import Icon, { ICON } from './Icon.jsx';
import { RowMeta } from './Row.jsx';

// 지도에서 마커를 눌렀을 때 뜨는 카드
// groupCount 와 onGroups 가 있으면 버튼 줄에 모임 버튼(모임 수 배지)이 생긴다. 누르면 모임 시트가 열린다.
export default function Preview({ it, mode, base, saved, bottom, onSave, onOpen, onClose, groupCount = 0, onGroups }) {
  const canGroup = !!onGroups && it.kind !== 'ROUTE';
  return (
    <div className="preview" style={{ bottom }}>
      <div className="preview-head">
        <div className="row-main">
          <RowMeta it={it} mode={mode} />
          <div className="row-name" style={{ fontSize: 16 }}>{it.name}</div>
          <div className="row-summary">{summary(it)}</div>
        </div>
        <div className="score"><b>{it.score.total}</b><span>추천 점수</span></div>
        <button type="button" className="preview-close" aria-label="스팟 정보 닫기" onClick={onClose}>
          <Icon path={ICON.close} size={20} />
        </button>
      </div>
      <div className="preview-actions">
        <button className={`save-sq${saved ? ' on' : ''}`} aria-label="저장" onClick={onSave}>
          <Icon path={ICON.save} stroke={saved ? '#fff' : '#142b30'} fill={saved ? '#fff' : 'none'} />
        </button>
        <a className="save-sq" aria-label="길찾기" title="길찾기" href={directionsUrl(it, base)} target="_blank" rel="noopener noreferrer">
          <Icon path={ICON.nav} size={18} />
        </a>
        {canGroup && (
          <button type="button" className="save-sq group-sq" aria-label={`이 장소의 운동 모임 ${groupCount}개`} title="운동 모임" onClick={onGroups}>
            <Icon path={ICON.group} />
            {groupCount > 0 && <span className="group-badge mono">{groupCount}</span>}
          </button>
        )}
        <button className="btn-primary" onClick={onOpen}>상세 보기</button>
      </div>
    </div>
  );
}
