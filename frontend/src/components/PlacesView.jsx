import { useEffect, useMemo, useState } from 'react';
import { keyOf, MUNIS } from '../lib/logic.js';
import ListState from './ListState.jsx';
import PlaceCard from './PlaceCard.jsx';

// main의 필터/추천 결과를 재사용하는 v2 시설 목록. 지도·추천과 동일한 선택 상태를 공유한다.
// '저장' 탭은 저장한 시설만(검색·필터 없이), '전체' 탭은 기존 검색·필터 목록.
export default function PlacesView({ items, counts, loading, error, onReload, act, onAct, filters, onFilters, onReset,
  onGoMap, onOpen, saved, onSave, savedItems = [], start = 'saved' }) {
  const [view, setView] = useState(start);
  const [search, setSearch] = useState('');
  const [limit, setLimit] = useState(24);
  useEffect(() => { setView(start); }, [start]);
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
  useEffect(() => { setLimit(24); }, [search, act, filters]);
  const reset = () => { setSearch(''); onReset(); };
  const savedView = view === 'saved';
  return (
    <main className="v2-scroll-page v2-places">
      <div className="v2-container">
        <div className="v2-places-head">
          <div><h1>운동시설</h1>{savedView
            ? <p>저장한 시설·코스 <b>{savedItems.length}</b>곳</p>
            : <p>조건에 맞는 시설·코스 <b>{filtered.length}</b>곳</p>}</div>
          <div className="v2-seg" aria-label="보기 방식"><button type="button" className="on" aria-current="page">목록</button><button type="button" onClick={onGoMap}>지도</button></div>
        </div>
        <div className="v2-seg v2-places-tabs" role="tablist" aria-label="시설 목록 종류">
          {[['saved', '저장'], ['all', '전체']].map(([id, label]) => (
            <button key={id} type="button" role="tab" aria-selected={view === id} className={view === id ? 'on' : ''} onClick={() => setView(id)}>{label}</button>
          ))}
        </div>
        {savedView ? (
          loading ? <ListState loading count={0} onReload={onReload} /> : savedItems.length ? (
            <div className="v2-places-grid">{savedItems.map((it) => <PlaceCard key={keyOf(it)} it={it} saved onOpen={onOpen} onSave={onSave} />)}</div>
          ) : (
            <div className="v2-no-results"><strong>아직 저장한 장소가 없어요</strong><p>마음에 드는 시설의 하트를 누르면 여기에 모여요.</p>
              <button type="button" onClick={() => setView('all')}>전체 시설 보기</button></div>
          )
        ) : (
          <>
            <label className="v2-searchbox" htmlFor="v2-place-search">
              <svg width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-4-4"/></svg>
              <input id="v2-place-search" type="search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="시설 이름, 주소, 종목으로 검색" />
            </label>
            <div className="v2-places-filters">
              <select aria-label="지역 선택" value={filters.muni || ''} onChange={(e) => onFilters({ ...filters, muni: e.target.value || null })}>
                <option value="">전북 전체</option>{MUNIS.map((m) => <option key={m} value={m}>{m}</option>)}
              </select>
              <div className="v2-seg" aria-label="실내 또는 실외">
                {[['ALL', '전체'], ['INDOOR', '실내'], ['OUTDOOR', '야외']].map(([v, label]) => (
                  <button key={v} type="button" className={filters.io === v ? 'on' : ''} onClick={() => onFilters({ ...filters, io: v })}>{label}</button>
                ))}
              </div>
            </div>
            <div className="v2-places-chips" aria-label="운동 종목 필터">
              <button type="button" className={act === 'ALL' ? 'on' : ''} onClick={() => onAct('ALL')}>전체</button>
              {counts.map(([code, info]) => <button type="button" key={code} className={act === code ? 'on' : ''} onClick={() => onAct(code)}>{info.name}</button>)}
            </div>
            {loading || error ? <ListState loading={loading} error={error} count={filtered.length} onReload={onReload} /> : filtered.length ? (
              <>
                <div className="v2-places-grid">{filtered.slice(0, limit).map((it) => <PlaceCard key={keyOf(it)} it={it} saved={saved.includes(keyOf(it))} onOpen={onOpen} onSave={onSave} />)}</div>
                {filtered.length > limit && <button className="v2-load-more" type="button" onClick={() => setLimit((n) => n + 24)}>더 보기 ({Math.min(limit, filtered.length)} / {filtered.length})</button>}
              </>
            ) : <div className="v2-no-results"><strong>조건에 맞는 시설이 없어요</strong><p>검색어나 필터를 변경해 보세요.</p><button type="button" onClick={reset}>필터 초기화</button></div>}
          </>
        )}
      </div>
    </main>
  );
}
