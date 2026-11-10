// 앱 전체 상태와 화면 배치.
// 한 벌의 화면을 CSS가 폭에 따라 다르게 배치한다: 900px 미만은 스마트폰 앱(바텀시트·아래 탭바),
// 900px 이상은 왼쪽 목록 패널 + 오른쪽 지도. 그래서 PC용·모바일용 화면을 따로 만들지 않는다.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { api, cachedBikeRoute } from './lib/api.js';
import useAuth from './lib/useAuth.js';
import * as kakao from './lib/kakao.js';
import {
  DIST_ALL, DOCHEONG, EMPTY_FILTERS, filterLabels, keyOf, parseQuery, passes, slotAt, slotLabel, SLOTS, sportCounts,
} from './lib/logic.js';
import { sportInfo } from './lib/sports.js';
import Detail from './components/Detail.jsx';
import HomeView from './components/HomeView.jsx';
import PlacesView from './components/PlacesView.jsx';
import FilterModal from './components/FilterModal.jsx';
import Icon, { ICON } from './components/Icon.jsx';
import KakaoMap from './components/KakaoMap.jsx';
import ListState from './components/ListState.jsx';
import Login from './components/Login.jsx';
import MapTop from './components/MapTop.jsx';
import PermDialog from './components/PermDialog.jsx';
import Preview from './components/Preview.jsx';
import RecTab from './components/RecTab.jsx';
import Row from './components/Row.jsx';
import SavedTab from './components/SavedTab.jsx';
import SearchPanel from './components/SearchPanel.jsx';
import Sheet from './components/Sheet.jsx';
import SlotSeg from './components/SlotSeg.jsx';
import Tabbar from './components/Tabbar.jsx';
import WeatherModal from './components/WeatherModal.jsx';
import useWindowSize from './lib/useWindow.js';
import GroupsTab from './features/groups/GroupsTab.jsx';
import GroupDialogs from './features/groups/GroupDialogs.jsx';
import useGroupManager from './features/groups/useGroupManager.js';

const SAVE_KEY = 'playlist.saved.v3';

function readStorage(store, key, fallback) {
  try {
    const v = store.getItem(key);
    return v === null ? fallback : JSON.parse(v);
  } catch (e) {
    return fallback; // 사생활 보호 모드 등 저장소를 못 쓰는 경우
  }
}
function writeStorage(store, key, value) {
  try { store.setItem(key, JSON.stringify(value)); } catch (e) { /* 이번 접속 동안만 유지 */ }
}

// 닫힐 때 0.3초 동안 사라지는 애니메이션(.out)을 보여 준 뒤 없애는 화면용
function useClosable() {
  const [value, setValue] = useState(null);
  const [out, setOut] = useState(false);
  const timer = useRef(null);
  const open = useCallback((v) => { clearTimeout(timer.current); setOut(false); setValue(v); }, []);
  const close = useCallback(() => {
    setOut(true);
    timer.current = setTimeout(() => { setValue(null); setOut(false); }, 300);
  }, []);
  return [value, out, open, close];
}

export default function App() {
  const { width, height } = useWindowSize();
  const wide = width >= 900;

  /* ───── 로그인 · 기준 위치 ───── */
  const auth = useAuth();
  // 로그인한 회원 또는 '로그인 없이 둘러보기' 손님. 저장 목록·기준 위치를 이 이름으로 나눠 저장한다.
  const viewer = auth.user ? auth.user.id : auth.guest ? 'guest' : null;
  const [base, setBase] = useState(null);
  const here = base || DOCHEONG;

  /* ───── 조건 ───── */
  const [mode, setMode] = useState('WALK');
  const [slot, setSlot] = useState('now');
  const [tab, setTab] = useState('home');
  const [mapActivated, setMapActivated] = useState(false);
  const [mapReady, setMapReady] = useState(false);
  const [act, setAct] = useState('ALL');
  const [filters, setFilters] = useState(EMPTY_FILTERS);
  const [bounds, setBounds] = useState(null);
  const [showResearch, setShowResearch] = useState(false);
  const [selected, setSelected] = useState(null); // keyOf(item)
  const [mapFocus, setMapFocus] = useState(null); // 지도 준비 전의 이동 요청도 보관

  /* ───── 데이터 ───── */
  const [data, setData] = useState({ items: [], weights: {}, loading: true, error: null });
  const [weather, setWeather] = useState({});
  const [reload, setReload] = useState(0);
  const [mapMsg, setMapMsg] = useState(null);

  /* ───── 화면 ───── */
  const [saved, setSaved] = useState([]);
  useEffect(() => {
    setBase(viewer ? readStorage(sessionStorage, 'playlist.base.' + viewer, null) : null);
    setSaved(viewer ? readStorage(localStorage, SAVE_KEY + '.' + viewer, []) : []);
  }, [viewer]);
  const [sheet, setSheet] = useState(1);
  const [dragPx, setDragPx] = useState(null);
  const [detailKey, detailOut, openDetail, closeDetail] = useClosable();
  const [groupPlaceView, setGroupPlaceView] = useState(false);
  const [searchOpen, searchOut, openSearch, closeSearch] = useClosable();
  const [modal, modalOut, openModal, closeModal] = useClosable();
  const [parsed, setParsed] = useState(null);
  const [query, setQuery] = useState('');
  const [toastMsg, setToastMsg] = useState(null);
  const toastTimer = useRef(null);

  const toast = useCallback((msg) => {
    clearTimeout(toastTimer.current);
    setToastMsg({ msg, id: Date.now() });
    toastTimer.current = setTimeout(() => setToastMsg(null), 2000);
  }, []);

  const groupsState = useGroupManager({ items: data.items, toast, currentUser: auth.user, logout: auth.logout, updateInterests: auth.updateInterests });
  const needLogin = () => toast('모임 기능은 로그인 후 이용할 수 있어요');
  const groupModel = {
    ...groupsState,
    openGroup: (id) => { if (!auth.user) return needLogin(); setGroupPlaceView(false); groupsState.openGroup(id); },
    createGroup: (...args) => { if (!auth.user) return needLogin(); setGroupPlaceView(false); groupsState.createGroup(...args); },
    openCode: () => { if (!auth.user) return needLogin(); groupsState.openCode(); },
  };
  useEffect(() => { if (!detailKey) setGroupPlaceView(false); }, [detailKey]);

  // 추천 목록: 위치·시간대·이동수단이 바뀔 때만 서버에 다시 묻고, 나머지 필터는 브라우저에서 거른다
  useEffect(() => {
    if (!base) return undefined;
    let alive = true;
    setData((d) => ({ ...d, loading: true, error: null }));
    api.recommendations({ lat: base.lat, lng: base.lng, at: slotAt(slot), mode })
      .then((rec) => alive && setData({ items: rec.items, weights: rec.score_weights, loading: false, error: null }))
      .catch((e) => alive && setData({ items: [], weights: {}, loading: false, error: e.message }));
    return () => { alive = false; }; // 늦게 도착한 옛 응답은 버림
  }, [base, slot, mode, reload]);

  // 날씨: 세 시간대를 한 번에 받아 둔다 (날씨 창, 위쪽 날씨 버튼)
  useEffect(() => {
    if (!base) return undefined;
    let alive = true;
    Promise.all(SLOTS.map((s) => api.weather({ lat: base.lat, lng: base.lng, at: slotAt(s.id) })
      .catch((e) => ({ available: false, reason: e.message }))))
      .then((list) => alive && setWeather(Object.fromEntries(SLOTS.map((s, i) => [s.id, list[i]]))));
    return () => { alive = false; };
  }, [base]);

  const { items, weights, loading, error } = data;
  const byKey = useMemo(() => new Map(items.map((it) => [keyOf(it), it])), [items]);
  const results = useMemo(() => items.filter((it) => passes(it, { act, filters, bounds })), [items, act, filters, bounds]);
  const counts = useMemo(() => sportCounts(items), [items]);
  const selectedItem = (selected && byKey.get(selected)) || null;
  const curWeather = weather[slot];
  const ctx = { items, weather: curWeather, slot, mode, toast };

  /* ───── 바텀시트 높이 (스마트폰) ───── */
  const snaps = [136, Math.round(height * 0.355), Math.round(height * 0.616), Math.round(height * 0.834)];
  const sheetH = dragPx ?? snaps[sheet];

  // 초기 위치·마커 설정이 끝난 뒤 요청한 장소로 이동한다.
  useEffect(() => {
    if (!mapReady || !selectedItem || mapFocus?.key !== keyOf(selectedItem)) return;
    kakao.relayout();
    kakao.flyTo(selectedItem.lat, selectedItem.lng, 5);
    // 같은 시설의 추천 데이터가 갱신돼도 지도를 다시 이동하지 않는다.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mapReady, mapFocus, selectedItem?.place_id, selectedItem?.sport_code]);

  /* ───── 자전거 코스 점선 ───── */
  useEffect(() => {
    if (!mapReady) return undefined;
    if (!selectedItem || selectedItem.kind !== 'ROUTE') {
      kakao.hideRoute();
      return undefined;
    }
    let alive = true;
    const fit = mapFocus?.key === keyOf(selectedItem);
    cachedBikeRoute(selectedItem.route_id, { lat: here.lat, lng: here.lng, mode }).then((r) => {
      if (!alive) return;
      const pad = wide ? { top: 140, right: 80, bottom: 200, left: 60 } : { top: 150, right: 60, bottom: sheetH + 160, left: 40 };
      kakao.showRoute(r.points, sportInfo('CYCLING').color, fit, pad);
    }).catch(() => {});
    return () => { alive = false; };
    // 선택이 바뀔 때만 다시 그린다
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mapReady, selectedItem?.place_id, selectedItem?.kind, mapFocus]);

  /* ───── 동작 ───── */
  const clearMapSelection = () => {
    setMapFocus(null);
    setSelected(null);
  };

  const select = (key, fly) => {
    setMapFocus(fly ? { key } : null);
    setSelected(key);
  };

  const toggleSave = (key) => {
    const next = saved.includes(key) ? saved.filter((k) => k !== key) : [...saved, key];
    toast(saved.includes(key) ? '저장을 해제했습니다' : '저장했습니다');
    setSaved(next);
    if (viewer) writeStorage(localStorage, SAVE_KEY + '.' + viewer, next);
  };

  const changeSlot = (id) => {
    if (modal === 'weather') closeModal();
    if (id === slot) return;
    setSlot(id);
    toast(`${slotLabel(id)} 기준으로 다시 계산했습니다`);
  };

  const pickAct = (code) => {
    setAct(code);
    setSelected(null);
  };

  const resetPlaceFilters = () => {
    pickAct('ALL');
    setFilters({ ...EMPTY_FILTERS, needs: [] });
    setBounds(null);
    setShowResearch(false);
  };

  const applyBase = (b, msg) => {
    setBase(b);
    if (viewer) writeStorage(sessionStorage, 'playlist.base.' + viewer, b);
    setBounds(null);
    setShowResearch(false);
    setSelected(null);
    if (msg) toast(msg);
  };

  const askLocation = () => {
    if (!navigator.geolocation) {
      applyBase({ ...DOCHEONG }, '위치를 쓸 수 없어 전북특별자치도청 기준으로 봅니다');
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => applyBase({ lat: pos.coords.latitude, lng: pos.coords.longitude, label: '현재 위치' }, '현재 위치 기준으로 조회했습니다'),
      () => applyBase({ ...DOCHEONG }, '위치를 가져오지 못해 전북특별자치도청 기준으로 봅니다'),
      { enableHighAccuracy: true, timeout: 8000, maximumAge: 60000 },
    );
  };

  const locate = () => {
    setBounds(null);
    setShowResearch(false);
    setSelected(null);
    kakao.flyTo(here.lat, here.lng, 6);
    toast(`${here.label} 기준으로 조회했습니다`);
  };

  const research = () => {
    const b = kakao.getBounds();
    kakao.markCenter();
    setBounds(b);
    setShowResearch(false);
    if (sheet < 1) setSheet(1);
    toast(`${items.filter((it) => passes(it, { act, filters, bounds: b })).length}개 후보를 찾았습니다`);
  };

  const runQuery = (text) => {
    const q = (text || '').trim();
    if (!q) return;
    const p = parseQuery(q, items, here.label);
    setQuery(q);
    setParsed(p);
    setAct(p.act);
    setFilters(p.filters);
    setBounds(null);
    setShowResearch(false);
    setSlot(p.slot);
  };

  const showPlaceOnMap = (key) => {
    setTab('map');
    setBounds(null);
    setShowResearch(false);
    setSheet((s) => Math.min(s, 1));
    select(key, true);
  };
  const mapView = () => { closeDetail(); showPlaceOnMap(detailKey); };

  const filterCount = (filters.price !== 'ALL') + (filters.io !== 'ALL') + filters.needs.length
    + !!filters.muni + (filters.maxDist < DIST_ALL) + (mode !== 'WALK');
  const fl = filterLabels(filters, mode);
  const sheetTitle = bounds ? '이 지역의 활동' : act === 'ALL' ? '내 주변 추천' : `${counts.find(([c]) => c === act)?.[1].name || ''} 추천`;
  const mapVisible = tab === 'map';
  // 새 홈 화면에서 시작할 때 0px짜리 숨겨진 지도에 SDK를 초기화하지 않는다.
  useEffect(() => { if (mapVisible) setMapActivated(true); }, [mapVisible]);
  const listState = <ListState loading={loading} error={error} count={results.length} onReload={() => setReload((n) => n + 1)} />;
  const detailItem = detailKey && byKey.get(detailKey);

  return (
    <div className="screen">
      <section className="map-screen" hidden={!mapVisible}>
        {mapActivated && <KakaoMap
          base={here} items={results} selected={selectedItem} visible={mapVisible} wide={wide}
          onSelect={(it) => {
            if (selectedItem?.place_id === it.place_id) clearMapSelection();
            else select(keyOf(it), false);
          }}
          onBackgroundClick={clearMapSelection}
          onMoved={() => setShowResearch(true)}
          onDragStart={clearMapSelection}
          onError={setMapMsg} onReady={setMapReady}
        />}
        {mapMsg && <div className="map-msg">{mapMsg}</div>}
        <MapTop
          weather={curWeather} counts={counts} total={items.length} act={act} onAct={pickAct}
          onSearch={() => openSearch(true)} onWeather={() => openModal('weather')}
        />
        {showResearch && <button className="research" onClick={research}>이 지역에서 다시 검색</button>}
        <div className="fabs" style={{ bottom: sheetH + 12 + (selectedItem ? 136 : 0) }}>
          <button className="fab" aria-label="필터" onClick={() => openModal('filter')}>
            <Icon path={ICON.filter} size={19} />
            {filterCount > 0 && <span className="fab-badge mono">{filterCount}</span>}
          </button>
          <button className="fab" aria-label="내 위치" onClick={locate}><Icon path={ICON.locate} size={19} /></button>
        </div>
        {selectedItem && (
          <Preview
            it={selectedItem} mode={mode} base={base} saved={saved.includes(selected)} bottom={sheetH + 12}
            onSave={() => toggleSave(selected)} onOpen={() => openDetail(selected)} onClose={clearMapSelection}
          />
        )}
        <Sheet
          height={sheetH} dragging={dragPx !== null} snaps={snaps} index={sheet}
          onDrag={setDragPx} onSnap={(i) => { setSheet(i); setDragPx(null); }}
          head={(
            <div className="sheet-head">
              <div className="sheet-titles">
                <h2>{sheetTitle}</h2>
                <div className="sheet-sub">{results.length}개 후보 · {slotLabel(slot)} 기준 · {fl.length ? fl.join(' · ') : here.label}</div>
              </div>
              <SlotSeg slot={slot} onChange={changeSlot} />
            </div>
          )}
        >
          {loading || error || !results.length ? listState : results.map((it, i) => (
            <Row key={keyOf(it)} it={it} rank={i + 1} mode={mode} weather={curWeather} onOpen={() => openDetail(keyOf(it))} />
          ))}
        </Sheet>
      </section>

      {tab === 'home' && (
        <HomeView
          items={items} counts={counts} loading={loading} error={error}
          onReload={() => setReload((n) => n + 1)}
          onSport={(code) => { pickAct(code); setBounds(null); setTab('places'); }}
          onGoPlaces={() => { pickAct('ALL'); setBounds(null); setTab('places'); }}
          onGoRec={() => setTab('rec')}
          onSearch={() => {
            setBounds(null); setTab('places');
            setTimeout(() => document.getElementById('v2-place-search')?.focus(), 80);
          }} onOpen={openDetail}
          saved={saved} onSave={toggleSave} groupModel={groupModel} onGoGroups={() => setTab('groups')}
        />
      )}
      {tab === 'places' && (
        <PlacesView
          items={results} counts={counts} loading={loading} error={error}
          onReload={() => setReload((n) => n + 1)}
          act={act} onAct={pickAct} filters={filters} onFilters={setFilters} onReset={resetPlaceFilters}
          onGoMap={() => setTab('map')} onOpen={openDetail}
          saved={saved} onSave={toggleSave}
        />
      )}
      {tab === 'rec' && (
        <RecTab results={results} ctx={ctx} loading={loading} error={error} onReload={() => setReload((n) => n + 1)} onSlot={changeSlot} onOpen={openDetail} />
      )}
      {tab === 'saved' && (
        <SavedTab saved={saved} byKey={byKey} ctx={ctx} onOpen={openDetail} onToggle={toggleSave} onGoMap={() => setTab('map')} />
      )}

      {tab === 'groups' && (auth.user ? <GroupsTab model={groupModel} wide={wide} /> : (
        <section className="tab-screen gm">
          <div className="tab-head gm-head"><h1>운동 모임</h1></div>
          <div className="guest-gate">
            <h2>로그인하면 모임을 볼 수 있어요</h2>
            <p>지금은 로그인 없이 둘러보는 중이에요.<br />모임 만들기·참여는 회원 계정이 필요해요.</p>
            {auth.dbDown && <p className="member-hint">현재 서버가 데이터베이스 없이 실행 중이라 로그인할 수 없어요.</p>}
            <button type="button" className="btn-primary" onClick={auth.leaveGuest}>로그인 · 회원가입 하러 가기</button>
          </div>
        </section>
      ))}

      <Tabbar wide={wide} tab={tab} savedCount={saved.length} onTab={(next) => { groupModel.close(); setTab(next); }} />

      {detailItem && (
        <Detail
          it={detailItem} out={detailOut} ctx={ctx} base={here} weights={weights} groupModel={groupModel}
          saved={saved.includes(detailKey)} onSave={() => toggleSave(detailKey)}
          onClose={closeDetail} onMapView={mapView} onOpen={openDetail}
        />
      )}
      {searchOpen && (
        <SearchPanel
          out={searchOut} parsed={parsed} query={query} results={results} ctx={ctx} loading={loading}
          onRun={runQuery} onOpen={openDetail} onClose={closeSearch}
          onApply={() => {
            setParsed(null);
            closeSearch();
            setTab('map');
            setSheet(2);
            toast('검색 조건을 지도에 적용했습니다');
          }}
        />
      )}
      {modal === 'filter' && (
        <FilterModal
          out={modalOut} onClose={closeModal} act={act} setAct={pickAct} filters={filters} setFilters={setFilters}
          mode={mode} setMode={setMode} counts={counts} resultCount={results.length}
          onReset={() => { setAct('ALL'); setFilters(EMPTY_FILTERS); setBounds(null); setMode('WALK'); }}
          onApply={() => { closeModal(); setSelected(null); toast(`${results.length}개 후보로 좁혔습니다`); }}
        />
      )}
      {modal === 'weather' && (
        <WeatherModal out={modalOut} onClose={closeModal} weather={weather} slot={slot} baseLabel={here.label} onSlot={changeSlot} />
      )}

      <GroupDialogs model={groupModel} toast={toast} suspended={groupPlaceView && !!detailItem}
        onOpenPlace={(key) => { setGroupPlaceView(true); openDetail(key); }}
        onShowMap={(key) => {
          groupModel.close(); closeDetail(); setGroupPlaceView(false);
          setAct('ALL'); setFilters({ ...EMPTY_FILTERS, needs: [] }); showPlaceOnMap(key);
        }}
      />

      {toastMsg && <div className="toast" key={toastMsg.id}>{toastMsg.msg}</div>}

      {!viewer && <Login onLogin={auth.login} onSignup={auth.signup} onGuest={auth.enterGuest} dbDown={auth.dbDown} loading={auth.loading} error={auth.error} onRetry={auth.refresh} />}
      {viewer && !base && (
        <PermDialog onAllow={askLocation} onDeny={() => applyBase({ ...DOCHEONG }, '전북특별자치도청 기준으로 조회했습니다')} />
      )}
    </div>
  );
}
