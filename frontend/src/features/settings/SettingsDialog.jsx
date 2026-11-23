import { useEffect, useMemo, useState } from 'react';
import Modal from '../../components/Modal.jsx';
import { api } from '../../lib/api.js';
import { MODES } from '../../lib/logic.js';
import { DOCHEONG_HOME, homeLabel, muniCenters } from './homeLocation.js';
import pkg from '../../../package.json';
import './settings.css';

const SOURCES = [
  ['운동 장소', '공공데이터포털 · 전국 공공체육시설, 도시공원, 자전거길 (전북)'],
  ['편의시설', '공공데이터포털 · 주차장, 공중화장실'],
  ['날씨', '기상청 단기예보 API'],
  ['지도·길찾기', '카카오맵'],
];

// 설정: 계정 · 기본 위치 · 관심 운동 종목 · 기본 이동수단 · 저장/데이터 관리 · 앱 정보
// 회원이 아니면(둘러보기) 관심 종목도 이 브라우저에만 저장한다.
export default function SettingsDialog({ user, guest = false, likes: savedLikes = [], home, base, items, mode, savedCount,
  onSaveHome, onSaveInterests, onSaveMode, onClearSaved, onReset, onLogout, onLogin, onClose }) {
  const [sports, setSports] = useState([]);
  const [likes, setLikes] = useState(savedLikes);
  const [choice, setChoice] = useState(home?.kind === 'gps' ? 'gps' : home?.id || '');
  const [busy, setBusy] = useState('');
  const [message, setMessage] = useState({}); // 섹션별 안내 문구
  const [confirm, setConfirm] = useState(''); // 'clear' | 'reset' — 한 번 더 눌러야 실행
  const [health, setHealth] = useState(null);
  const munis = useMemo(() => muniCenters(items), [items]);
  const options = [DOCHEONG_HOME, ...munis];

  useEffect(() => {
    let alive = true;
    api.sports().then((data) => alive && setSports(data.items)).catch((e) => alive && say('likes', e.message));
    fetch('/api/health').then((r) => r.json()).then((h) => alive && setHealth(h)).catch(() => {});
    return () => { alive = false; };
  }, []);
  const likesKey = savedLikes.join(',');
  useEffect(() => { setLikes(likesKey ? likesKey.split(',') : []); }, [likesKey]); // 저장된 값이 바뀔 때만

  const say = (section, text) => setMessage((m) => ({ ...m, [section]: text }));
  const run = async (section, work, done) => {
    setBusy(section); say(section, '');
    try { await work(); if (done) say(section, done); } catch (e) { say(section, e.message); } finally { setBusy(''); }
  };
  const saveHome = () => {
    const next = choice === 'gps' ? { kind: 'gps' } : options.find((o) => o.id === choice);
    if (!next) return say('home', '기본 위치를 골라 주세요.');
    return run('home', () => onSaveHome(next), `기본 위치를 '${homeLabel(next)}'(으)로 저장했어요.`);
  };
  const saveInterests = () => {
    if (!likes.length) return say('likes', '관심 운동을 한 개 이상 골라 주세요.');
    return run('likes', () => onSaveInterests(likes), '관심 운동 종목을 저장했어요. 홈 운동 종목 맨 앞에 보여요.');
  };
  const toggle = (code) => setLikes((cur) => (cur.includes(code) ? cur.filter((c) => c !== code) : [...cur, code]));
  const likedNames = sports.filter((s) => savedLikes.includes(s.sport_code)).map((s) => s.sport_name);
  const ask = (what, work, done) => {
    if (confirm !== what) { setConfirm(what); return; }
    setConfirm('');
    run('data', work, done);
  };

  return (
    <Modal title="설정" onClose={onClose} className="st-modal">
      <div className="st-body">
        <section className="st-section" aria-labelledby="st-account">
          <h3 id="st-account">계정</h3>
          {user ? (
            <div className="st-row">
              <div><b>{user.nickname}</b>님<p className="st-note">아이디 {user.loginId}</p></div>
              <button type="button" className="btn-ghost st-small" disabled={!!busy} onClick={() => run('account', onLogout)}>로그아웃</button>
            </div>
          ) : (
            <div className="st-row">
              <div><b>둘러보기 중</b><p className="st-note">로그인하면 모임을 다른 사람과 함께 쓰고 설정이 계정에 저장돼요.</p></div>
              <button type="button" className="btn-ghost st-small" onClick={onLogin}>로그인</button>
            </div>
          )}
          {message.account && <p className="st-message" role="status">{message.account}</p>}
        </section>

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
          {message.home && <p className="st-message" role="status">{message.home}</p>}
        </section>

        <section className="st-section" aria-labelledby="st-likes">
          <h3 id="st-likes">관심 운동 종목</h3>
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
          {message.likes && <p className="st-message" role="status">{message.likes}</p>}
        </section>

        <section className="st-section" aria-labelledby="st-mode">
          <h3 id="st-mode">기본 이동수단</h3>
          <p className="st-note">추천 장소까지의 거리·예상 시간을 이 수단으로 계산해요. 다음에 열 때도 유지돼요.</p>
          <div className="st-seg" role="group" aria-label="기본 이동수단">
            {Object.entries(MODES).map(([id, label]) => (
              <button key={id} type="button" className={mode === id ? 'on' : ''} aria-pressed={mode === id}
                onClick={() => { onSaveMode(id); say('mode', `기본 이동수단을 ${label}(으)로 바꿨어요.`); }}>{label}</button>
            ))}
          </div>
          {message.mode && <p className="st-message" role="status">{message.mode}</p>}
        </section>

        <section className="st-section" aria-labelledby="st-data">
          <h3 id="st-data">저장·데이터 관리</h3>
          <div className="st-row">
            <div><b>저장한 장소</b><p className="st-note">{savedCount}곳 · 이 기기에 저장돼요</p></div>
            <button type="button" className={`btn-ghost st-small${confirm === 'clear' ? ' st-danger' : ''}`} disabled={!!busy || !savedCount}
              onClick={() => ask('clear', onClearSaved, '저장한 장소를 모두 지웠어요.')}>{confirm === 'clear' ? '정말 지울까요?' : '모두 지우기'}</button>
          </div>
          <div className="st-row">
            <div><b>설정 초기화</b><p className="st-note">기본 위치·이동수단{guest ? '·관심 종목' : ''}을 처음 상태로 돌려요</p></div>
            <button type="button" className={`btn-ghost st-small${confirm === 'reset' ? ' st-danger' : ''}`} disabled={!!busy}
              onClick={() => ask('reset', onReset, '설정을 처음 상태로 돌렸어요.')}>{confirm === 'reset' ? '정말 초기화할까요?' : '초기화'}</button>
          </div>
          {message.data && <p className="st-message" role="status">{message.data}</p>}
        </section>

        <section className="st-section" aria-labelledby="st-info">
          <h3 id="st-info">앱 정보</h3>
          <dl className="st-now">
            <div><dt>버전</dt><dd>{pkg.version}</dd></div>
            {health && <div><dt>등록된 장소</dt><dd>{health.place_count}곳 · {health.data_source === 'oracle' ? 'DB' : 'CSV 데이터'}</dd></div>}
            {SOURCES.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}
          </dl>
          <p className="st-note">점수와 추천 이유는 정해진 규칙으로 계산하며, 시설 이용 방법은 각 시설에 확인해 주세요.</p>
        </section>
      </div>
    </Modal>
  );
}
