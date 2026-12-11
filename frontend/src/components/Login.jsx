import { useEffect, useState } from 'react';
import Icon, { ICON } from './Icon.jsx';
import BrandMark from './BrandMark.jsx';
import { api } from '../lib/api.js';
import { readGuestLikes } from '../features/settings/homeLocation.js';

export default function Login({ onLogin, onSignup, onGuest, dbDown, loading, error, onRetry }) {
  const [signup, setSignup] = useState(false);
  const [login, setLogin] = useState('');
  const [pw, setPw] = useState('');
  const [repeat, setRepeat] = useState('');
  const [nick, setNick] = useState('');
  // 둘러보기에서 고른 관심 운동이 있으면 그것으로 시작
  const [likes, setLikes] = useState(() => { const g = readGuestLikes(); return g.length ? g : ['RUNNING']; });
  const [sports, setSports] = useState([]);
  const [remember, setRemember] = useState(false);
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  useEffect(() => { let alive = true; api.sports().then((data) => { if (alive) setSports(data.items); }).catch(() => {}); return () => { alive = false; }; }, []);
  const submit = async (event) => {
    event.preventDefault();
    if (busy || loading) return;
    if (!login.trim() || !pw) return setErr('아이디와 비밀번호를 입력해 주세요.');
    if (signup && pw !== repeat) return setErr('비밀번호 확인이 일치하지 않아요.');
    if (signup && !likes.length) return setErr('관심 운동을 한 개 이상 선택해 주세요.');
    setBusy(true); setErr('');
    try {
      const data = { login_id: login.trim(), password: pw, remember };
      if (signup) await onSignup({ ...data, nickname: nick.trim(), sports: likes });
      else await onLogin(data);
      setPw(''); setRepeat('');
    } catch (e) { setErr(e.message); }
    finally { setBusy(false); }
  };
  const field = (value) => `login-field${value ? ' filled' : ''}`;
  return <section className={`login member-login${signup ? ' signing-up' : ''}`} aria-label={signup ? '회원가입' : '로그인'}>
    <div className="login-top">
      <div className="login-brand">
        <span className="login-logo"><BrandMark size={52} /></span>
        <p className="brand-word login-word">FLO</p>
      </div>
      <p>내 주변 운동시설을 찾고, 날씨와 거리까지 고려해 운동 장소를 추천받아 보세요.</p>
    </div>
    <form className="login-form member-form" onSubmit={submit}>
      <h2>{signup ? '회원가입' : '로그인'}</h2>
      {dbDown && <div className="auth-notice" role="status">
        지금은 데이터베이스에 연결되지 않아 로그인·회원가입·모임 기능을 쓸 수 없어요.
        아래 <b>로그인 없이 둘러보기</b>로 장소 검색·추천은 그대로 볼 수 있어요.
      </div>}
      <div className={field(login)}>
        <Icon path={ICON.mail} stroke="#8aa89c" />
        <input type="text" aria-label="아이디" placeholder="아이디 또는 이메일" autoComplete="username" maxLength={254} value={login} disabled={busy || loading} onChange={(e) => { setLogin(e.target.value); setErr(''); }} />
      </div>
      {signup && <>
        <p className="member-hint">아이디는 영문 소문자·숫자 및 . _ @ + - 조합으로 4자 이상 입력해 주세요.</p>
        <div className={field(nick)}><input aria-label="닉네임" placeholder="닉네임 (2~10자)" autoComplete="nickname" minLength={2} maxLength={10} value={nick} disabled={busy} onChange={(e) => setNick(e.target.value)} required /></div>
      </>}
      <div className={`${field(pw)} pw`}>
        <Icon path={ICON.lock} stroke="#8aa89c" />
        <input type={show ? 'text' : 'password'} aria-label="비밀번호" placeholder={signup ? '비밀번호 (영문·숫자 포함 8자 이상)' : '비밀번호'} autoComplete={signup ? 'new-password' : 'current-password'} maxLength={128} value={pw} disabled={busy || loading} onChange={(e) => { setPw(e.target.value); setErr(''); }} />
        <button type="button" className="icon-btn" aria-label="비밀번호 보기" onClick={() => setShow(!show)}><Icon path={show ? ICON.eye : ICON.eyeOff} size={19} stroke="#8aa89c" /></button>
      </div>
      {signup && <>
        <div className={field(repeat)}><input type={show ? 'text' : 'password'} aria-label="비밀번호 확인" placeholder="비밀번호 확인" autoComplete="new-password" maxLength={128} value={repeat} disabled={busy} onChange={(e) => setRepeat(e.target.value)} required /></div>
        <fieldset className="member-sports"><legend>관심 운동 (한 개 이상)</legend><div className="member-chips">
          {sports.map((s) => <button key={s.sport_code} type="button" className={`chip${likes.includes(s.sport_code) ? ' on' : ''}`} aria-pressed={likes.includes(s.sport_code)} disabled={busy} onClick={() => setLikes((current) => current.includes(s.sport_code) ? current.filter((c) => c !== s.sport_code) : [...current, s.sport_code])}>{s.sport_name}</button>)}
          {!sports.length && <span className="member-hint">운동 목록을 불러오지 못해 기본 관심 운동은 러닝으로 설정돼요.</span>}
        </div></fieldset>
      </>}
      <label className="member-remember"><input type="checkbox" checked={remember} onChange={(e) => setRemember(e.target.checked)} disabled={busy || loading} />로그인 유지</label>
      {(err || error) && <div className="auth-err" role="alert">{err || error}</div>}
      {loading && <p className="member-hint" role="status">로그인 상태를 확인하고 있어요.</p>}
      <button type="submit" className="btn-primary btn-login" disabled={busy || loading}>{busy ? '처리 중…' : signup ? '가입하기' : '로그인'}</button>
      <div className="login-links">
        <button type="button" className="link-strong" disabled={busy} onClick={() => { setSignup(!signup); setErr(''); setPw(''); setRepeat(''); }}>{signup ? '로그인으로 돌아가기' : '회원가입'}</button>
        {error && <button type="button" disabled={busy || loading} onClick={onRetry}>다시 연결</button>}
      </div>
      <button type="button" className="btn-ghost btn-guest" disabled={busy} onClick={onGuest}>로그인 없이 둘러보기</button>
      <p className="member-hint">둘러보기에서는 장소 검색·추천·저장을 쓸 수 있고, 모임은 이 기기에만 저장되는 체험으로 써 볼 수 있어요. 나중에 로그인하면 저장한 장소를 계정으로 옮겨 드려요.</p>
    </form>
  </section>;
}
