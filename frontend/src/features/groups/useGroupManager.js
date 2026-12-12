import { useEffect, useMemo, useRef, useState } from 'react';
import { sportInfo } from '../../lib/sports.js';
import useBackClose from '../../lib/useBackClose.js';
import { editForm, formAtPlace, isHistory, groupRefreshDelay, meetPlace, newForm, placeOptions, validateForm, visibleTo } from './logic.js';
import useGroups from './useGroups.js';

// local: 로그인 없이 둘러보기 중이면 true (모임을 이 브라우저에만 저장하는 체험 모드)
export default function useGroupManager({ items, toast, currentUser, local = false, logout, updateInterests }) {
  const me = currentUser?.id || '';
  const owner = useRef(me); owner.current = me;
  const source = useGroups(currentUser, local);
  const backend = source.backend;
  const [now, setNow] = useState(() => new Date());
  const [openId, setOpenId] = useState(null);
  const [form, setForm] = useState(null);
  const [codeOpen, setCodeOpen] = useState(false);
  const [codeOk, setCodeOk] = useState({});
  const [preview, setPreview] = useState(null);
  const [busy, setBusy] = useState(false);
  // 지도에서 모임 위치 고르는 중이면 { form: 작성 중이던 모임 내용 } (그동안 모임 창은 잠시 닫힌다)
  const [mapPick, setMapPick] = useState(null);
  const pending = useRef(false);
  const viewVersion = useRef(0);
  const places = useMemo(() => items.filter((it) => it.kind !== 'ROUTE'), [items]);
  const catalog = useMemo(() => new Map(source.catalog.map((p) => [p.place_id, p])), [source.catalog]);
  const names = useMemo(() => new Map(items.map((it) => [it.sport_code, it.sport_name])), [items]);
  const sportName = (code) => names.get(code) || sportInfo(code).words[0] || code;
  const adapt = (g) => {
    const cancelledAt = g.status === 'CANCELLED' ? true : null;
    // 지도에서 고른 위치로 만든 모임: 시설 ID 없이 좌표와 이름만 있다. 지역(시군)은 가장 가까운 시설로 정한다.
    if (!g.placeId && g.meet) return { ...g, cancelledAt, place: meetPlace(places, g.meet, g.meet.name) };
    const p = catalog.get(g.placeId) || places.find((it) => it.place_id === g.placeId) || g.place;
    return { ...g, cancelledAt,
      place: { place_id: g.placeId, name: p?.name || '장소 확인 중', municipality: p?.municipality || '', address: p?.address || '',
        lat: Number.isFinite(p?.lat) ? p.lat : null, lng: Number.isFinite(p?.lng) ? p.lng : null } };
  };
  const groups = source.groups.map(adapt);
  if (preview?.owner === me && !groups.some((g) => g.id === preview.group.id)) groups.push(adapt(preview.group));
  const profileMap = new Map(source.profiles.map((p) => [p.id, { name: p.nickname, color: p.color || '#009b95' }]));
  if (preview?.owner === me) for (const p of preview.profiles || []) profileMap.set(p.id, { name: p.nickname, color: p.color || '#009b95' });
  if (currentUser) profileMap.set(me, { name: currentUser.nickname, color: currentUser.color || '#009b95' });
  const profile = (id) => profileMap.get(id) || { name: '회원', color: '#7b9389' };
  useEffect(() => {
    viewVersion.current += 1;
    setOpenId(null); setForm(null); setCodeOpen(false); setCodeOk({}); setPreview(null); setMapPick(null);
  }, [me]);
  const timingKey = source.groups.map((g) => `${g.id}:${g.startsAt || g.date + ':' + g.start}:${g.endsAt || ''}`).join('|');
  useEffect(() => {
    const refresh = () => setNow(new Date());
    const timer = setTimeout(refresh, groupRefreshDelay(source.groups, new Date()));
    document.addEventListener('visibilitychange', refresh);
    return () => { clearTimeout(timer); document.removeEventListener('visibilitychange', refresh); };
  }, [timingKey, now]);
  const close = () => { viewVersion.current += 1; setOpenId(null); setForm(null); setCodeOpen(false); setMapPick(null); };
  const candidate = groups.find((g) => g.id === openId);
  const open = candidate && (visibleTo(candidate, me, now) || (!isHistory(candidate, now) && preview?.owner === me && preview.group.id === candidate.id && codeOk[candidate.id])) ? candidate : null;
  const openGroup = (id) => {
    const g = groups.find((entry) => entry.id === id);
    if (!g) return;
    viewVersion.current += 1; setForm(null);
    if (!visibleTo(g, me, now)) {
      if (isHistory(g, now)) { toast('지난 번개 모임은 참여자만 볼 수 있어요'); return; }
      if (!codeOk[id]) { setCodeOpen(true); return; }
    }
    setOpenId(id); setCodeOpen(false);
  };
  // 공유 딥링크 (?group=ID): 목록에 그 모임이 들어오면 한 번만 상세를 연다.
  // 초대 전용이면 openGroup 이 참여 코드 입력창을 띄운다. 자동 참여는 하지 않는다.
  const linkId = useRef(new URLSearchParams(window.location.search).get('group'));
  useEffect(() => {
    if (!linkId.current || !me) return;
    if (!source.groups.some((g) => g.id === linkId.current)) return;
    const id = linkId.current;
    linkId.current = null;
    openGroup(id);
  });
  // 지도에서 누른 지점(또는 저장한 장소)으로 바로 번개 모임 만들기 창을 연다
  const createGroupAt = (point) => {
    viewVersion.current += 1; setOpenId(null); setCodeOpen(false);
    setForm({ ...newForm(new Date()), place: meetPlace(places, point, point?.name || '') });
  };
  const createGroup = (placeId = null, sport = '') => {
    viewVersion.current += 1; setOpenId(null); setCodeOpen(false);
    setForm(placeId ? formAtPlace(places, placeId, sport, new Date()) : newForm(new Date(), sport));
  };
  const execute = async (operation, message) => {
    if (!me) throw new Error('로그인이 필요해요.');
    if (pending.current) throw new Error('이전 요청을 처리 중이에요. 잠시 기다려 주세요.');
    const uid = me;
    pending.current = true; setBusy(true);
    try {
      const result = await operation();
      if (owner.current !== uid) return null;
      source.accept(result, uid);
      await source.refresh().catch(() => toast('저장했어요'));
      if (owner.current !== uid) return null;
      setNow(new Date());
      if (message) toast(typeof message === 'function' ? message(result) : message);
      return result;
    } finally { pending.current = false; setBusy(false); }
  };
  const action = async (operation, message, after) => {
    try { const result = await execute(operation, message); if (result) after?.(result); }
    catch (e) { if (owner.current === me) toast(e.message); }
  };
  const actions = {
    join: () => action(() => backend.join(open.id, codeOk[open.id] || ''), '번개 모임에 참여했어요'),
    leave: () => action(() => backend.leave(open.id), '참여를 취소했어요', () => { setPreview(null); setCodeOk({}); close(); }),
    cancel: () => action(() => backend.cancel(open.id), '번개 모임을 취소했어요'),
    end: () => action(() => backend.end(open.id), "번개 모임을 끝냈어요 · '지난 번개 모임'에서 다시 볼 수 있어요"),
    regen: () => action(() => backend.regenerate(open.id), '새 참여 코드를 만들었어요. 이전 코드는 사용할 수 없어요.', () => setCodeOk({})),
    edit: () => { if (!open) return; viewVersion.current += 1; setForm(editForm(open)); },
    code: () => setCodeOpen(true),
  };
  const save = async (f) => {
    const custom = !!f.place?.custom;
    if (!custom && !placeOptions(places, f.sport, '').some((p) => p.place_id === f.place?.place_id)) return '선택한 장소에서 가능한 운동 종목을 골라 주세요.';
    const warning = validateForm(f, groups, me, new Date());
    if (warning) return warning;
    const version = viewVersion.current;
    const meet = custom ? { meetLat: f.place.lat, meetLng: f.place.lng, meetName: f.place.name.trim() } : {};
    const body = { placeId: custom ? null : f.place.place_id, ...meet, sport: f.sport, title: f.title, desc: f.desc, date: f.date, start: f.start, max: f.max, visibility: f.visibility };
    try {
      const result = await execute(() => f.id ? backend.edit(f.id, body) : backend.create(body), f.id ? '번개 모임을 수정했어요' : '번개 모임을 만들었어요');
      if (result && version === viewVersion.current) { setForm(null); setOpenId(result.group.id); setPreview(null); }
      return '';
    } catch (e) { return e.message; }
  };
  const lookupCode = async (code) => {
    const uid = me;
    const result = await backend.lookup(code);
    if (owner.current !== uid) throw new Error('다시 로그인해 주세요.');
    return result;
  };
  const foundCode = (result, code) => {
    setPreview({ owner: me, group: result.group, profiles: result.profiles });
    setCodeOk((ok) => ({ ...ok, [result.group.id]: code })); setForm(null); setCodeOpen(false); setOpenId(result.group.id);
  };
  // 지도에서 고르기: 작성 중이던 내용을 들고 지도로 갔다가, 고른 위치를 넣어서 창을 다시 연다
  const startMapPick = (draft) => { viewVersion.current += 1; setForm(null); setMapPick({ form: draft }); };
  const finishMapPick = (point) => {
    if (!mapPick) return;
    const draft = mapPick.form;
    setMapPick(null);
    // 시설 아이콘을 눌렀으면 그 시설로, 빈 곳을 눌렀으면 그 좌표로 정한다
    if (point.placeId) {
      const at = formAtPlace(places, point.placeId, draft.sport, new Date());
      setForm({ ...draft, place: at.place || draft.place, sport: at.place ? at.sport : draft.sport });
    } else {
      setForm({ ...draft, place: meetPlace(places, point) });
    }
  };
  const cancelMapPick = () => { if (!mapPick) return; setForm(mapPick.form); setMapPick(null); };
  const closeDetail = () => { viewVersion.current += 1; setOpenId(null); };
  const closeForm = () => { viewVersion.current += 1; setForm(null); setMapPick(null); };
  const closeCode = () => setCodeOpen(false);
  useBackClose(Boolean(open), closeDetail);
  // 지도에서 위치 고르기 중에는 form이 잠시 비워졌다가 복귀하므로, 폼 항목을 아래에 유지해
  // popstate 안에서 새 history.pushState가 필요 없게 한다(Chromium 뒤로가기 개입 회피).
  useBackClose(Boolean(form || mapPick), closeForm);
  useBackClose(codeOpen, closeCode);
  return {
    local, mapPick, startMapPick, finishMapPick, cancelMapPick,
    createGroupAt, groups, me, now, places, sportName, open, form, codeOpen, codeOk, actions, save, foundCode, lookupCode,
    openGroup, createGroup, close, openCode: () => setCodeOpen(true),
    closeDetail,
    closeForm, closeCode,
    hostName: currentUser?.nickname || '', profile, user: currentUser, logout, updateInterests,
    loading: source.loading, error: source.error, refresh: source.refresh, busy,
    activity: backend, // 댓글처럼 모임 목록과 따로 불러오는 기능이 쓴다 (서버/체험 저장소 같은 모양)
  };
}
