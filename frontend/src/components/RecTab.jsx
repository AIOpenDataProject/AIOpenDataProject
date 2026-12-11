import { useState } from 'react';
import { airOk, feeLabel, keyOf, MODES, placeWeather, shortAddr, shortWhy, whyReasons } from '../lib/logic.js';
import { sportInfo } from '../lib/sports.js';
import SportIcon from './SportIcon.jsx';
import ListState from './ListState.jsx';
import { RecSkeleton } from './Skeletons.jsx';
import SlotSeg from './SlotSeg.jsx';
import useProgressive from '../lib/useProgressive.js';
import './RecTab.css';
import Odometer from './Odometer.jsx';

// 선 아이콘 (stroke 는 글자색을 따른다)
const svg = (d) => <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{d}</svg>;
const IC = {
  trophy: svg(<><path d="M8 4h8v5a4 4 0 0 1-8 0z" /><path d="M8 6H5a3 3 0 0 0 3 4M16 6h3a3 3 0 0 1-3 4M12 13v4M8.5 20h7M10 17h4" /></>),
  WALK: svg(<><path d="M8.5 4.5c1.4 0 2 1.6 2 3.6s-.7 3.4-2 3.4-2-1.4-2-3.4.6-3.6 2-3.6zM7 14h3v2.2a1.5 1.5 0 0 1-3 0z" /><path d="M15.5 7.5c1.4 0 2 1.6 2 3.6s-.7 3.4-2 3.4-2-1.4-2-3.4.6-3.6 2-3.6zM14 17h3v2.2a1.5 1.5 0 0 1-3 0z" /></>),
  BIKE: svg(<><circle cx="6" cy="16.5" r="3.5" /><circle cx="18" cy="16.5" r="3.5" /><path d="M6 16.5 9.5 9h6l2.5 7.5M9.5 9 12 16.5h-6M14 6h2.5" /></>),
  CAR: svg(<><path d="M5 16V11.5L7 7h10l2 4.5V16" /><path d="M3.5 16h17v2.5h-17zM5 11.5h14" /><circle cx="7.5" cy="18.5" r="1.2" /><circle cx="16.5" cy="18.5" r="1.2" /></>),
  rain: svg(<><path d="M7 15.5a4 4 0 0 1-.6-7.95A5.5 5.5 0 0 1 17 8a3.75 3.75 0 0 1 .5 7.5z" /><path d="m9 18-1 2M13 18l-1 2M17 18l-1 2" /></>),
  wind: svg(<><path d="M3 9h11a2.5 2.5 0 1 0-2.5-2.5" /><path d="M3 13h15a2.5 2.5 0 1 1-2.5 2.5" /><path d="M3 17h7" /></>),
  chev: <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6" /></svg>,
  arrow: <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6" /></svg>,
};

const placeKind = (it) => (it.kind === 'ROUTE' ? `${it.course_km}km 코스` : it.is_indoor ? '실내' : '야외');

// 1위 카드의 주요 추천 요인: 점수 계산에 실제로 쓴 거리·강수확률·대기질만
function Factors({ it, ctx }) {
  const w = placeWeather(it, ctx.weather);
  const list = [
    { icon: IC[ctx.mode] || IC.WALK, v: `${MODES[ctx.mode]} ${it.travel_min_est}분`, k: `${it.distance_km}km` },
    { icon: IC.rain, v: w?.available ? `강수확률 ${w.pop}%` : '예보 없음', k: '날씨', warn: w?.available && !it.is_indoor && w.pop > 20 },
  ];
  if (airOk(it.air)) list.push({ icon: IC.wind, v: it.air.label, k: '대기질', warn: !it.is_indoor && it.air.grade >= 3 });
  return (
    <div className="rc-factors" style={{ '--n': list.length }}>
      {list.map((f) => (
        <div key={f.k} className={`rc-factor${f.warn ? ' warn' : ''}`}>
          <span className="rc-f-icon">{f.icon}</span>
          <b>{f.v}</b>
          <span>{f.k}</span>
        </div>
      ))}
    </div>
  );
}

function TopCard({ it, ctx, onOpen }) {
  const [open, setOpen] = useState(false);
  return (
    <article className="rc-top content-in">
      <div className="rc-top-head">
        <span className="rc-kicker">{IC.trophy}가장 추천하는 장소</span>
        <span className="rc-rank1">추천 1위</span>
      </div>
      <div className="rc-top-main">
        <div className="rc-top-title">
          <h2>{it.name}</h2>
          <p>{it.sport_name} · {placeKind(it)}</p>
        </div>
        <div className="rc-top-score"><b><Odometer id={`rec-top:${keyOf(it)}`} value={it.score.total} /><small>점</small></b><span>추천 점수</span></div>
      </div>
      <Factors it={it} ctx={ctx} />
      <div className="rc-why">
        <p>{shortWhy(it, ctx)}</p>
        <button type="button" className={`rc-why-toggle${open ? ' open' : ''}`} aria-expanded={open} onClick={() => setOpen((v) => !v)}>
          추천 이유 {open ? '접기' : '자세히 보기'}{IC.chev}
        </button>
        {open && (
          <ul className="rc-why-list">
            {whyReasons(it, ctx).map((r) => (
              <li key={r.k} className={r.tone}><span>{r.k}</span>{r.v}</li>
            ))}
          </ul>
        )}
      </div>
      <button type="button" className="rc-detail-btn" onClick={() => onOpen(keyOf(it))}>장소 상세 보기{IC.arrow}</button>
    </article>
  );
}

function RestCard({ it, rank, mode, onOpen }) {
  const info = sportInfo(it.sport_code);
  const chips = [placeKind(it)];
  if (it.fee_type !== 'UNKNOWN') chips.push(feeLabel(it));
  if (it.has_parking) chips.push('주차');
  if (it.has_toilet) chips.push('화장실');
  return (
    <button type="button" className="rc-card" onClick={onOpen}>
      <div className="rc-card-head">
        <span className="rc-card-rank">{rank}위</span>
        <span className="rc-card-sport" style={{ color: info.color }}><SportIcon code={it.sport_code} size={14} />{it.sport_name}</span>
        <span className="rc-card-dist">{it.distance_km}km · {MODES[mode]} {it.travel_min_est}분</span>
      </div>
      <div className="rc-card-main">
        <div className="rc-card-title">
          <b>{it.name}</b>
          <span>{it.kind === 'ROUTE' ? `${it.start_name} 출발` : shortAddr(it.address) || '주소 정보 없음'}</span>
        </div>
        <div className="rc-card-score"><b><Odometer id={`rec:${keyOf(it)}`} value={it.score.total} /></b><span>추천 점수</span></div>
      </div>
      <div className="rc-chips">{chips.map((c) => <span key={c}>{c}</span>)}</div>
    </button>
  );
}

// 추천 탭: 1위 카드 + 다른 추천 장소 목록 (순위·점수는 서버가 준 순서 그대로)
export default function RecTab({ results, ctx, loading, error, onReload, onSlot, onOpen }) {
  const top = results[0];
  const rest = useProgressive(Math.max(0, results.length - 1), results);
  const empty = <ListState loading={loading} error={error} count={results.length} onReload={onReload} skeleton={<RecSkeleton />} />;
  return (
    <section className="tab-screen rec">
      <div className="tab-head">
        <h1>추천 운동 장소</h1>
        <p>날씨와 거리, 주변 시설을 고려한 맞춤 추천</p>
      </div>
      <div className="tab-seg"><SlotSeg slot={ctx.slot} onChange={onSlot} large /></div>
      <div className="tab-body no-scrollbar">
        {loading || error || !top ? empty : (
          <>
            <TopCard key={keyOf(top)} it={top} ctx={ctx} onOpen={onOpen} />
            {results.length > 1 && (
              <div className="rc-rest-head"><h3>다른 추천 장소</h3><span>{results.length - 1}곳</span></div>
            )}
            <div className="rc-list content-in">
              {results.slice(1, 1 + rest.shown).map((it, i) => (
                <RestCard key={keyOf(it)} it={it} rank={i + 2} mode={ctx.mode} onOpen={() => onOpen(keyOf(it))} />
              ))}
            </div>
            {rest.more && <div ref={rest.sentinel} className="list-sentinel" aria-hidden="true" />}
          </>
        )}
      </div>
    </section>
  );
}
