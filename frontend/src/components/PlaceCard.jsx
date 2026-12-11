import { keyOf, feeLabel } from '../lib/logic.js';
import SportIcon from './SportIcon.jsx';
import { useEffect, useRef } from 'react';
import usePopOnTurnOn from '../lib/usePopOnTurnOn.js';
import { flyToWishlist } from '../lib/flyToWishlist.js';
import './heart.css';

// v2 시안의 시설 카드. 이미 가져온 추천 데이터를 보여 주며 API 호출이나 점수 계산을 중복하지 않는다.
export default function PlaceCard({ it, saved, onOpen, onSave }) {
  const pop = usePopOnTurnOn(saved);
  const heartRef = useRef(null);
  useEffect(() => { if (pop) flyToWishlist(heartRef.current); }, [pop]); // 채워지는 순간 위쪽 찜 목록으로 날아간다
  const indoor = it.kind === 'ROUTE' ? '자전거 코스' : it.is_indoor ? '실내 시설' : '야외 시설';
  return (
    <article className="v2-place-card">
      <button className="v2-place-open" type="button" onClick={() => onOpen(keyOf(it))}>
        <div className="v2-place-visual" aria-hidden="true">
          <div className="v2-sport-icon"><SportIcon code={it.sport_code} size={42} color="#007a75" /></div>
          <span className="v2-place-score">추천 점수 {it.score?.total ?? '-'}점</span>
        </div>
        <div className="v2-place-content">
          <strong title={it.name}>{it.name}</strong>
          <p>{it.municipality || '지역 확인 필요'} · {it.sport_name}</p>
          <span>{indoor} · {feeLabel(it)} · {it.distance_km}km</span>
        </div>
      </button>
      <button ref={heartRef} type="button" className={`v2-heart heart-anim${saved ? ' on' : ''}${pop ? ' pop' : ''}`} onClick={() => onSave(keyOf(it))}
        aria-label={saved ? `${it.name} 저장 해제` : `${it.name} 저장`} aria-pressed={saved}>
        <svg viewBox="0 0 24 24" width="20" height="20" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" aria-hidden="true">
          <path d="M12 20s-7-4.4-9.2-8.6C1.3 8.3 3.1 5 6.4 5c2 0 3.6 1.2 4.6 2.6l1 1.3 1-1.3C14 6.2 15.6 5 17.6 5c3.3 0 5.1 3.3 3.6 6.4C19 15.6 12 20 12 20z" />
        </svg>
      </button>
    </article>
  );
}
