import { useCallback, useEffect, useRef, useState } from 'react';
import { api } from './api.js';

export default function useAuth() {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const generation = useRef(0);
  const refresh = useCallback(async () => {
    const version = ++generation.current;
    setLoading(true); setError('');
    try {
      const result = await api.auth.me();
      if (version === generation.current) setUser(result.user);
    } catch (e) {
      if (version === generation.current) { setUser(null); if (e.status !== 401) setError(e.message); }
    } finally { if (version === generation.current) setLoading(false); }
  }, []);
  useEffect(() => {
    // Remove the previous prototype's unauthenticated boolean; only the server authenticates.
    try { sessionStorage.removeItem('playlist.auth'); sessionStorage.removeItem('playlist.groups.user.v1'); } catch { /* storage may be unavailable */ }
    const expired = () => { generation.current += 1; setUser(null); setLoading(false); setError('로그인이 만료됐어요. 다시 로그인해 주세요.'); };
    window.addEventListener('playlist:session-expired', expired);
    refresh();
    return () => { generation.current += 1; window.removeEventListener('playlist:session-expired', expired); };
  }, [refresh]);
  const submit = async (kind, data) => {
    const version = ++generation.current;
    setError('');
    const result = await api.auth[kind](data);
    if (version === generation.current) { setUser(result.user); setLoading(false); }
    return result.user;
  };
  const logout = async () => {
    await api.auth.logout(); generation.current += 1; setUser(null); setError(''); setLoading(false);
  };
  const updateInterests = async (sports) => {
    const version = generation.current;
    const result = await api.auth.interests(sports);
    if (version === generation.current) setUser(result.user);
  };
  return { user, loading, error, refresh, login: (data) => submit('login', data), signup: (data) => submit('signup', data), logout, updateInterests };
}
