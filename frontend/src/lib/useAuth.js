import { useCallback, useEffect, useRef, useState } from 'react';
import { api } from './api.js';

// 로그인 없이 둘러보기: 서버 계정 없이 장소 조회만 하는 모드. 이번 탭을 닫으면 풀린다.
const GUEST_KEY = 'playlist.guest';
const readGuest = () => { try { return sessionStorage.getItem(GUEST_KEY) === '1'; } catch { return false; } };
const writeGuest = (on) => { try { if (on) sessionStorage.setItem(GUEST_KEY, '1'); else sessionStorage.removeItem(GUEST_KEY); } catch { /* 이번 화면에서만 유지 */ } };

export default function useAuth() {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [guest, setGuest] = useState(readGuest);
  const [dbDown, setDbDown] = useState(false); // 서버가 DB 없이 CSV로 동작 중이면 로그인·회원가입 불가
  const generation = useRef(0);
  const refresh = useCallback(async () => {
    const version = ++generation.current;
    setLoading(true); setError('');
    try {
      const result = await api.auth.me();
      if (version === generation.current) { setUser(result.user); setDbDown(false); }
    } catch (e) {
      if (version === generation.current) {
        setUser(null);
        setDbDown(e.code === 'DB_UNAVAILABLE');
        if (e.status !== 401 && e.code !== 'DB_UNAVAILABLE') setError(e.message);
      }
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
    if (version === generation.current) { setUser(result.user); setLoading(false); setGuest(false); writeGuest(false); }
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
  const enterGuest = () => { writeGuest(true); setGuest(true); setError(''); };
  // 둘러보기를 끝내고 로그인 화면으로 (DB가 연결됐는지 다시 확인)
  const leaveGuest = () => { writeGuest(false); setGuest(false); refresh(); };
  return { user, loading, error, refresh, guest: guest && !user, dbDown, enterGuest, leaveGuest, login: (data) => submit('login', data), signup: (data) => submit('signup', data), logout, updateInterests };
}
