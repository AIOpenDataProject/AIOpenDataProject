// 모임 목록 상태. 회원은 서버(Oracle)의 /api/activity, 둘러보기 손님은 브라우저 체험 저장소(localActivity.js)를 쓴다.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { api } from '../../lib/api.js';
import { createLocalActivity } from './localActivity.js';

export default function useGroups(user, local = false) {
  const uid = user?.id || '';
  // 두 저장소는 함수 이름과 응답 모양이 같아서 아래 코드는 어느 쪽인지 신경 쓰지 않는다
  const backend = useMemo(() => (local ? createLocalActivity(uid) : api.activity), [local, uid]);
  const owner = useRef(uid); owner.current = uid;
  const serial = useRef(0);
  const [state, setState] = useState({ owner: '', groups: [], profiles: [], loading: false, error: '' });
  const [catalog, setCatalog] = useState([]);
  const refresh = useCallback(async () => {
    if (!uid) return;
    const version = ++serial.current;
    try {
      const data = await backend.state();
      if (owner.current === uid && version === serial.current) setState({ owner: uid, groups: data.groups, profiles: data.profiles, loading: false, error: '' });
    } catch (e) {
      if (owner.current === uid && version === serial.current) setState((s) => ({ ...s, owner: uid, loading: false, error: e.message }));
      throw e;
    }
  }, [uid, backend]);
  useEffect(() => {
    let alive = true;
    serial.current += 1;
    setState({ owner: uid, groups: [], profiles: [], loading: !!uid, error: '' });
    if (!uid) return undefined;
    refresh().catch(() => {});
    api.places().then((data) => { if (alive && owner.current === uid) setCatalog(data.items); }).catch(() => {});
    const reload = () => { if (!document.hidden) refresh().catch(() => {}); };
    const timer = setInterval(reload, 15000);
    window.addEventListener('focus', reload); document.addEventListener('visibilitychange', reload);
    return () => { alive = false; serial.current += 1; clearInterval(timer); window.removeEventListener('focus', reload); document.removeEventListener('visibilitychange', reload); };
  }, [uid, refresh]);
  const accept = (data, expectedOwner) => {
    if (owner.current !== expectedOwner) return;
    serial.current += 1;
    setState((s) => {
      const current = s.owner === expectedOwner ? s : { owner: expectedOwner, groups: [], profiles: [] };
      const groups = data.group ? [...current.groups.filter((g) => g.id !== data.group.id), data.group] : current.groups;
      const profiles = [...current.profiles.filter((p) => !(data.profiles || []).some((n) => n.id === p.id)), ...(data.profiles || [])];
      return { ...current, groups, profiles, error: '', loading: false };
    });
  };
  return { ...(state.owner === uid ? state : { groups: [], profiles: [], loading: !!uid, error: '' }), catalog, refresh, accept, backend };
}
