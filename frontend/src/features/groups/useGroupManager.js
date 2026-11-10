import { useEffect, useMemo, useRef, useState } from 'react';
import { sportInfo } from '../../lib/sports.js';
import { api } from '../../lib/api.js';
import { editForm, formAtPlace, hasEnded, newForm, placeOptions, validateForm, visibleTo } from './logic.js';
import useGroups from './useGroups.js';

export default function useGroupManager({ items, toast, currentUser, logout, updateInterests }) {
  const me = currentUser?.id || '';
  const owner = useRef(me); owner.current = me;
  const source = useGroups(currentUser);
  const [now, setNow] = useState(() => new Date());
  const [openId, setOpenId] = useState(null);
  const [form, setForm] = useState(null);
  const [codeOpen, setCodeOpen] = useState(false);
  const [codeOk, setCodeOk] = useState({});
  const [preview, setPreview] = useState(null);
  const [busy, setBusy] = useState(false);
  const pending = useRef(false);
  const viewVersion = useRef(0);
  const places = useMemo(() => items.filter((it) => it.kind !== 'ROUTE'), [items]);
  const catalog = useMemo(() => new Map(source.catalog.map((p) => [p.place_id, p])), [source.catalog]);
  const names = useMemo(() => new Map(items.map((it) => [it.sport_code, it.sport_name])), [items]);
  const sportName = (code) => names.get(code) || sportInfo(code).words[0] || code;
  const adapt = (g) => {
    const p = catalog.get(g.placeId) || places.find((it) => it.place_id === g.placeId) || g.place;
    return { ...g, cancelledAt: g.status === 'CANCELLED' ? true : null,
      place: { place_id: g.placeId, name: p?.name || '장소 확인 중', municipality: p?.municipality || '', address: p?.address || '' } };
  };
  const groups = source.groups.map(adapt);
  if (preview?.owner === me && !groups.some((g) => g.id === preview.group.id)) groups.push(adapt(preview.group));
  const profileMap = new Map(source.profiles.map((p) => [p.id, { name: p.nickname, color: p.color || '#0f6e7e' }]));
  if (preview?.owner === me) for (const p of preview.profiles || []) profileMap.set(p.id, { name: p.nickname, color: p.color || '#0f6e7e' });
  if (currentUser) profileMap.set(me, { name: currentUser.nickname, color: currentUser.color || '#0f6e7e' });
  const profile = (id) => profileMap.get(id) || { name: '회원', color: '#7b9389' };
  useEffect(() => {
    viewVersion.current += 1;
    setOpenId(null); setForm(null); setCodeOpen(false); setCodeOk({}); setPreview(null);
  }, [me]);
  useEffect(() => {
    const refresh = () => setNow(new Date());
    const timer = setInterval(refresh, 15000);
    document.addEventListener('visibilitychange', refresh);
    return () => { clearInterval(timer); document.removeEventListener('visibilitychange', refresh); };
  }, []);
  const close = () => { viewVersion.current += 1; setOpenId(null); setForm(null); setCodeOpen(false); };
  const candidate = groups.find((g) => g.id === openId);
  const open = candidate && (visibleTo(candidate, me, now) || (!hasEnded(candidate, now) && preview?.owner === me && preview.group.id === candidate.id && codeOk[candidate.id])) ? candidate : null;
  const openGroup = (id) => {
    const g = groups.find((entry) => entry.id === id);
    if (!g) return;
    viewVersion.current += 1; setForm(null);
    if (!visibleTo(g, me, now)) {
      if (hasEnded(g, now)) { toast('종료된 모임은 참여했던 회원만 볼 수 있어요.'); return; }
      if (!codeOk[id]) { setCodeOpen(true); return; }
    }
    setOpenId(id); setCodeOpen(false);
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
      await source.refresh().catch(() => toast('변경은 저장됐어요. 목록은 잠시 후 다시 확인해 주세요.'));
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
    join: () => action(() => api.activity.join(open.id, codeOk[open.id] || ''), '모임에 참여했어요'),
    leave: () => action(() => api.activity.leave(open.id), '참여를 취소했어요', () => { setPreview(null); setCodeOk({}); close(); }),
    cancel: () => action(() => api.activity.cancel(open.id), '모임을 취소했어요'),
    regen: () => action(() => api.activity.regenerate(open.id), '새 참여 코드를 만들었어요. 이전 코드는 사용할 수 없어요.', () => setCodeOk({})),
    edit: () => { if (!open) return; viewVersion.current += 1; setForm(editForm(open)); },
    code: () => setCodeOpen(true),
  };
  const save = async (f) => {
    if (!placeOptions(places, f.sport, '').some((p) => p.place_id === f.place?.place_id)) return '선택한 장소에서 가능한 운동 종목을 골라 주세요.';
    const warning = validateForm(f, groups, me, new Date());
    if (warning) return warning;
    const version = viewVersion.current;
    const body = { placeId: f.place.place_id, sport: f.sport, title: f.title, desc: f.desc, date: f.date, start: f.start, end: f.end, max: f.max, visibility: f.visibility };
    try {
      const result = await execute(() => f.id ? api.activity.edit(f.id, body) : api.activity.create(body), f.id ? '모임을 수정했어요' : '모임을 만들었어요');
      if (result && version === viewVersion.current) { setForm(null); setOpenId(result.group.id); setPreview(null); }
      return '';
    } catch (e) { return e.message; }
  };
  const lookupCode = async (code) => {
    const uid = me;
    const result = await api.activity.lookup(code);
    if (owner.current !== uid) throw new Error('다시 로그인해 주세요.');
    return result;
  };
  const foundCode = (result, code) => {
    setPreview({ owner: me, group: result.group, profiles: result.profiles });
    setCodeOk((ok) => ({ ...ok, [result.group.id]: code })); setForm(null); setCodeOpen(false); setOpenId(result.group.id);
  };
  return {
    groups, me, now, places, sportName, open, form, codeOpen, codeOk, actions, save, foundCode, lookupCode,
    openGroup, createGroup, close, openCode: () => setCodeOpen(true),
    closeDetail: () => { viewVersion.current += 1; setOpenId(null); },
    closeForm: () => { viewVersion.current += 1; setForm(null); }, closeCode: () => setCodeOpen(false),
    hostName: currentUser?.nickname || '', profile, user: currentUser, logout, updateInterests,
    loading: source.loading, error: source.error, refresh: source.refresh, busy,
  };
}
