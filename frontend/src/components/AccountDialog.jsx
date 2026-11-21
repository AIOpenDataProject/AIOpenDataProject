import { useEffect, useState } from 'react';
import Modal from './Modal.jsx';
import { api } from '../lib/api.js';
import { requestSettings } from '../features/settings/openSettings.js';

export default function AccountDialog({ user, onSave, onLogout, onClose }) {
  const [sports, setSports] = useState([]);
  const [likes, setLikes] = useState(user.likes);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  useEffect(() => { let alive = true; api.sports().then((data) => { if (alive) setSports(data.items); }).catch((e) => setMessage(e.message)); return () => { alive = false; }; }, []);
  const save = async () => {
    if (!likes.length) return setMessage('관심 운동을 한 개 이상 골라 주세요.');
    setBusy(true); setMessage('');
    try { await onSave(likes); setMessage('관심 운동을 저장했어요.'); }
    catch (e) { setMessage(e.message); }
    finally { setBusy(false); }
  };
  const logout = async () => {
    setBusy(true);
    try { await onLogout(); onClose(); }
    catch (e) { setMessage(e.message); setBusy(false); }
  };
  return <Modal title="내 계정" onClose={onClose}>
    <div className="gm-form member-account">
      <p><b>{user.nickname}</b>님</p><p className="gm-note">아이디: {user.loginId}</p>
      <button type="button" className="btn-ghost" disabled={busy} onClick={() => { onClose(); requestSettings(); }}>설정 (기본 위치 · 관심 운동)</button>
      <h3>관심 운동</h3><div className="member-chips">
        {sports.map((s) => <button key={s.sport_code} type="button" className={`chip${likes.includes(s.sport_code) ? ' on' : ''}`} aria-pressed={likes.includes(s.sport_code)} disabled={busy} onClick={() => setLikes((current) => current.includes(s.sport_code) ? current.filter((c) => c !== s.sport_code) : [...current, s.sport_code])}>{s.sport_name}</button>)}
      </div>
      {message && <p className="gm-note" role="status">{message}</p>}
      <button type="button" className="btn-primary" disabled={busy} onClick={save}>관심 운동 저장</button>
      <button type="button" className="btn-ghost" disabled={busy} onClick={logout}>로그아웃</button>
    </div>
  </Modal>;
}
