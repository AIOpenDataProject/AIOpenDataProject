import { useEffect, useMemo, useState } from 'react';
import { api } from '../../lib/api.js';
import { DOCHEONG_HOME, homeLabel, muniCenters, PROVINCE } from './homeLocation.js';
import { readTheme, THEMES, writeTheme } from './theme.js';
import pkg from '../../../package.json';
import './settings.css';

// 줄 아이콘: 인스타그램 설정처럼 바탕 없이 얇은 검은 선 (24x24)
const ICONS = {
  home: <><path d="M12 21.5s-6.5-5.6-6.5-11a6.5 6.5 0 0 1 13 0c0 5.4-6.5 11-6.5 11z" /><circle cx="12" cy="10.5" r="2.3" /></>,
  likes: <path d="M12 20.3 4.6 13a4.7 4.7 0 0 1 0-6.7 4.8 4.8 0 0 1 6.8 0l.6.6.6-.6a4.8 4.8 0 0 1 6.8 0 4.7 4.7 0 0 1 0 6.7z" />,
  data: <path d="M18.5 21 12 15.6 5.5 21V4.5A1.5 1.5 0 0 1 7 3h10a1.5 1.5 0 0 1 1.5 1.5z" />,
  theme: <path d="M20.2 14.6A8.5 8.5 0 0 1 9.4 3.8a8.5 8.5 0 1 0 10.8 10.8z" />,
  info: <><circle cx="12" cy="12" r="9.2" /><path d="M12 11.2v5.3" /><circle cx="12" cy="7.9" r=".4" fill="currentColor" /></>,
};
const Icon = ({ name }) => (
  <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{ICONS[name]}</svg>
);
const CHEVRON = <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m9 5 7 7-7 7" /></svg>;
// 첫 화면: 프로필 카드(계정) + 묶음별 항목 이름
const GROUPS = [
  ['개인화', [['home', '기본 위치'], ['likes', '관심 운동 종목']]],
  ['화면', [['theme', '화면 모드']]],
  ['데이터', [['data', '저장·데이터 관리']]],
  ['정보', [['info', '앱 정보']]],
];
const TITLES = { account: '계정', home: '기본 위치', likes: '관심 운동 종목', theme: '화면 모드', data: '저장·데이터 관리', info: '앱 정보' };
const SOURCES = [
  ['운동 장소', '공공데이터포털 · 공공체육시설, 도시공원, 자전거길 (전북)'],
  ['편의시설', '공공데이터포털 · 주차장, 공중화장실'],
  ['날씨', '기상청 단기예보 API'],
  ['지도·길찾기', '카카오맵'],
];

// 둘러보기(guest)면 관심 종목도 이 브라우저에만 저장한다.
// 인스타그램 설정처럼: 휴대폰은 전체 화면이 오른쪽에서 들어오고, PC는 오른쪽 패널. 왼쪽 위 화살표로 뒤로/닫기.
const BACK = <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M15 5l-7 7 7 7" /></svg>;

export default function SettingsDialog({ user, guest = false, likes: savedLikes = [], home, items, savedCount,
  onSaveHome, onSaveInterests, onClearSaved, onReset, onLogout, onLogin, onClose }) {
  const [page, setPage] = useState(''); // '' = 첫 화면
  const [theme, setTheme] = useState(readTheme);
  const [sports, setSports] = useState([]);
  const [likes, setLikes] = useState(savedLikes);
  const [choice, setChoice] = useState(home?.kind === 'gps' ? 'gps' : home?.id || '');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [confirm, setConfirm] = useState(''); // 'clear' | 'reset' — 한 번 더 눌러야 실행
  const [health, setHealth] = useState(null);
  const munis = useMemo(() => muniCenters(items), [items]);
  const options = [DOCHEONG_HOME, ...munis];
  const provinces = [...new Set(options.map((o) => o.province))];
  const [province, setProvince] = useState(() => options.find((o) => o.id === home?.id)?.province || PROVINCE);

  useEffect(() => {
    let alive = true;
    api.sports().then((data) => alive && setSports(data.items)).catch((e) => alive && setMessage(e.message));
    fetch('/api/health').then((r) => r.json()).then((h) => alive && setHealth(h)).catch(() => {});
    return () => { alive = false; };
  }, []);
  const likesKey = savedLikes.join(',');
  useEffect(() => { setLikes(likesKey ? likesKey.split(',') : []); }, [likesKey]); // 저장된 값이 바뀔 때만

  const go = (next) => { setPage(next); setMessage(''); setConfirm(''); };
  // Esc: 세부 화면이면 설정 첫 화면으로, 첫 화면이면 닫기
  useEffect(() => {
    const onKey = (e) => { if (e.key === 'Escape') { if (page) go(''); else onClose(); } };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [page, onClose]);
  const run = async (work, done) => {
    setBusy(true); setMessage('');
    try { await work(); if (done) setMessage(done); } catch (e) { setMessage(e.message); } finally { setBusy(false); }
  };
  const saveHome = () => {
    const next = choice === 'gps' ? { kind: 'gps' } : options.find((o) => o.id === choice);
    if (!next) return setMessage('기본 위치를 골라 주세요.');
    return run(() => onSaveHome(next), `기본 위치를 '${homeLabel(next)}'(으)로 저장했어요.`);
  };
  const saveInterests = () => {
    if (!likes.length) return setMessage('관심 운동을 한 개 이상 골라 주세요.');
    return run(() => onSaveInterests(likes), '관심 운동 종목을 저장했어요. 홈 운동 종목 맨 앞에 보여요.');
  };
  const toggle = (code) => setLikes((cur) => (cur.includes(code) ? cur.filter((c) => c !== code) : [...cur, code]));
  const likedNames = sports.filter((s) => savedLikes.includes(s.sport_code)).map((s) => s.sport_name);
  const ask = (what, work, done) => {
    if (confirm !== what) { setConfirm(what); return; }
    setConfirm('');
    run(work, done);
  };
  const name = user ? user.nickname : '게스트';

  const detail = {
    account: (
      <>
        <div className="st-card st-profile-big">
          <span className="st-avatar st-avatar-lg">{name[0]}</span>
          <div><strong>{name}</strong><span>{user ? `아이디 ${user.loginId}` : '로그인하지 않고 둘러보는 중'}</span></div>
        </div>
        {user ? (
          <button type="button" className="st-card st-action st-action-danger" disabled={busy} onClick={() => run(onLogout)}>로그아웃</button>
        ) : (
          <>
            <p className="st-note">로그인하면 모임을 다른 사람과 함께 쓰고, 관심 운동이 계정에 저장돼요.</p>
            <button type="button" className="btn-primary st-save" onClick={onLogin}>로그인 · 회원가입</button>
          </>
        )}
      </>
    ),
    home: (
      <>
        <div className="st-card">
          <div className="st-kv"><span>저장된 기본 위치</span><b>{homeLabel(home)}</b></div>
        </div>
        <p className="st-note">앱을 새로 열 때 이 위치를 기준으로 추천·거리·날씨를 계산해요. 이 기기에만 저장돼요.</p>
        <div className="st-pick">
          <button type="button" className={`chip st-gps${choice === 'gps' ? ' on' : ''}`} aria-pressed={choice === 'gps'} onClick={() => setChoice('gps')}>현재 위치 사용</button>
          <span className="st-step">시·도</span>
          <div className="st-pick-row" role="group" aria-label="시·도 선택">
            {provinces.map((p) => <button type="button" key={p} className={`chip${province === p && choice !== 'gps' ? ' on' : ''}`}
              aria-pressed={province === p} onClick={() => { setProvince(p); if (choice === 'gps') setChoice(''); }}>{p}</button>)}
          </div>
          <span className="st-step">시·군</span>
          <div className="st-pick-row" role="group" aria-label="시·군 선택">
            {options.filter((o) => o.province === province).map((o) => <button type="button" key={o.id} className={`chip${choice === o.id ? ' on' : ''}`}
              aria-pressed={choice === o.id} onClick={() => setChoice(o.id)}>{o.short}</button>)}
          </div>
        </div>
        <button type="button" className="btn-primary st-save" disabled={busy || !choice} onClick={saveHome}>{busy ? '저장 중…' : '기본 위치 저장'}</button>
      </>
    ),
    likes: (
      <>
        <div className="st-card"><div className="st-kv"><span>지금 관심 종목</span><b>{likedNames.length ? likedNames.join(', ') : '없음'}</b></div></div>
        <p className="st-note">고른 종목은 홈 '운동 종목' 맨 앞에 보여요.{guest ? ' 둘러보기 중이라 이 브라우저에만 저장돼요.' : ''}</p>
        <div className="st-chips" role="group" aria-label="관심 운동 종목 선택">
          {sports.map((s) => (
            <button key={s.sport_code} type="button" className={`chip${likes.includes(s.sport_code) ? ' on' : ''}`}
              aria-pressed={likes.includes(s.sport_code)} disabled={busy} onClick={() => toggle(s.sport_code)}>{s.sport_name}</button>
          ))}
        </div>
        <button type="button" className="btn-primary st-save" disabled={busy} onClick={saveInterests}>{busy ? '저장 중…' : `관심 종목 저장 (${likes.length}개 선택)`}</button>
      </>
    ),
    data: (
      <div className="st-card st-list">
        <div className="st-row">
          <div><b>저장한 장소</b><p className="st-note">{savedCount}곳 · 이 기기에 저장돼요</p></div>
          <button type="button" className={`btn-ghost st-small${confirm === 'clear' ? ' st-danger' : ''}`} disabled={busy || !savedCount}
            onClick={() => ask('clear', onClearSaved, '저장한 장소를 모두 지웠어요.')}>{confirm === 'clear' ? '정말 지울까요?' : '모두 지우기'}</button>
        </div>
        <div className="st-row">
          <div><b>설정 초기화</b><p className="st-note">기본 위치{guest ? '·관심 종목' : ''}을 처음 상태로 돌려요</p></div>
          <button type="button" className={`btn-ghost st-small${confirm === 'reset' ? ' st-danger' : ''}`} disabled={busy}
            onClick={() => ask('reset', onReset, '설정을 처음 상태로 돌렸어요.')}>{confirm === 'reset' ? '정말 초기화할까요?' : '초기화'}</button>
        </div>
      </div>
    ),
    theme: (
      <>
        <div className="st-card st-menu" role="radiogroup" aria-label="화면 모드">
          {THEMES.map(([id, label, note]) => (
            <button key={id} type="button" role="radio" aria-checked={theme === id} className="st-menu-item st-option"
              onClick={() => { writeTheme(id); setTheme(id); }}>
              <span className="st-option-text"><span className="st-menu-label">{label}</span><span className="st-note">{note}</span></span>
              <span className={`st-radio${theme === id ? ' on' : ''}`} aria-hidden="true" />
            </button>
          ))}
        </div>
        <p className="st-note">이 기기에만 저장돼요.</p>
      </>
    ),
    info: (
      <>
        <div className="st-card">
          <div className="st-kv"><span>버전</span><b>{pkg.version}</b></div>
          {health && <div className="st-kv"><span>등록된 장소</span><b>{health.place_count}곳 · {health.data_source === 'oracle' ? 'DB' : 'CSV 데이터'}</b></div>}
        </div>
        <div className="st-card">{SOURCES.map(([k, v]) => <div className="st-kv" key={k}><span>{k}</span><b>{v}</b></div>)}</div>
        <p className="st-note">점수와 추천 이유는 정해진 규칙으로 계산하며, 시설 이용 방법은 각 시설에 확인해 주세요.</p>
      </>
    ),
  };

  const title = page ? TITLES[page] : '설정';
  return (
    <>
      <div className="st-scrim" onClick={onClose} />
      <section className="st-screen" role="dialog" aria-modal="true" aria-label={title}>
        <header className="st-top">
          <button type="button" className="st-top-btn" aria-label={page ? '설정으로 돌아가기' : '닫기'} onClick={page ? () => go('') : onClose}>{BACK}</button>
          <h2>{title}</h2>
          <span aria-hidden="true" />
        </header>
        <div className="st-scroll no-scrollbar">
      {page ? (
        <div className="st-body st-page" key={page}>
          {detail[page]}
          {message && <p className="st-message" role="status">{message}</p>}
        </div>
      ) : (
        <div className="st-body st-page" key="home">
          <button type="button" className="st-card st-profile" onClick={() => go('account')} aria-label="계정">
            <span className="st-avatar">{name[0]}</span>
            <span className="st-profile-text"><strong>{name}</strong><span>계정</span></span>
            <span className="st-chevron">{CHEVRON}</span>
          </button>
          {GROUPS.map(([group, rows]) => (
            <div key={group} className="st-group">
              <p className="st-group-title">{group}</p>
              <nav className="st-card st-menu" aria-label={group}>
                {rows.map(([id, label]) => (
                  <button key={id} type="button" className="st-menu-item" onClick={() => go(id)}>
                    <span className={`st-icon st-icon-${id}`}><Icon name={id} /></span>
                    <span className="st-menu-label">{label}</span>
                    <span className="st-chevron">{CHEVRON}</span>
                  </button>
                ))}
              </nav>
            </div>
          ))}
        </div>
      )}
        </div>
      </section>
    </>
  );
}
