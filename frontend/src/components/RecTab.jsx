import { keyOf, slotLabel, whyText } from '../lib/logic.js';
import SportIcon from './SportIcon.jsx';
import ListState from './ListState.jsx';
import Row from './Row.jsx';
import SlotSeg from './SlotSeg.jsx';
import useProgressive from '../lib/useProgressive.js';

// 추천 탭: 1위는 크게(hero), 나머지는 목록
export default function RecTab({ results, ctx, loading, error, onReload, onSlot, onOpen }) {
  const top = results[0];
  const rest = useProgressive(Math.max(0, results.length - 1), results);
  const empty = <ListState loading={loading} error={error} count={results.length} onReload={onReload} />;
  return (
    <section className="tab-screen rec">
      <div className="tab-head">
        <h1>지금 하기 좋은</h1>
        <p>날씨·거리·편의시설을 정해진 규칙으로 계산하고, 추천 이유를 함께 보여줍니다.</p>
      </div>
      <div className="tab-seg"><SlotSeg slot={ctx.slot} onChange={onSlot} large /></div>
      <div className="tab-body no-scrollbar">
        {loading || error || !top ? empty : (
          <>
            <div className="hero" onClick={() => onOpen(keyOf(top))}>
              <div className="hero-kicker"><SportIcon code={top.sport_code} size={14} />AI 추천 · {slotLabel(ctx.slot)} 기준 1위</div>
              <div className="hero-main">
                <div style={{ minWidth: 0 }}>
                  <div className="hero-name">{top.name}</div>
                  <div className="hero-meta">
                    {top.sport_name} · {top.distance_km}km · {top.kind === 'ROUTE' ? `${top.course_km}km 코스` : top.is_indoor ? '실내' : '야외'}
                  </div>
                </div>
                <div className="hero-score"><b>{top.score.total}</b><span>적합도</span></div>
              </div>
              <p>{whyText(top, ctx)}</p>
            </div>
            <div className="rest-label">그 외 후보 {results.length - 1}개 · 같은 입력이면 같은 점수가 재현됩니다</div>
            {results.slice(1, 1 + rest.shown).map((it, i) => (
              <Row key={keyOf(it)} it={it} rank={i + 2} mode={ctx.mode} weather={ctx.weather} onOpen={() => onOpen(keyOf(it))} />
            ))}
            {rest.more && <div ref={rest.sentinel} className="list-sentinel" aria-hidden="true" />}
          </>
        )}
      </div>
    </section>
  );
}
