import { useEffect, useMemo, useRef, useState } from 'react';
import { actHas, keyOf, MUNIS, toggleAct } from '../lib/logic.js';
import ListState from './ListState.jsx';
import PlaceCard from './PlaceCard.jsx';
import PickerSelect from './PickerSelect.jsx';
import SlideSeg from './SlideSeg.jsx';
import { PlaceGridSkeleton } from './Skeletons.jsx';
import usePullToRefresh, { TRIGGER } from '../lib/usePullToRefresh.js';
import './filterChips.css';
import './listMotion.css';

const REGIONS = [['', '전북 전체'], ...MUNIS.map((m) => [m, m])];
const PAGE = 20; // 한 번에 이어 붙이는 개수
const SPINNER = <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" aria-hidden="true"><path d="M21 12a9 9 0 1 1-9-9" /></svg>;

// 종목 필터 칩: 고르면 색이 채워지며 앞에 체크 아이콘이 생긴다
function FilterChip({ on, label, onClick }) {
  return (
    <button type="button" className={on ? 'on' : ''} aria-pressed={on} onClick={onClick}>
      <span className="chip-check" aria-hidden="true">
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><path d="m5 12.5 4.5 4.5L19 7.5" /></svg>
      </span>
      {label}
    </button>
  );
}

// main의 필터/추천 결과를 재사용하는 v2 시설 목록. 지도·추천과 동일한 선택 상태를 공유한다.
export default function PlacesView({ items, counts, loading, error, onReload, act, onAct, filters, onFilters, onReset,
  onGoMap, onOpen, saved, onSave }) {
  const [search, setSearch] = useState('');
  const [limit, setLimit] = useState(PAGE);
  const [moreLoading, setMoreLoading] = useState(false);
  const page = useRef(null);
  const sentinel = useRef(null);
  const ptr = usePullToRefresh(onReload, loading);
  const query = search.trim().toLocaleLowerCase();
  const filtered = useMemo(() => {
    const matching = items.filter((it) => !query || [it.name, it.address, it.municipality, it.sport_name]
      .some((field) => String(field || '').toLocaleLowerCase().includes(query)));
    const seen = new Set();
    return matching.filter((it) => {
      const id = it.kind === 'ROUTE' ? `route:${it.route_id}` : `place:${it.place_id}`;
      if (seen.has(id)) return false;
      seen.add(id);
      return true;
    });
  }, [items, query]);
  useEffect(() => { setLimit(PAGE); }, [search, act, filters]);
  // 무한 스크롤: 맨 아래 표시가 보이기 직전(200px 앞)이면 작은 로딩 표시를 띄우고 다음 PAGE 개를 이어 붙인다
  const hasMore = filtered.length > limit;
  useEffect(() => {
    const el = sentinel.current;
    if (!el || !hasMore || moreLoading || typeof IntersectionObserver === 'undefined') return undefined;
    const io = new IntersectionObserver((entries) => {
      if (!entries[0].isIntersecting) return;
      io.disconnect();
      setMoreLoading(true);
    }, { root: page.current, rootMargin: '0px 0px 200px 0px' });
    io.observe(el);
    return () => io.disconnect();
  }, [hasMore, moreLoading, limit, filtered]);
  useEffect(() => {
    if (!moreLoading) return undefined;
    const t = setTimeout(() => { setLimit((n) => n + PAGE); setMoreLoading(false); }, 350);
    return () => clearTimeout(t);
  }, [moreLoading]);
  // 조건이 바뀔 때마다 목록을 새로 그려 나타나는 모션을 다시 재생한다 (처음 열 때는 그대로)
  const listKey = `${act}|${filters.io}|${filters.muni || ''}|${query}`;
  const firstKey = useRef(listKey);
  const reset = () => { setSearch(''); onReset(); };
  return (
    <main className="v2-scroll-page v2-places" ref={page} {...ptr.handlers}>
      <div className={`ptr${ptr.refreshing ? ' spin' : ''}${ptr.pull === 0 || ptr.refreshing ? ' settle' : ''}`} aria-hidden={!ptr.refreshing}
        role={ptr.refreshing ? 'status' : undefined} aria-label={ptr.refreshing ? '새로고침 중' : undefined}>
        <span className="ptr-dot" style={{ transform: `translateY(${ptr.pull}px)`, opacity: ptr.pull ? Math.min(1, ptr.pull / TRIGGER) : 0 }}>
          <span style={{ display: 'grid', transform: ptr.refreshing ? undefined : `rotate(${ptr.pull * 5}deg)` }}>{SPINNER}</span>
        </span>
      </div>
      <div className="v2-container">
        <div className="v2-places-head">
          <div><h1>운동시설</h1><p>{loading ? '시설을 불러오는 중이에요' : <>조건에 맞는 시설·코스 <b>{filtered.length}</b>곳</>}</p></div>
          <div className="v2-seg" aria-label="보기 방식"><button type="button" className="on" aria-current="page">목록</button><button type="button" onClick={onGoMap}>지도</button></div>
        </div>
        <label className="v2-searchbox" htmlFor="v2-place-search">
          <svg width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-4-4"/></svg>
          <input id="v2-place-search" type="search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="시설 이름, 주소, 종목으로 검색" />
        </label>
        <div className="v2-places-filters">
          <PickerSelect label="지역" value={filters.muni || ''} options={REGIONS} onChange={(v) => onFilters({ ...filters, muni: v || null })} />
          <SlideSeg label="실내 또는 실외" value={filters.io} options={[['ALL', '전체'], ['INDOOR', '실내'], ['OUTDOOR', '야외']]}
            onChange={(v) => onFilters({ ...filters, io: v })} />
        </div>
        <div className="v2-places-chips" aria-label="운동 종목 필터">
          <FilterChip on={act === 'ALL'} label="전체" onClick={() => onAct('ALL')} />
          {counts.map(([code, info]) => <FilterChip key={code} on={actHas(act, code)} label={info.name} onClick={() => onAct(toggleAct(act, code))} />)}
        </div>
        {loading || error ? <ListState loading={loading} error={error} count={filtered.length} onReload={onReload} skeleton={<PlaceGridSkeleton />} /> : filtered.length ? (
          <>
            <div key={listKey} className={`v2-places-grid${listKey !== firstKey.current ? ' refresh' : ' content-in'}`}>{filtered.slice(0, limit).map((it) => <PlaceCard key={keyOf(it)} it={it} saved={saved.includes(keyOf(it))} onOpen={onOpen} onSave={onSave} />)}</div>
            {hasMore ? (
              <>
                <div ref={sentinel} className="list-sentinel" aria-hidden="true" />
                {moreLoading && <div className="more-loader" role="status" aria-label="더 불러오는 중">{SPINNER}</div>}
              </>
            ) : <p className="list-end">마지막 시설입니다</p>}
          </>
        ) : <div className="v2-no-results"><strong>조건에 맞는 시설이 없어요</strong><p>검색어나 필터를 변경해 보세요.</p><button type="button" onClick={reset}>필터 초기화</button></div>}
      </div>
    </main>
  );
}
