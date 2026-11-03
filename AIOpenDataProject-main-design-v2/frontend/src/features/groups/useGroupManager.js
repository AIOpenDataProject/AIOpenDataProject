import { useCallback, useEffect, useMemo, useState } from 'react';
import { sportInfo } from '../../lib/sports.js';
import { cancelGroup, editForm, formAtPlace, joinGroup, leaveGroup, newForm, placeOptions, regenCode, saveGroup, visibleTo } from './logic.js';
import { DEMO_USERS } from './seed.js';
import useGroups from './useGroups.js';

const USER_KEY = 'playlist.groups.user.v1';
function readUser() {
  try {
    const id = sessionStorage.getItem(USER_KEY);
    if (DEMO_USERS.some((u) => u.id === id)) return id;
  } catch (e) { /* 저장소를 사용할 수 없으면 이번 접속 동안만 유지 */ }
  return DEMO_USERS[0].id;
}

// App에서 한 번만 호출해 홈·시설 상세·모임 탭이 같은 상태를 참조한다.
export default function useGroupManager({ items, toast }) {
  const [groups, setGroups] = useGroups();
  const [me, setMe] = useState(readUser);
  const [now, setNow] = useState(() => new Date());
  const [openId, setOpenId] = useState(null);
  const [form, setForm] = useState(null);
  const [codeOpen, setCodeOpen] = useState(false);
  const [codeOk, setCodeOk] = useState({});
  const places = useMemo(() => items.filter((it) => it.kind !== 'ROUTE'), [items]);
  const names = useMemo(() => new Map(items.map((it) => [it.sport_code, it.sport_name])), [items]);
  const sportName = (code) => names.get(code) || sportInfo(code).words[0] || code;
  useEffect(() => {
    const refresh = () => setNow(new Date());
    const timer = setInterval(refresh, 30000);
    document.addEventListener('visibilitychange', refresh);
    return () => { clearInterval(timer); document.removeEventListener('visibilitychange', refresh); };
  }, []);
  const close = useCallback(() => { setOpenId(null); setForm(null); setCodeOpen(false); }, []);
  const changeUser = (id) => {
    if (!DEMO_USERS.some((u) => u.id === id)) return;
    close(); setCodeOk({}); setMe(id);
    try { sessionStorage.setItem(USER_KEY, id); } catch (e) { /* 이번 접속 동안만 유지 */ }
  };
  const candidate = groups.find((g) => g.id === openId);
  const open = candidate && (visibleTo(candidate, me) || codeOk[candidate.id] === candidate.code) ? candidate : null;
  const openGroup = (id) => {
    const g = groups.find((entry) => entry.id === id);
    if (!g) return;
    setForm(null);
    if (!visibleTo(g, me) && codeOk[id] !== g.code) { setCodeOpen(true); return; }
    setOpenId(id); setCodeOpen(false);
  };
  const createGroup = (placeId = null, sport = '') => {
    setOpenId(null); setCodeOpen(false);
    setForm(placeId ? formAtPlace(places, placeId, sport, new Date()) : newForm(new Date(), sport));
  };
  const apply = (result) => {
    if (result.groups) setGroups(result.groups);
    setNow(new Date());
    if (result.msg) toast(result.msg);
  };
  const actions = {
    join: () => apply(joinGroup(groups, open.id, me, codeOk[open.id], new Date())),
    leave: () => apply(leaveGroup(groups, open.id, me, new Date())),
    cancel: () => apply(cancelGroup(groups, open.id, me, new Date())),
    regen: () => { apply(regenCode(groups, open.id, me)); setCodeOk((ok) => ({ ...ok, [open.id]: undefined })); },
    edit: () => setForm(editForm(open)),
    code: () => setCodeOpen(true),
  };
  const save = (f) => {
    if (!placeOptions(places, f.sport, '').some((p) => p.place_id === f.place?.place_id)) return '선택한 장소에서 가능한 운동 종목을 골라 주세요.';
    const result = saveGroup(groups, f, me, new Date());
    if (result.warn) return result.warn;
    apply(result); setForm(null); setOpenId(result.id);
    return '';
  };
  const foundCode = (g, code) => {
    setCodeOk((ok) => ({ ...ok, [g.id]: code })); setForm(null); setCodeOpen(false); setOpenId(g.id);
  };
  return {
    groups, me, now, places, sportName, open, form, codeOpen, codeOk, actions, save, foundCode,
    changeUser, openGroup, createGroup, close, openCode: () => setCodeOpen(true),
    closeDetail: () => setOpenId(null), closeForm: () => setForm(null), closeCode: () => setCodeOpen(false),
    hostName: DEMO_USERS.find((u) => u.id === me).name,
  };
}
