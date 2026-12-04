import { keyOf } from '../lib/logic.js';
import SportIcon from './SportIcon.jsx';
import PlaceCard from './PlaceCard.jsx';
import ListState from './ListState.jsx';
import GroupHighlights from '../features/groups/GroupHighlights.jsx';
import { formatDistanceKm, haversineKm } from '../features/clubs/sportGroups.js';
import './HomeView.css';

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
// 섹션마다 흰 블록(사이는 회색 띠), 종목은 스토리처럼 동그라미 한 줄, 시설·모임은 옆으로 넘기는 카드.
export default function HomeView({ items, counts, loading, error, onReload, onSport, onGoPlaces, onGoRec,
  onSearch, onOpen, saved, onSave, groupModel, clubModel, here, onGoGroups, likes = [] }) {
  const featured = uniquePlaces(items, 8);
  const sports = counts.slice(0, 12);
  const featuredClubs = (clubModel?.clubs || []).slice(0, 6);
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
                    <span className="hm-ring"><span className="hm-circle"><SportIcon code={code} size={28} color="#0b4f5b" /></span></span>
                    <strong>{info.name}</strong>
                  </button>
                );
              })}
              {!sports.length && <p className="v2-hint">표시할 운동 종목이 없습니다.</p>}
            </div>
          )}
        </section>
        {featuredClubs.length > 0 && (
          <section className="v2-section hm-block" aria-label="추천 정기 모임">
            <div className="v2-section-title">
              <h2>우리 동네 정기 모임</h2>
              <button type="button" onClick={onGoGroups}>전체보기 <span aria-hidden="true">›</span></button>
            </div>
            <div className="cl-home-rail no-scrollbar">
              {featuredClubs.map((club) => {
                const dist = here && club.homeSpot
                  ? formatDistanceKm(haversineKm(here.lat, here.lng, club.homeSpot.lat, club.homeSpot.lng))
                  : '';
                return (
                  <button
                    key={club.id}
                    type="button"
                    className="cl-home-card"
                    onClick={() => { onGoGroups(); clubModel.setOpenClubId(club.id); }}
                  >
                    <div className="cl-home-top">
                      <span className={`cl-home-ico${club.coverImage ? ' has-img' : ''}`}>
                        {club.coverImage ? (
                          <img src={club.coverImage} alt={club.title} />
                        ) : (
                          <SportIcon code={club.sport} size={22} color="#0f6e7e" />
                        )}
                      </span>
                      <div style={{ minWidth: 0, flex: 1 }}>
                        <strong>{club.title}</strong>
                        <small>{club.regionName}{dist ? ` · ${dist}` : ''}</small>
                      </div>
                    </div>
                    <p className="cl-home-desc">{club.desc || '함께 꾸준히 운동할 이웃을 모집해요.'}</p>
                    <div className="cl-home-foot">
                      <span>멤버 {club.memberCount}명</span>
                      <b>{club.recruitingSessions > 0 ? '일정 모집 중' : (club.scheduleText || '정기 모임')}</b>
                    </div>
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
        <div className="hm-block hm-groups"><GroupHighlights model={groupModel} onViewAll={onGoGroups} /></div>
      </div>
    </main>
  );
}
