import { keyOf, feeLabel } from '../lib/logic.js';
import { sportInfo } from '../lib/sports.js';
import SportIcon from './SportIcon.jsx';
import { placePhoto } from '../lib/placePhotos.js';
import usePopOnTurnOn from '../lib/usePopOnTurnOn.js';
import './heart.css';
import Odometer from './Odometer.jsx';

// v2 시안의 시설 카드. 이미 가져온 추천 데이터를 보여 주며 API 호출이나 점수 계산을 중복하지 않는다.
export default function PlaceCard({ it, saved, onOpen, onSave }) {
  const pop = usePopOnTurnOn(saved);
  const photo = placePhoto(it);
  const sport = sportInfo(it.sport_code);
  const indoor = it.kind === 'ROUTE' ? '자전거 코스' : it.is_indoor ? '실내 시설' : '야외 시설';
  return (
    <article className="v2-place-card">
      <button className="v2-place-open" type="button" onClick={() => onOpen(keyOf(it))}>
        <div className={`v2-place-visual${photo ? ' has-photo' : ''}`} aria-hidden="true">
          {photo
            ? <img className="v2-place-bg" src={photo.src} alt="" loading="lazy" decoding="async" />
            : <div className="v2-sport-icon"><SportIcon code={it.sport_code} size={42} color="var(--brand-text)" /></div>}
        </div>
        <div className="v2-place-content">
          <div className="v2-place-title">
            <span className="v2-place-sport-badge" style={{ backgroundColor: sport.color }} aria-hidden="true">
              <SportIcon code={it.sport_code} size={12} color="#fff" />
            </span>
            <strong title={it.name}>{it.name}</strong>
          </div>
          <p>{it.municipality || '지역 확인 필요'} · {it.sport_name}</p>
          <span className="v2-place-meta">
            <span className="v2-place-meta-info">{indoor} · {feeLabel(it)} · {it.distance_km}km</span>
            <span className="v2-place-meta-sep" aria-hidden="true">·</span>
            <span className="v2-place-score">추천 <Odometer id={`card:${keyOf(it)}`} value={it.score?.total} />점</span>
          </span>
        </div>
      </button>
      <button type="button" className={`v2-heart heart-anim${saved ? ' on' : ''}${pop ? ' pop' : ''}`} onClick={() => onSave(keyOf(it))}
        aria-label={saved ? `${it.name} 저장 해제` : `${it.name} 저장`} aria-pressed={saved}>
        <svg viewBox="0 0 24 24" width="20" height="20" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" aria-hidden="true">
          <path d="M12 20s-7-4.4-9.2-8.6C1.3 8.3 3.1 5 6.4 5c2 0 3.6 1.2 4.6 2.6l1 1.3 1-1.3C14 6.2 15.6 5 17.6 5c3.3 0 5.1 3.3 3.6 6.4C19 15.6 12 20 12 20z" />
        </svg>
      </button>
    </article>
  );
}
