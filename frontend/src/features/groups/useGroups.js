// Oracle activity state. No demo groups or browser-stored membership are loaded.
import { useCallback, useEffect, useRef, useState } from 'react';
import { api } from '../../lib/api.js';

export default function useGroups(user) {
  const uid = user?.id || '';
  const owner = useRef(uid); owner.current = uid;
  const serial = useRef(0);
  const [state, setState] = useState({ owner: '', groups: [], profiles: [], loading: false, error: '' });
  const [catalog, setCatalog] = useState([]);
  const refresh = useCallback(async () => {
    if (!uid) return;
    const version = ++serial.current;
    try {
      const data = await api.activity.state();
      if (owner.current === uid && version === serial.current) setState({ owner: uid, groups: data.groups, profiles: data.profiles, loading: false, error: '' });
    } catch (e) {
      if (owner.current === uid && version === serial.current) setState((s) => ({ ...s, owner: uid, loading: false, error: e.message }));
      throw e;
    }
  }, [uid]);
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
  return { ...(state.owner === uid ? state : { groups: [], profiles: [], loading: !!uid, error: '' }), catalog, refresh, accept };
}
