import { keyOf } from '../lib/logic.js';
import SportIcon from './SportIcon.jsx';
import PlaceCard from './PlaceCard.jsx';
import ListState from './ListState.jsx';
import GroupHighlights from '../features/groups/GroupHighlights.jsx';

function uniquePlaces(items, limit = Infinity) {
  const seen = new Set();
  return items.filter((it) => {
    const id = it.kind === 'ROUTE' ? `route:${it.route_id}` : `place:${it.place_id}`;
    if (seen.has(id) || seen.size >= limit) return false;
    seen.add(id);
    return true;
  });
}

// jimin/prototype_v2.html의 HOME 화면을 main 추천 API와 연동한 React 구현.
export default function HomeView({ items, counts, loading, error, onReload, onSport, onGoPlaces, onGoRec,
  onSearch, onOpen, saved, onSave, groupModel, onGoGroups }) {
  const featured = uniquePlaces(items, 4);
  const sports = counts.slice(0, 8);
  return (
    <main className="v2-scroll-page v2-home">
      <div className="v2-container">
        <section className="v2-welcome">
          <p className="v2-eyebrow">JEONBUK · ACTIVE LIFE</p>
          <h1>오늘, 뭐 하고 운동하지?</h1>
          <p>내 주변 운동시설을 찾고, 오늘 나에게 맞는 활동을 추천받아 보세요.</p>
          <button type="button" className="v2-searchbox v2-home-search" onClick={onSearch}>
            <svg width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-4-4"/></svg>
            <span>운동 종목, 시설, 지역을 검색해 보세요</span>
            <b>검색</b>
          </button>
          <button type="button" className="v2-recommend-teaser" onClick={onGoRec}>
            <span className="v2-teaser-symbol" aria-hidden="true">✦</span>
            <span><strong>지금 나에게 맞는 운동 추천받기</strong><small>날씨 · 거리 · 편의시설 기반 추천 결과 보기</small></span>
            <span aria-hidden="true">›</span>
          </button>
        </section>
        <section className="v2-section" aria-label="운동 종목">
          <div className="v2-section-title"><h2>운동 종목</h2><button type="button" onClick={onGoPlaces}>전체보기 <span aria-hidden="true">›</span></button></div>
          {loading || error ? <ListState loading={loading} error={error} count={items.length} onReload={onReload} /> : (
            <div className="v2-sports-grid">
              {sports.map(([code, info]) => (
                <button type="button" className="v2-sport-tile" key={code} onClick={() => onSport(code)}>
                  <span><SportIcon code={code} size={30} color="#0b4f5b" /></span>
                  <strong>{info.name}</strong>
                </button>
              ))}
              {!sports.length && <p className="v2-hint">표시할 운동 종목이 없습니다.</p>}
            </div>
          )}
        </section>
        <section className="v2-section" aria-label="추천 운동시설">
          <div className="v2-section-title">
            <div><h2>추천 운동시설</h2><p>현재 위치와 선택한 조건으로 계산한 추천 순위입니다.</p></div>
            <button type="button" onClick={onGoPlaces}>전체보기 <span aria-hidden="true">›</span></button>
          </div>
          {loading || error || !featured.length ? <ListState loading={loading} error={error} count={featured.length} onReload={onReload} /> : (
            <div className="v2-featured-grid">{featured.map((it) => (
              <PlaceCard key={keyOf(it)} it={it} saved={saved.includes(keyOf(it))} onOpen={onOpen} onSave={onSave} />
            ))}</div>
          )}
        </section>
        <GroupHighlights model={groupModel} onViewAll={onGoGroups} />
        <section className="v2-section v2-about">
          <div><span>✦</span><div><h2>전북의 운동 장소를 한눈에</h2><p>공공체육시설, 자전거 코스, 주변 편의시설을 하나의 서비스에서 확인할 수 있어요.</p></div></div>
          <button type="button" onClick={onGoPlaces}>시설 둘러보기 <span aria-hidden="true">→</span></button>
        </section>
      </div>
    </main>
  );
}
