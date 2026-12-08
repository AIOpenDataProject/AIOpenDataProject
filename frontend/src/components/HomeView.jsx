import { keyOf } from '../lib/logic.js';
import SportIcon from './SportIcon.jsx';
import PlaceCard from './PlaceCard.jsx';
import ListState from './ListState.jsx';
import GroupHighlights from '../features/groups/GroupHighlights.jsx';
import { formatDistanceKm, haversineKm } from '../features/clubs/sportGroups.js';
import './HomeView.css';

const line = (children) => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{children}</svg>
);
const USERS = line(<><circle cx="9" cy="8" r="3.4" /><path d="M2.8 20a6.2 6.2 0 0 1 12.4 0M15.5 4.9a3.4 3.4 0 0 1 0 6.2M17.6 14.4a6.2 6.2 0 0 1 3.6 5.6" /></>);
const CHEVRON = line(<path d="m9 6 6 6-6 6" />);

function uniquePlaces(items, limit = Infinity) {
  const seen = new Set();
  return items.filter((it) => {
    const id = it.kind === 'ROUTE' ? `route:${it.route_id}` : `place:${it.place_id}`;
    if (seen.has(id) || seen.size >= limit) return false;
    seen.add(id);
    return true;
  });
}

// 홈 화면을 추천 API와 연동한 React 구현.
// 섹션마다 흰 블록(사이는 회색 띠). 순서: 검색 → 종목(동그라미 한 줄) → 다가오는 운동 모임 → 동네 운동 크루 → 추천 시설.
export default function HomeView({ items, counts, loading, error, onReload, onSport, onGoPlaces, onGoRec,
  onSearch, onOpen, saved, onSave, groupModel, clubModel, here, onGoGroups, likes = [] }) {
  const featured = uniquePlaces(items, 8);
  const sports = counts.slice(0, 12);
  const featuredClubs = (clubModel?.clubs || []).slice(0, 3);
  return (
    <main className="v2-scroll-page v2-home">
      <div className="v2-container">
        <section className="v2-welcome hm-block">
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
        <section className="v2-section hm-block" aria-label="운동 종목">
          <div className="v2-section-title"><h2>운동 종목</h2><button type="button" onClick={onGoPlaces}>전체보기 <span aria-hidden="true">›</span></button></div>
          {loading || error ? <ListState loading={loading} error={error} count={items.length} onReload={onReload} /> : (
            <div className="hm-stories no-scrollbar">
              {sports.map(([code, info]) => {
                const liked = likes.includes(code);
                return (
                  <button type="button" className={`hm-story${liked ? ' liked' : ''}`} key={code} onClick={() => onSport(code)} aria-label={`${info.name}${liked ? ' (관심 종목)' : ''}`}>
                    <span className="hm-ring"><span className="hm-circle"><SportIcon code={code} size={28} color="#009b95" /></span></span>
                    <strong>{info.name}</strong>
                  </button>
                );
              })}
              {!sports.length && <p className="v2-hint">표시할 운동 종목이 없습니다.</p>}
            </div>
          )}
        </section>
        <div className="hm-block hm-groups"><GroupHighlights model={groupModel} onViewAll={onGoGroups} /></div>
        {featuredClubs.length > 0 && (
          <section className="v2-section hm-block cr-section" aria-label="우리 동네 운동 크루">
            <div className="v2-section-title">
              <div><h2>우리 동네 운동 크루</h2><p>꾸준히 함께하는 정기 모임</p></div>
              <button type="button" onClick={onGoGroups}>전체보기 <span aria-hidden="true">›</span></button>
            </div>
            <div className="cr-list">
              {featuredClubs.map((club) => {
                const dist = here && club.homeSpot
                  ? formatDistanceKm(haversineKm(here.lat, here.lng, club.homeSpot.lat, club.homeSpot.lng))
                  : '';
                return (
                  <button key={club.id} type="button" className="cr-card" onClick={() => { onGoGroups(); clubModel.setOpenClubId(club.id); }}>
                    <span className="cr-main">
                      <span className={`cr-ico${club.coverImage ? ' has-img' : ''}`}>
                        {club.coverImage ? <img src={club.coverImage} alt="" /> : <SportIcon code={club.sport} size={26} color="#009b95" />}
                      </span>
                      <span className="cr-name">
                        <strong>{club.title}</strong>
                        <small>{club.regionName}{dist ? ` · ${dist}` : ''}</small>
                      </span>
                      <span className="cr-chev">{CHEVRON}</span>
                    </span>
                    <span className="cr-foot">
                      <span>{USERS}멤버 {club.memberCount}명</span>
                      <b>{club.scheduleText || '정기 모임'}</b>
                    </span>
                  </button>
                );
              })}
            </div>
          </section>
        )}
        <section className="v2-section hm-block" aria-label="추천 운동시설">
          <div className="v2-section-title">
            <h2>추천 운동시설</h2>
            <button type="button" onClick={onGoPlaces}>전체보기 <span aria-hidden="true">›</span></button>
          </div>
          {loading || error || !featured.length ? <ListState loading={loading} error={error} count={featured.length} onReload={onReload} /> : (
            <div className="hm-rail no-scrollbar">{featured.map((it) => (
              <PlaceCard key={keyOf(it)} it={it} saved={saved.includes(keyOf(it))} onOpen={onOpen} onSave={onSave} />
            ))}</div>
          )}
        </section>
      </div>
    </main>
  );
}
