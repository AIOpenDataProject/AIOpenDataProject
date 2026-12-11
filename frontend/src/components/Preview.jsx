import { directionsUrl, summary } from '../lib/logic.js';
import Icon, { ICON } from './Icon.jsx';
import { RowMeta } from './Row.jsx';
import usePopOnTurnOn from '../lib/usePopOnTurnOn.js';
import './heart.css';
import Odometer from './Odometer.jsx';

// 지도에서 마커를 눌렀을 때 뜨는 카드
// groupCount 와 onGroups 가 있으면 버튼 줄에 모임 버튼(모임 수 배지)이 생긴다. 누르면 모임 시트가 열린다.
export default function Preview({ it, mode, base, saved, bottom, onSave, onOpen, onClose, groupCount = 0, onGroups }) {
  const canGroup = !!onGroups && it.kind !== 'ROUTE';
  const pop = usePopOnTurnOn(saved);
  return (
    <div className="preview" style={{ bottom }}>
      <div className="preview-head">
        <div className="row-main">
          <RowMeta it={it} mode={mode} />
          <div className="row-name" style={{ fontSize: 16 }}>{it.name}</div>
          <div className="row-summary">{summary(it)}</div>
        </div>
        <div className="score"><b><Odometer value={it.score.total} /></b><span>추천 점수</span></div>
        <button type="button" className="preview-close" aria-label="스팟 정보 닫기" onClick={onClose}>
          <Icon path={ICON.close} size={20} />
        </button>
      </div>
      <div className="preview-actions">
        {/* 저장: 운동시설 목록 카드와 같은 빨간 하트(누르면 채워지며 톡) */}
        <button className={`save-sq save-heart heart-anim${saved ? ' on' : ''}${pop ? ' pop' : ''}`} aria-label={saved ? `${it.name} 저장 해제` : `${it.name} 저장`} aria-pressed={saved} onClick={onSave}>
          <svg viewBox="0 0 24 24" width="21" height="21" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" aria-hidden="true">
            <path d="M12 20s-7-4.4-9.2-8.6C1.3 8.3 3.1 5 6.4 5c2 0 3.6 1.2 4.6 2.6l1 1.3 1-1.3C14 6.2 15.6 5 17.6 5c3.3 0 5.1 3.3 3.6 6.4C19 15.6 12 20 12 20z" />
          </svg>
        </button>
        <a className="save-sq" aria-label="길찾기" title="길찾기" href={directionsUrl(it, base)} target="_blank" rel="noopener noreferrer">
          <Icon path={ICON.nav} size={18} />
        </a>
        {canGroup && (
          <button type="button" className="save-sq group-sq" aria-label={`이 장소의 번개 모임 ${groupCount}개`} title="번개 모임" onClick={onGroups}>
            <Icon path={ICON.group} />
            {groupCount > 0 && <span className="group-badge mono">{groupCount}</span>}
          </button>
        )}
        <button className="btn-primary" onClick={onOpen}>상세 보기</button>
      </div>
    </div>
  );
}
