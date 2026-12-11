// 앱 전체 상태와 화면 배치.
// 한 벌의 화면을 CSS가 폭에 따라 다르게 배치한다: 900px 미만은 스마트폰 앱(바텀시트·아래 탭바),
// 900px 이상은 왼쪽 목록 패널 + 오른쪽 지도. 그래서 PC용·모바일용 화면을 따로 만들지 않는다.
import MapWeatherButton from './features/map/MapWeatherButton.jsx';
import { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { cachedBikeRoute } from './lib/api.js';
import useAuth from './lib/useAuth.js';
import useBackClose from './lib/useBackClose.js';
import * as kakao from './lib/kakao.js';
import {
  actCodes, DIST_ALL, DOCHEONG, EMPTY_FILTERS, filterLabels, keyOf, parseQuery, passes, slotAt, slotLabel, sportCounts,
} from './lib/logic.js';
import { sportInfo } from './lib/sports.js';
import HomeView from './components/HomeView.jsx';
import './components/PickerSelect.css';
import Icon, { ICON } from './components/Icon.jsx';
import KakaoMap from './components/KakaoMap.jsx';
import ListState from './components/ListState.jsx';
import useProgressive from './lib/useProgressive.js';
import Login from './components/Login.jsx';
import MapTop from './components/MapTop.jsx';
import PermDialog from './components/PermDialog.jsx';
import Preview from './components/Preview.jsx';
import Row from './components/Row.jsx';
import EditableList, { EditToggleButton } from './components/EditableList.jsx';
import Sheet from './components/Sheet.jsx';
import SlotSeg from './components/SlotSeg.jsx';
import TabPill from './components/TabPill.jsx';
import Tabbar from './components/Tabbar.jsx';
import useWindowSize from './lib/useWindow.js';
import useGroupManager from './features/groups/useGroupManager.js';
import useClubManager from './features/clubs/clubStore.js';
import './features/clubs/clubs.css';
import './features/clubs/hub.css';
import { GUEST_USER } from './features/groups/localActivity.js';
import './features/profile/profile.css';
import { meetPlace, publicGroups } from './features/groups/logic.js';
import MapFeatures from './features/map/MapFeatures.jsx';
import LongPressHint from './features/map/LongPressHint.jsx';
import useMapTools from './features/map/useMapTools.js';
import useSavedGroups, { SavedIconGlyph } from './features/map/savedGroups.js';
import useCurrentLocation from './features/map/useCurrentLocation.js';
import useLocationRecommendations from './features/map/useLocationRecommendations.js';
import './features/settings/settings.css';
import { readGuestLikes, writeGuestLikes } from './features/settings/homeLocation.js';
import { useSettingsRequest } from './features/settings/openSettings.js';
import usePersonalization from './features/settings/usePersonalization.js';
import MapSavedEmpty from './features/settings/MapSavedEmpty.jsx';
import { likedItemsFirst, likesFirst } from './features/settings/personalize.js';
import './components/palette.css'; // 색 균형(검정·빨강·청록 역할 나눔) — 다른 CSS 뒤에 불러온다
import './components/switch.css'; // 켜고 끄는 스위치(손잡이 미끄러짐)

// 첫 화면에 필요 없는 탭·모달·정기모임 화면은 열 때 나눠 불러온다
const Detail = lazy(() => import('./components/Detail.jsx'));
const PlacesView = lazy(() => import('./components/PlacesView.jsx'));
const FilterModal = lazy(() => import('./components/FilterModal.jsx'));
const RecTab = lazy(() => import('./components/RecTab.jsx'));
const SearchPanel = lazy(() => import('./components/SearchPanel.jsx'));
const WeatherModal = lazy(() => import('./components/WeatherModal.jsx'));
const GroupDialogs = lazy(() => import('./features/groups/GroupDialogs.jsx'));
const ClubsHub = lazy(() => import('./features/clubs/ClubsHub.jsx'));
const ClubDetail = lazy(() => import('./features/clubs/ClubDetail.jsx'));
const ClubForm = lazy(() => import('./features/clubs/ClubForm.jsx'));
const ClubSessionForm = lazy(() => import('./features/clubs/ClubSessionForm.jsx'));
const MapPickBar = lazy(() => import('./features/groups/MapPickBar.jsx'));
const MeetupCreateChooser = lazy(() => import('./features/groups/MeetupCreateChooser.jsx'));
const PlaceGroupsSheet = lazy(() => import('./features/groups/PlaceGroupsSheet.jsx'));
const ProfileTab = lazy(() => import('./features/profile/ProfileTab.jsx'));
const SavedGroupPickerModal = lazy(() => import('./features/map/SavedGroupPickerModal.jsx'));
const SettingsDialog = lazy(() => import('./features/settings/SettingsDialog.jsx'));

const EMPTY_ITEMS = [];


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
  useBackClose(Boolean(value) && !out, close);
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
  const [mapPinsVisible, setMapPinsVisible] = useState(false);
  const [filters, setFilters] = useState(EMPTY_FILTERS);
  const [bounds, setBounds] = useState(null);
  const [showResearch, setShowResearch] = useState(false);
  const [selected, setSelected] = useState(null); // keyOf(item)
  const [mapFocus, setMapFocus] = useState(null); // 지도 준비 전의 이동 요청도 보관

  /* ───── 데이터 ───── */
  const [reload, setReload] = useState(0);
  const { data, weather } = useLocationRecommendations({ viewer, base, slot, mode, reload });
  const [mapMsg, setMapMsg] = useState(null);

  /* ───── 화면 ───── */
  const personal = usePersonalization({ viewer, member: !!auth.user });
  const { saved, home } = personal; // 설정의 기본 위치 (새 탭에서 base 의 처음 값)
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [guestLikes, setGuestLikes] = useState(readGuestLikes); // 둘러보기의 관심 종목 (이 브라우저에만)
  const [mapSaved, setMapSaved] = useState(true); // 지도 위 '저장' 칩: 지도 탭을 열면 기본으로 눌린 상태
  // 지도 탭을 떠나면 다시 '저장'으로. ('지도에서 보기'처럼 전체로 바꾸고 바로 지도로 오는 경우는 그대로 둔다)
  useEffect(() => { if (tab !== 'map') setMapSaved(true); }, [tab]);
  useSettingsRequest(useCallback(() => setSettingsOpen(true), []));
  useBackClose(settingsOpen && Boolean(viewer), () => setSettingsOpen(false));
  useEffect(() => {
    if (!personal.ready) return;
    const h = home;
    const session = viewer ? readStorage(sessionStorage, 'playlist.base.' + viewer, null) : null;
    setBase(session || (h?.kind === 'fixed' ? { lat: h.lat, lng: h.lng, label: h.label } : null));
    if (!session && h?.kind === 'gps') askLocation();

    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [viewer, personal.ready]);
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

  const toast = useCallback((msg, action = null) => {
    clearTimeout(toastTimer.current);
    const text = String(msg ?? '');
    setToastMsg({ msg: text, action, id: Date.now() });
    // 문구 길이에 따라 2~6초 사이로 유지해 긴 오류 안내도 읽을 수 있게 한다
    const baseMs = Math.min(6000, Math.max(2000, text.length * 80));
    const ms = action ? Math.max(4500, baseMs) : baseMs;
    toastTimer.current = setTimeout(() => setToastMsg(null), ms);
  }, []);

  useEffect(() => { if (personal.error) toast('저장 정보를 불러오지 못했어요'); }, [personal.error, toast]);
  useEffect(() => { if (auth.migrated) toast(`저장한 ${auth.migrated.n}곳을 계정으로 옮겼어요`); }, [auth.migrated, toast]);

  // 모임 기능 사용자: 회원이면 서버 계정, 둘러보기 중이면 체험용 손님(모임은 이 브라우저에만 저장)
  const groupUser = auth.user || (auth.guest ? GUEST_USER : null);
  const groupsState = useGroupManager({
    items: data.items, toast, currentUser: groupUser, local: !auth.user && auth.guest,
    logout: auth.user ? auth.logout : auth.leaveGuest, updateInterests: auth.updateInterests,
  });
  const clubModel = useClubManager({
    currentUser: groupUser, local: !auth.user && auth.guest, toast,
    refreshGroups: groupsState.refresh,
  });
  const myJoinedClubs = useMemo(
    () => (groupUser ? clubModel.clubs.filter((c) => (c.myStatus === 'HOST' || c.myStatus === 'JOINED') && c.status !== 'CLOSED') : []),
    [groupUser, clubModel.clubs],
  );
  const [meetupChooser, setMeetupChooser] = useState(null); // { lat, lng, name }
  const [clubSessionDraft, setClubSessionDraft] = useState(null); // { club, place }
  useBackClose(Boolean(meetupChooser), () => setMeetupChooser(null));
  useBackClose(Boolean(clubSessionDraft), () => setClubSessionDraft(null));
  useEffect(() => { setMeetupChooser(null); setClubSessionDraft(null); }, [viewer]);
  const needLogin = () => toast('로그인 후 이용할 수 있어요');
  const groupModel = {
    ...groupsState,
    openGroup: (id) => { if (!groupUser) return needLogin(); setGroupPlaceView(false); groupsState.openGroup(id); },
    createGroup: (...args) => { if (!groupUser) return needLogin(); setGroupPlaceView(false); groupsState.createGroup(...args); },
    createGroupAt: (point) => { if (!groupUser) return needLogin(); setGroupPlaceView(false); groupsState.createGroupAt(point); },
    openCode: () => { if (!groupUser) return needLogin(); groupsState.openCode(); },
  };
  useEffect(() => { if (!detailKey) setGroupPlaceView(false); }, [detailKey]);

  const { items, weights, loading, error } = data;
  const byKey = useMemo(() => new Map(items.map((it) => [keyOf(it), it])), [items]);
  const results = useMemo(() => items.filter((it) => passes(it, { act, filters, bounds })), [items, act, filters, bounds]);
  const counts = useMemo(() => sportCounts(items), [items]);
  const selectedItem = (selected && byKey.get(selected)) || null;
  const curWeather = weather[slot];
  const ctx = { items, weather: curWeather, slot, mode, toast };

  /* ───── 바텀시트 높이 (스마트폰) ───── */
  // 가장 낮은 높이(30px)는 손잡이만 남기고 아래 탭바 바로 위까지 접은 상태
  // 시트 높이 단계: 접힘 · 처음(제목 + 그룹 탭 + 저장한 장소 1개가 보이는 고정 높이) · 중간 · 크게
  const SHEET_PEEK = 198;
  const snaps = [30, Math.min(SHEET_PEEK, Math.round(height * 0.5)), Math.round(height * 0.616), Math.round(height * 0.834)];
  const sheetH = dragPx ?? snaps[sheet];

  // 초기 위치·마커 설정이 끝난 뒤 요청한 장소로 이동한다.
  useEffect(() => {
    if (!mapReady || !selectedItem || mapFocus?.key !== keyOf(selectedItem)) return;
    kakao.relayout();
    kakao.flyTo(selectedItem.lat, selectedItem.lng, 5);
    // 같은 시설의 추천 데이터가 갱신돼도 지도를 다시 이동하지 않는다.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mapReady, mapFocus, selectedItem?.place_id, selectedItem?.sport_code]);

  /* ───── 모임 위치: 지도에서 고르기 · 모임 위치 보기 ───── */
  const picking = !!groupModel.mapPick;
  const [pickPoint, setPickPoint] = useState(null); // 고르는 중에 지도에서 누른 지점 {lat, lng}
  // 지도 위 핀 {lat, lng, label, dropped}: 모임 상세의 '지도에서 보기' 위치, 또는 지도 빈 곳을 눌러 꽂은 지점(dropped)
  const [pin, setPin] = useState(null);
  const [groupsSheet, setGroupsSheet] = useState(false); // 마커 카드에서 연 '이 장소의 운동 모임' 시트
  useEffect(() => { setGroupsSheet(false); }, [selected]);
  useBackClose(groupsSheet && Boolean(selectedItem), () => setGroupsSheet(false));
  const pickReturnTab = useRef('groups');
  useEffect(() => {
    setPickPoint(null);
    if (!picking) return;
    // 고르기 시작: 지도 화면으로 가서 열려 있던 선택·핀을 정리한다
    pickReturnTab.current = tab === 'map' ? 'groups' : tab;
    setPin(null); setSelected(null); setMapFocus(null);
    setTab('map');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [picking]);
  const shownPin = picking ? (pickPoint && { ...pickPoint, label: '여기서 모여요' }) : pin;
  useEffect(() => {
    if (!mapReady) return;
    if (!shownPin) { kakao.clearPin(); return; }
    kakao.setPin(shownPin.lat, shownPin.lng, shownPin.label, { drop: !picking && !!shownPin.dropped });
    if (!picking && !shownPin.dropped) { kakao.relayout(); kakao.flyTo(shownPin.lat, shownPin.lng, 4); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mapReady, shownPin?.lat, shownPin?.lng, shownPin?.label, shownPin?.dropped]);
  const finishPick = (point) => { groupModel.finishMapPick(point); setTab(pickReturnTab.current); };
  const cancelPick = () => { groupModel.cancelMapPick(); setTab(pickReturnTab.current); };
  useBackClose(picking, cancelPick);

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

  const savedGroups = useSavedGroups(viewer);
  const [savePickKey, setSavePickKey] = useState(null);
  const [iconEditTarget, setIconEditTarget] = useState(null); // { key, name }
  useBackClose(Boolean(savePickKey), () => setSavePickKey(null));
  useBackClose(Boolean(iconEditTarget), () => setIconEditTarget(null));
  const [addingSheetGroup, setAddingSheetGroup] = useState(false);
  const [sheetGroupName, setSheetGroupName] = useState('');
  const [sheetEditing, setSheetEditing] = useState(false);

  const addSheetGroup = () => {
    const created = savedGroups.createGroup(sheetGroupName);
    if (!created) return;
    savedGroups.setActiveGroup(created.id);
    setSheetGroupName('');
    setAddingSheetGroup(false);
    toast(`'${created.name}' 그룹을 만들었어요`);
  };

  const toggleSave = async (key) => {
    try {
      if (saved.includes(key)) {
        await personal.toggleSaved(key);
        savedGroups.removeItem(key);
        toast('저장을 해제했습니다');
      } else {
        setSavePickKey(key);
      }
    } catch (e) { toast(e.message); }
  };

  const confirmSaveToGroup = async (groupId, iconId) => {
    const key = savePickKey;
    setSavePickKey(null);
    if (!key) return;
    try {
      await personal.toggleSaved(key);
      savedGroups.assignItem(key, groupId, iconId);
      toast('장소를 저장했어요.');
    } catch (e) { toast(e.message); }
  };

  const deleteSavedPlace = async (key) => {
    const prevIndex = saved.indexOf(key);
    if (prevIndex < 0) return;
    const prevGroup = savedGroups.groupOf(key);
    const prevIcon = savedGroups.iconOf(key);
    try {
      await personal.removeSaved(key);
      savedGroups.removeItem(key);
      toast('삭제했어요', {
        label: '되돌리기',
        onClick: async () => {
          try {
            await personal.restoreSaved(key, prevIndex);
            savedGroups.assignItem(key, prevGroup, prevIcon);
          } catch (e) { toast(e.message); }
        },
      });
    } catch (e) { toast(e.message); }
  };

  const changeSlot = (id) => {
    if (modal === 'weather') closeModal();
    if (id === slot) return;
    setSlot(id);
    toast(`${slotLabel(id)} 기준으로 바꿨어요`);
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

  const location = useCurrentLocation({ viewer, base, toast, onLocation: (next, message) => { setPin(null); applyBase(next, message); setReload((n) => n + 1); } });
  const askLocation = location.request;
  const locate = location.request;

  const research = () => {
    const b = kakao.getBounds();
    kakao.markCenter();
    setBounds(b);
    setShowResearch(false);
    setMapSaved(false);
    setMapPinsVisible(true); // 찾은 후보를 지도에도 표시
    if (sheet < 1) setSheet(1);
    toast(`${items.filter((it) => passes(it, { act, filters, bounds: b })).length}곳을 찾았어요`);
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
    setMapPinsVisible(true);
    setMapSaved(false);
    setTab('map');
    setBounds(null);
    setShowResearch(false);
    setSheet((s) => Math.min(s, 1));
    select(key, true);
  };
  const mapView = () => { closeDetail(); showPlaceOnMap(detailKey); };
  const saveHome = async (h) => {
    await personal.saveHome(h);
    if (h.kind === 'gps') askLocation();
    else applyBase({ lat: h.lat, lng: h.lng, label: h.label }, `${h.label} 기준으로 볼게요`);
  };

  const filterCount = (filters.price !== 'ALL') + (filters.io !== 'ALL') + filters.needs.length
    + !!filters.muni + (filters.maxDist < DIST_ALL) + (mode !== 'WALK');
  const fl = filterLabels(filters, mode);
  const actNames = actCodes(act).map((code) => counts.find(([c]) => c === code)?.[1].name).filter(Boolean);
  const sheetTitle = bounds ? '이 지역의 활동' : act === 'ALL' ? '내 주변 추천'
    : `${actNames[0] || ''}${actNames.length > 1 ? ` 외 ${actNames.length - 1}개` : ''} 추천`;
  const mapVisible = tab === 'map';
  // 새 홈 화면에서 시작할 때 0px짜리 숨겨진 지도에 SDK를 초기화하지 않는다.
  useEffect(() => { if (mapVisible) setMapActivated(true); else setPin(null); }, [mapVisible]);
  const listState = <ListState loading={loading} error={error} count={results.length} onReload={() => setReload((n) => n + 1)} />;
  const detailItem = detailKey && byKey.get(detailKey);
  const mapTools = useMapTools({
    viewer, member: !!auth.user, visible: mapVisible, picking, toast,
  });

  const toggleMapAct = (code) => {
    const visible = !mapPinsVisible || mapSaved || act !== code; // 지도 칩은 한 종목만 고른다

    setMapPinsVisible(visible);
    setMapSaved(false);
    mapTools.close();
    clearMapSelection();
    setPin(null);

    if (visible) pickAct(code);
  };

  const toggleMapSaved = () => {
    setMapPinsVisible(!mapPinsVisible || !mapSaved);
    setMapSaved(true);
    mapTools.close();
    clearMapSelection();
    setPin(null);
  };

  const mapItems = useMemo(
    () => (mapSaved
      ? saved
          .map((k) => byKey.get(k))
          .filter((it) => it
            && (savedGroups.activeGroup === 'ALL' || savedGroups.groupOf(keyOf(it)) === savedGroups.activeGroup)
            && passes(it, { act: 'ALL', filters, bounds }))
      : results),
    [mapSaved, saved, byKey, savedGroups.activeGroup, savedGroups.groupOf, filters, bounds, results],
  );
  // 바텀시트를 끌 때(dragPx 갱신) 배열 참조가 바뀌어 카카오맵 마커를 매번 다시 그리지 않도록 고정한다.
  const kakaoItems = useMemo(
    () => (picking ? results : (mapPinsVisible ? mapItems : EMPTY_ITEMS)),
    [picking, results, mapPinsVisible, mapItems],
  );
  // 전체 목록(수백 줄)은 나눠 그린다. 저장 목록은 짧아서 그대로.
  const mapList = useProgressive(mapItems.length, mapSaved ? 'saved' : results);

  const savedPinsInSheet = mapSaved
    ? mapTools.pins.filter((p) => {
        const pk = `pin:${Number(p.lat).toFixed(5)},${Number(p.lng).toFixed(5)}`;
        return savedGroups.activeGroup === 'ALL' || savedGroups.groupOf(pk) === savedGroups.activeGroup;
      })
    : [];
  const savedTotalInSheet = mapSaved ? (mapItems.length + savedPinsInSheet.length) : 0;
  useEffect(() => {
    if (!mapVisible || !mapSaved || savedTotalInSheet === 0) setSheetEditing(false);
  }, [mapVisible, mapSaved, savedTotalInSheet]);

  const deleteSavedPin = async (pinItem) => {
    const prevIndex = mapTools.pins.findIndex((item) => item.id === pinItem.id);
    if (prevIndex < 0) return;
    const ok = await mapTools.remove(pinItem.id, { silent: true });
    if (ok) {
      toast('삭제했어요', {
        label: '되돌리기',
        onClick: () => { mapTools.restore(pinItem, prevIndex); },
      });
    }
  };

  const likes = auth.user ? auth.user.likes || [] : guestLikes;

  return (
    <div className="screen">
      <section className="map-screen" hidden={!mapVisible}>
        {mapActivated && <KakaoMap
          base={here}
          items={kakaoItems}
          selected={selectedItem}
          visible={mapVisible}
          wide={wide}
          onSelect={(it) => {
            if (picking) {
              // 고르는 중에 시설 아이콘을 누르면 그 시설을 모임 장소로 정한다
              if (it.kind === 'ROUTE') toast('자전거 코스는 번개 모임 장소로 고를 수 없어요');
              else finishPick({ placeId: it.place_id });
              return;
            }
            mapTools.close();
            if (pin?.dropped) setPin(null);
            if (selectedItem?.place_id === it.place_id) clearMapSelection();
            else select(keyOf(it), false);
          }}
          onBackgroundClick={(point) => {
            if (picking) {
              setPickPoint(point);
              return;
            }

            // 짧은 탭은 위치를 고르지 않고, 열려 있던 선택·팝업만 닫는다 (지도 탐색 중 실수로 핀이 꽂히지 않게)
            mapTools.close();
            clearMapSelection();
            setPin(null);
          }}
          // 길게 누르기(모바일) · 오른쪽 클릭(데스크톱)으로만 위치를 고른다. 임시 핀은 하나만, 새로 고르면 옮겨진다.
          onBackgroundLongPress={(point) => {
            if (picking) {
              setPickPoint(point);
              return;
            }

            mapTools.close();
            clearMapSelection();
            setPin({
              ...point,
              label: '선택한 위치',
              dropped: true,
            });
          }}
          onMoved={() => setShowResearch(true)}
          onError={setMapMsg} onReady={setMapReady}
        />}
        {mapMsg && <div className="map-msg">{mapMsg}</div>}
        <LongPressHint active={mapVisible && mapReady && !picking && !mapMsg} top={wide ? 92 : 'calc(var(--top, 0px) + 128px)'} />
        <MapFeatures tools={mapTools} savedGroups={savedGroups} viewer={viewer} visible={mapVisible} ready={mapReady} picking={picking}
          point={pin?.dropped ? pin : null} base={here} weather={curWeather} locating={location.loading}
          showResearch={showResearch} sheetHeight={sheetH} wide={wide} onClearPoint={() => setPin(null)}
          onActivate={() => { clearMapSelection(); setPin(null); }}
          onCreateGroup={(target) => {
            if (!target) return;
            setPin(null);
            mapTools.close();
            setMeetupChooser({ lat: target.lat, lng: target.lng, name: target.name || '' });
          }} />
        {picking && <Suspense fallback={null}><MapPickBar point={pickPoint} places={groupModel.places} onConfirm={() => finishPick(pickPoint)} onCancel={cancelPick} /></Suspense>}
        {!picking && <MapTop
          weather={curWeather}
          counts={likesFirst(counts, likes)}
          total={items.length}
          act={mapPinsVisible ? act : null}
          onAct={toggleMapAct}
          savedOn={mapPinsVisible && mapSaved}
          savedCount={saved.length + mapTools.pins.length}
          onSaved={toggleMapSaved}
          onSearch={() => openSearch(true)} onWeather={() => openModal('weather')}
        />}
        {!picking && showResearch && <button className="research" onClick={research}>이 지역에서 다시 검색</button>}
        {!picking && (
          <div className="fabs" style={{ bottom: sheetH + 12 + (selectedItem ? 136 : pin?.dropped && !mapTools.panel ? 150 : 0) }}>
            <MapWeatherButton
              weather={weather.now}
              baseLabel={here.label}
              onClick={() => openModal('weather')}
            />
            <button className="fab" aria-label="필터" onClick={() => openModal('filter')}>
              <Icon path={ICON.filter} size={19} />
              {filterCount > 0 && <span className="fab-badge mono">{filterCount}</span>}
            </button>
            {/* 길게 누르기가 어려운 경우(키보드 등): 지도 가운데를 위치로 고른다 */}
            <button className="fab" aria-label="지도 가운데를 위치로 선택" title="지도 가운데를 위치로 선택" onClick={() => {
              const c = kakao.centerPoint();
              if (!c) return;
              mapTools.close(); clearMapSelection();
              setPin({ ...c, label: '선택한 위치', dropped: true });
            }}>
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M12 21.5S5 15 5 10a7 7 0 0 1 14 0c0 5-7 11.5-7 11.5z" /><path d="M12 7v6M9 10h6" />
              </svg>
            </button>
            <button className="fab" aria-label="내 위치" disabled={location.loading} onClick={() => { mapTools.close(); locate(); }}><Icon path={ICON.locate} size={19} /></button>
          </div>
        )}
        {!picking && selectedItem && (
          <Preview
            key={selectedItem.place_id}
            it={selectedItem} mode={mode} base={base} saved={saved.includes(selected)} bottom={sheetH + 12}
            onSave={() => toggleSave(selected)} onOpen={() => openDetail(selected)} onClose={clearMapSelection}
            groupCount={publicGroups(groupModel.groups, groupModel.now, { placeId: selectedItem.place_id }).length}
            onGroups={() => setGroupsSheet(true)}
          />
        )}
        {!picking && <Sheet
          height={sheetH} dragging={dragPx !== null} snaps={snaps} index={sheet}
          onDrag={setDragPx} onSnap={(i) => { setSheet(i); setDragPx(null); }}
          head={(
            <div className="sheet-head" style={mapSaved ? { flexDirection: 'column', alignItems: 'stretch', gap: 10 } : undefined}>
              <div className={mapSaved ? 'sg-sheet-top' : 'sheet-titles'}>
                <div className="sheet-titles">
                  <h2>{mapSaved ? '저장한 장소' : sheetTitle}</h2>
                  <div className="sheet-sub">
                    {mapSaved
                      ? `${mapItems.length + savedPinsInSheet.length}곳 · 그룹별로 모아보기`
                      : `${mapItems.length}개 후보 · ${slotLabel(slot)} 기준 · ${fl.length ? fl.join(' · ') : here.label}`}
                  </div>
                </div>
                {mapSaved && (
                  <div className="sg-sheet-actions">
                    {savedTotalInSheet > 0 && (
                      <EditToggleButton
                        editing={sheetEditing}
                        onToggle={() => {
                          setSheetEditing((v) => !v);
                          setAddingSheetGroup(false);
                        }}
                      />
                    )}
                    {!sheetEditing && (
                      <button
                        type="button"
                        className="cl-ghost-sm"
                        onClick={() => setAddingSheetGroup((v) => !v)}
                      >
                        + 새 그룹
                      </button>
                    )}
                  </div>
                )}
              </div>
              {mapSaved && addingSheetGroup && (
                <div className="sg-new-row">
                  <input
                    className="cl-input"
                    value={sheetGroupName}
                    maxLength={20}
                    autoFocus
                    placeholder="새 그룹 이름 (예: 러닝 코스)"
                    onChange={(e) => setSheetGroupName(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') { e.preventDefault(); addSheetGroup(); }
                    }}
                  />
                  <button type="button" className="btn-primary sg-add-btn" disabled={!sheetGroupName.trim()} onClick={addSheetGroup}>
                    추가
                  </button>
                </div>
              )}
              {mapSaved ? (
                <div className="tp-scroll-wrap no-scrollbar">
                  <TabPill
                    ariaLabel="저장 그룹 선택"
                    compact
                    tone="green"
                    value={savedGroups.activeGroup}
                    onChange={savedGroups.setActiveGroup}
                    options={[
                      { value: 'ALL', label: '전체' },
                      ...savedGroups.groups.map((g) => ({ value: g.id, label: g.name })),
                    ]}
                  />
                </div>
              ) : (
                <SlotSeg slot={slot} onChange={changeSlot} />
              )}
            </div>
          )}
        >
          {mapSaved && !loading && !error && !mapItems.length && !savedPinsInSheet.length ? <MapSavedEmpty onAll={() => setMapSaved(false)} />
            : loading || error || (!mapItems.length && !savedPinsInSheet.length) ? listState : mapSaved ? <>
              <EditableList
                className="ed-card-list"
                ariaLabel="저장한 위치 목록"
                items={savedPinsInSheet}
                getKey={(p) => p.id}
                getLabel={(p) => p.name}
                editing={sheetEditing}
                onReorder={mapTools.reorder}
                onDelete={deleteSavedPin}
                renderItem={(p) => {
                  const pk = `pin:${Number(p.lat).toFixed(5)},${Number(p.lng).toFixed(5)}`;
                  return (
                    <div className="sg-pin-row">
                      <button
                        type="button"
                        className={`sg-pin-thumb${p.photo ? ' has-photo' : ''}`}
                        aria-label={`${p.name} 아이콘 변경`}
                        title="아이콘 변경"
                        onClick={() => setIconEditTarget({ key: pk, name: p.name })}
                      >
                        {p.photo ? (
                          <img src={p.photo} alt="" />
                        ) : (
                          <span className="sg-pin-dot" aria-hidden="true">
                            <SavedIconGlyph id={savedGroups.iconOf(pk)} size={18} color="currentColor" fill="currentColor" />
                          </span>
                        )}
                      </button>
                      <button
                        type="button"
                        className="sg-pin-hit"
                        onClick={() => {
                          clearMapSelection();
                          setPin(null);
                          mapTools.select(p);
                          kakao.flyTo(p.lat, p.lng, 4);
                          if (sheet > 1) setSheet(1);
                        }}
                      >
                        <span className="row-main">
                          <span className="row-meta">
                            <SavedIconGlyph id={savedGroups.iconOf(pk)} size={13} color="currentColor" fill="currentColor" />
                            <span className="act">{savedGroups.groupNameOf(pk)}</span>
                          </span>
                          <span className="row-name">{p.name}</span>
                          {p.memo && <span className="row-summary">{p.memo}</span>}
                        </span>
                      </button>
                    </div>
                  );
                }}
              />
              <EditableList
                ariaLabel="저장한 시설 목록"
                items={mapItems}
                getKey={keyOf}
                getLabel={(it) => it.name}
                editing={sheetEditing}
                onReorder={personal.reorderSaved}
                onDelete={(it) => deleteSavedPlace(keyOf(it))}
                renderItem={(it, i) => (
                  <Row it={it} rank={i + 1} mode={mode} weather={curWeather} onOpen={() => openDetail(keyOf(it))} />
                )}
              />
            </> : <>
              {mapItems.slice(0, mapList.shown).map((it, i) => (
                <Row key={keyOf(it)} it={it} rank={i + 1} mode={mode} weather={curWeather} onOpen={() => openDetail(keyOf(it))} />
              ))}
              {mapList.more && <div ref={mapList.sentinel} className="list-sentinel" aria-hidden="true" />}
            </>}
        </Sheet>}
      </section>

      {tab === 'home' && (
        <HomeView
          items={likedItemsFirst(items, likes)} counts={likesFirst(counts, likes)} likes={likes} loading={loading} error={error}
          onReload={() => setReload((n) => n + 1)}
          onSport={(code) => { pickAct(code); setBounds(null); setTab('places'); }}
          onGoPlaces={() => { pickAct('ALL'); setBounds(null); setTab('places'); }}
          onGoRec={() => setTab('rec')}
          onSearch={() => {
            setBounds(null); setTab('places');
            setTimeout(() => document.getElementById('v2-place-search')?.focus(), 80);
          }} onOpen={openDetail}
          saved={saved} onSave={toggleSave} groupModel={{ ...groupModel, preferSports: likes }} clubModel={clubModel} here={here} onGoGroups={() => setTab('groups')}
        />
      )}
      {tab === 'places' && (
        <Suspense fallback={null}>
          <PlacesView
            items={results} counts={counts} loading={loading} error={error}
            onReload={() => setReload((n) => n + 1)}
            act={act} onAct={pickAct} filters={filters} onFilters={setFilters} onReset={resetPlaceFilters}
            onGoMap={() => setTab('map')} onOpen={openDetail}
            saved={saved} onSave={toggleSave}
          />
        </Suspense>
      )}
      {tab === 'rec' && (
        <Suspense fallback={null}>
          <RecTab results={results} ctx={ctx} loading={loading} error={error} onReload={() => setReload((n) => n + 1)} onSlot={changeSlot} onOpen={openDetail} />
        </Suspense>
      )}
     {tab === 'profile' && groupUser && (
        <Suspense fallback={null}>
          <ProfileTab
            model={groupModel}
            clubModel={clubModel}
            saved={saved}
            byKey={byKey}
            ctx={ctx}
            loading={loading}
            error={error}
            onReload={() => setReload((n) => n + 1)}
            onOpen={openDetail}
            onToggle={toggleSave}
            onDeleteSaved={deleteSavedPlace}
            onReorderSaved={personal.reorderSaved}
            onGoMap={() => setTab('map')}
            onGoGroups={() => setTab('groups')}
            onOpenClub={(cid) => { setTab('groups'); clubModel.setOpenClubId(cid); }}
          />
        </Suspense>
      )}

      {tab === 'groups' && (groupUser ? (
        <Suspense fallback={null}>
          <ClubsHub groupModel={groupModel} clubModel={clubModel} here={here} likes={likes} wide={wide} />
        </Suspense>
      ) : (
        <section className="tab-screen gm">
          <div className="tab-head gm-head"><h1>운동 모임</h1></div>
          <div className="guest-gate">
            <h2>로그인하면 운동 모임을 볼 수 있어요</h2>
            <p>지금은 로그인 없이 둘러보는 중이에요.<br />정기 모임·번개 모임 만들기와 참여는 회원 계정이 필요해요.</p>
            {auth.dbDown && <p className="member-hint">현재 서버가 데이터베이스 없이 실행 중이라 로그인할 수 없어요.</p>}
            <button type="button" className="btn-primary" onClick={auth.leaveGuest}>로그인 · 회원가입 하러 가기</button>
          </div>
        </section>
      ))}

      <Tabbar wide={wide} tab={tab} onTab={(next) => { groupModel.close(); clubModel.setOpenClubId(null); if (next === 'map') setSheet(1); setTab(next); }} />

      {detailItem && (
        <Suspense fallback={null}>
          <Detail
            it={detailItem} out={detailOut} ctx={ctx} base={here} weights={weights} groupModel={groupModel}
            saved={saved.includes(detailKey)} onSave={() => toggleSave(detailKey)}
            onClose={closeDetail} onMapView={mapView} onOpen={openDetail}
            onShowAmenities={(request) => { closeDetail(); clearMapSelection(); setPin(null); setTab('map'); setSheet(0); mapTools.showAmenities(request); }}
          />
        </Suspense>
      )}
      {searchOpen && (
        <Suspense fallback={null}>
          <SearchPanel
            out={searchOut} parsed={parsed} query={query} results={results} ctx={ctx} loading={loading}
            onRun={runQuery} onOpen={openDetail} onClose={closeSearch}
            onApply={() => {
              setParsed(null);
              closeSearch();
              setMapSaved(false);
              setMapPinsVisible(true); // 검색 결과를 지도에도 표시
              setTab('map');
              setSheet(2);
              toast('지도에 적용했어요');
            }}
          />
        </Suspense>
      )}
      {modal === 'filter' && (
        <Suspense fallback={null}>
          <FilterModal
            out={modalOut} onClose={closeModal} act={act} setAct={pickAct} filters={filters} setFilters={setFilters}
            mode={mode} setMode={setMode} counts={counts} resultCount={results.length}
            onReset={() => { setAct('ALL'); setFilters(EMPTY_FILTERS); setBounds(null); setMode('WALK'); }}
            onApply={() => { closeModal(); setSelected(null); toast(`${results.length}곳으로 좁혔어요`); }}
          />
        </Suspense>
      )}
      {modal === 'weather' && (
        <Suspense fallback={null}>
          <WeatherModal out={modalOut} onClose={closeModal} weather={weather} slot={slot} baseLabel={here.label} onSlot={changeSlot} />
        </Suspense>
      )}

      {clubModel.openClub && !(groupPlaceView && !!detailItem) && (
        <Suspense fallback={null}>
          <ClubDetail
            club={clubModel.openClub}
            here={here}
            weather={curWeather}
            items={items}
            sportName={groupModel.sportName}
            clubModel={clubModel}
            toast={toast}
            onClose={() => clubModel.setOpenClubId(null)}
            onOpenPlace={(key) => { setGroupPlaceView(true); openDetail(key); }}
            onShowMap={(key) => {
              clubModel.setOpenClubId(null); closeDetail(); setGroupPlaceView(false);
              setAct('ALL'); setFilters({ ...EMPTY_FILTERS, needs: [] }); showPlaceOnMap(key);
            }}
            onShowPoint={(place) => {
              clubModel.setOpenClubId(null); closeDetail(); setGroupPlaceView(false);
              clearMapSelection(); setTab('map');
              setPin({ lat: place.lat, lng: place.lng, label: place.name });
            }}
          />
        </Suspense>
      )}

      {clubModel.createOpen && (
        <Suspense fallback={null}>
          <ClubForm
            preset={clubModel.createPreset}
            sportName={groupModel.sportName}
            busy={clubModel.busy}
            onCreate={clubModel.createClub}
            onUpdate={clubModel.updateClub}
            onDone={(cid) => {
              clubModel.closeCreateClub();
              if (cid) {
                setTab('groups');
                clubModel.setOpenClubId(cid);
              }
              toast('정기 모임을 만들었어요!');
            }}
            onClose={clubModel.closeCreateClub}
          />
        </Suspense>
      )}

      {(groupModel.open || groupModel.form || groupModel.codeOpen) && (
        <Suspense fallback={null}>
          <GroupDialogs model={groupModel} toast={toast} suspended={groupPlaceView && !!detailItem}
            onOpenPlace={(key) => { setGroupPlaceView(true); openDetail(key); }}
            onShowMap={(key) => {
              groupModel.close(); closeDetail(); setGroupPlaceView(false);
              setAct('ALL'); setFilters({ ...EMPTY_FILTERS, needs: [] }); showPlaceOnMap(key);
            }}
            onShowPoint={(place) => {
              groupModel.close(); closeDetail(); setGroupPlaceView(false);
              clearMapSelection(); setTab('map');
              setPin({ lat: place.lat, lng: place.lng, label: place.name });
            }}
          />
        </Suspense>
      )}

      {meetupChooser && (
        <Suspense fallback={null}>
          <MeetupCreateChooser
            clubs={myJoinedClubs}
            sportName={groupModel.sportName}
            onSelectClub={(club) => {
              const target = meetupChooser;
              const name = target.name || meetPlace(groupModel.places, target).name;
              setMeetupChooser(null);
              setClubSessionDraft({ club, place: { lat: target.lat, lng: target.lng, name } });
            }}
            onCreateLightning={() => {
              const target = meetupChooser;
              setMeetupChooser(null);
              groupModel.createGroupAt(target);
            }}
            onClose={() => setMeetupChooser(null)}
          />
        </Suspense>
      )}

      {clubSessionDraft && (
        <Suspense fallback={null}>
          <ClubSessionForm
            key={`${clubSessionDraft.club.id}:${clubSessionDraft.place.lat}:${clubSessionDraft.place.lng}`}
            club={clubSessionDraft.club}
            initialPlace={clubSessionDraft.place}
            busy={clubModel.busy}
            onSave={(form) => clubModel.createClubSessions(clubSessionDraft.club.id, form)}
            onClose={() => setClubSessionDraft(null)}
          />
        </Suspense>
      )}

      {groupsSheet && selectedItem && (
        <Suspense fallback={null}>
          <PlaceGroupsSheet
            place={selectedItem} now={groupModel.now} sportName={groupModel.sportName}
            groups={publicGroups(groupModel.groups, groupModel.now, { placeId: selectedItem.place_id })}
            onOpenGroup={(id) => { setGroupsSheet(false); groupModel.openGroup(id); }}
            onCreate={() => { setGroupsSheet(false); groupModel.createGroup(selectedItem.place_id, selectedItem.sport_code); }}
            onClose={() => setGroupsSheet(false)}
          />
        </Suspense>
      )}

      {settingsOpen && viewer && (
        <Suspense fallback={null}>
          <SettingsDialog user={auth.user} guest={!auth.user} likes={likes} home={home} items={items} savedCount={saved.length}
            onSaveHome={saveHome} onClose={() => setSettingsOpen(false)}
            onSaveInterests={auth.user ? auth.updateInterests : async (l) => { writeGuestLikes(l); setGuestLikes(l); }}
            onClearSaved={personal.clearSaved}
            onReset={async () => { await personal.reset(); if (!auth.user) setGuestLikes([]); }}
            onLogout={async () => { await auth.logout(); setSettingsOpen(false); }}
            onLogin={() => { setSettingsOpen(false); auth.leaveGuest(); }} />
        </Suspense>
      )}

      {savePickKey && (
        <Suspense fallback={null}>
          <SavedGroupPickerModal
            placeName={byKey.get(savePickKey)?.name || ''}
            groups={savedGroups.groups}
            onCreateGroup={savedGroups.createGroup}
            onConfirm={confirmSaveToGroup}
            onClose={() => setSavePickKey(null)}
          />
        </Suspense>
      )}

      {iconEditTarget && (
        <Suspense fallback={null}>
          <SavedGroupPickerModal
            iconOnly
            placeName={iconEditTarget.name}
            groups={savedGroups.groups}
            initialIconId={savedGroups.iconOf(iconEditTarget.key)}
            onConfirm={(_, iconId) => {
              savedGroups.setIcon(iconEditTarget.key, iconId);
              setIconEditTarget(null);
              toast('아이콘을 바꿨어요.');
            }}
            onClose={() => setIconEditTarget(null)}
          />
        </Suspense>
      )}

      {toastMsg && (
        <div className={`toast${toastMsg.action ? ' toast-has-action' : ''}`} role="status" aria-live="polite" key={toastMsg.id}>
          <span>{toastMsg.msg}</span>
          {toastMsg.action && (
            <button
              type="button"
              className="toast-action"
              onClick={() => {
                const fn = toastMsg.action.onClick;
                clearTimeout(toastTimer.current);
                setToastMsg(null);
                fn?.();
              }}
            >
              {toastMsg.action.label}
            </button>
          )}
        </div>
      )}

      {!viewer && <Login onLogin={auth.login} onSignup={auth.signup} onGuest={auth.enterGuest} dbDown={auth.dbDown} loading={auth.loading} error={auth.error} onRetry={auth.refresh} />}
      {viewer && !base && (
        <PermDialog onAllow={askLocation} onDeny={() => applyBase({ ...DOCHEONG }, '전북특별자치도청 기준으로 볼게요')} />
      )}
    </div>
  );
}
