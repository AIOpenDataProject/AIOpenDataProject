import { sportInfo } from '../lib/sports.js';
import SportIcon from './SportIcon.jsx';
import { MODES, summary, tagsFor } from '../lib/logic.js';
import { placePhoto } from '../lib/placePhotos.js';
import Icon, { ICON } from './Icon.jsx';
import Odometer from './Odometer.jsx';

export function RowMeta({ it, mode }) {
  const info = sportInfo(it.sport_code);
  return (
    <div className="row-meta">
      <SportIcon code={it.sport_code} size={14} />
      <span className="act" style={{ color: info.color }}>{it.sport_name}</span>
      <span className="sep">·</span>
      <span>{it.distance_km}km</span>
      <span className="sep">·</span>
      <span>{MODES[mode]} {it.travel_min_est}분</span>
    </div>
  );
}

// 목록 한 줄. rank 를 주면 왼쪽에 순위, onUnsave 를 주면 점수 대신 저장 해제 버튼
export default function Row({ it, rank, mode, weather, onOpen, onUnsave }) {
  const photo = placePhoto(it);
  return (
    <div className="row" onClick={onOpen}>
      {rank !== undefined && <div className="rank">{String(rank).padStart(2, '0')}</div>}
      <div className={`row-thumb${photo?.src ? '' : ' is-empty'}`} aria-hidden="true">
        {photo?.src
          ? <img src={photo.src} alt="" loading="lazy" decoding="async" />
          : <SportIcon code={it.sport_code} size={26} />}
      </div>
      <div className="row-main">
        <RowMeta it={it} mode={mode} />
        <div className="row-name">{it.name}</div>
        <div className="row-summary">{summary(it)}</div>
        <div className="tags">
          {tagsFor(it, weather).map(([kind, text]) => <span key={text} className={`tag ${kind}`}>{text}</span>)}
        </div>
      </div>
      {onUnsave ? (
        <button className="unsave" aria-label="저장 해제" onClick={(e) => { e.stopPropagation(); onUnsave(); }}>
          <Icon path={ICON.save} size={17} fill="#142b30" />
        </button>
      ) : (
        <div className="score"><b><Odometer id={`row:${it.place_id}:${it.sport_code}`} value={it.score.total} /></b><span>추천 점수</span></div>
      )}
    </div>
  );
}
