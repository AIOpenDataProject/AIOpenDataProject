import { useEffect, useMemo, useState } from 'react';
import Modal from '../../components/Modal.jsx';
import { api } from '../../lib/api.js';
import { DOCHEONG_HOME, homeLabel, muniCenters } from './homeLocation.js';
import './settings.css';

// 설정: 기본 위치와 관심 운동 종목. 둘러보기(guest)면 관심 종목도 이 브라우저에만 저장한다.
export default function SettingsDialog({ user, guest = false, home, base, items, onSaveHome, onSaveInterests, onClose }) {
  const [sports, setSports] = useState([]);
  const [likes, setLikes] = useState(user?.likes || []);
  const [choice, setChoice] = useState(home?.kind === 'gps' ? 'gps' : home?.id || '');
  const [busy, setBusy] = useState('');
  const [message, setMessage] = useState('');
  const munis = useMemo(() => muniCenters(items), [items]);
  const options = [DOCHEONG_HOME, ...munis];

  useEffect(() => {
    let alive = true;
    api.sports().then((data) => { if (alive) setSports(data.items); }).catch((e) => alive && setMessage(e.message));
    return () => { alive = false; };
  }, []);
  const savedLikes = (user?.likes || []).join(',');
  useEffect(() => { setLikes(savedLikes ? savedLikes.split(',') : []); }, [savedLikes]); // 저장된 값이 바뀔 때만

  const saveHome = async () => {
    const next = choice === 'gps' ? { kind: 'gps' } : options.find((o) => o.id === choice);
    if (!next) return setMessage('기본 위치를 골라 주세요.');
    setBusy('home'); setMessage('');
    try { await onSaveHome(next); setMessage(`기본 위치를 '${homeLabel(next)}'(으)로 저장했어요.`); }
    catch (e) { setMessage(e.message); }
    finally { setBusy(''); }
  };
  const saveInterests = async () => {
    if (!likes.length) return setMessage('관심 운동을 한 개 이상 골라 주세요.');
    setBusy('likes'); setMessage('');
    try { await onSaveInterests(likes); setMessage('관심 운동 종목을 저장했어요.'); }
    catch (e) { setMessage(e.message); }
    finally { setBusy(''); }
  };
  const toggle = (code) => setLikes((cur) => (cur.includes(code) ? cur.filter((c) => c !== code) : [...cur, code]));
  const likedNames = sports.filter((s) => (user?.likes || []).includes(s.sport_code)).map((s) => s.sport_name);

  return (
    <Modal title="설정" onClose={onClose} className="st-modal">
      <div className="st-body">
        <section className="st-section" aria-labelledby="st-home">
          <h3 id="st-home">기본 위치</h3>
          <dl className="st-now">
            <div><dt>저장된 기본 위치</dt><dd>{homeLabel(home)}</dd></div>
            <div><dt>지금 보고 있는 기준</dt><dd>{base?.label || '정하지 않음'}</dd></div>
          </dl>
          <p className="st-note">앱을 새로 열 때 이 위치를 기준으로 추천·거리를 계산해요. 이 기기에만 저장돼요.</p>
          <label className="st-field">
            <span>기본 위치 바꾸기</span>
            <select value={choice} onChange={(e) => setChoice(e.target.value)} aria-label="기본 위치 선택">
              <option value="" disabled>선택해 주세요</option>
              <option value="gps">현재 위치 (접속할 때마다 확인)</option>
              {options.map((o) => <option key={o.id} value={o.id}>{o.label}{o.count ? ` · 시설 ${o.count}곳` : ''}</option>)}
            </select>
          </label>
          <button type="button" className="btn-primary st-save" disabled={!!busy || !choice} onClick={saveHome}>
            {busy === 'home' ? '저장 중…' : '기본 위치 저장'}
          </button>
        </section>

        <section className="st-section" aria-labelledby="st-likes">
          <h3 id="st-likes">관심 운동 종목</h3>
          {user ? (
            <>
              <p className="st-now-line">지금: <b>{likedNames.length ? likedNames.join(', ') : '없음'}</b></p>
              {guest && <p className="st-note">둘러보기 중이라 이 브라우저에만 저장돼요. 로그인하면 계정에 저장할 수 있어요.</p>}
              <div className="st-chips" role="group" aria-label="관심 운동 종목 선택">
                {sports.map((s) => (
                  <button key={s.sport_code} type="button" className={`chip${likes.includes(s.sport_code) ? ' on' : ''}`}
                    aria-pressed={likes.includes(s.sport_code)} disabled={!!busy} onClick={() => toggle(s.sport_code)}>{s.sport_name}</button>
                ))}
              </div>
              <button type="button" className="btn-primary st-save" disabled={!!busy} onClick={saveInterests}>
                {busy === 'likes' ? '저장 중…' : `관심 종목 저장 (${likes.length}개 선택)`}
              </button>
            </>
          ) : <p className="st-note">관심 운동 종목은 로그인한 회원만 저장할 수 있어요.</p>}
        </section>
        {message && <p className="st-message" role="status">{message}</p>}
      </div>
    </Modal>
  );
}
