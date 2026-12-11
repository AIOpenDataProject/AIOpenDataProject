import { useEffect, useState } from 'react';
import Icon, { ICON } from './Icon.jsx';
import BrandMark from './BrandMark.jsx';
import { api } from '../lib/api.js';
import { readGuestLikes } from '../features/settings/homeLocation.js';
import './fieldShake.css';

const ORDER = ['login', 'nick', 'pw', 'repeat', 'sports'];
// 서버 입력 검사(pydantic)는 'login_id: String should have…' 처럼 영어로 답한다 → 칸별 한국어 문구로 바꾼다
const SERVER_FIELD = {
  login_id: '아이디는 영문 소문자·숫자 조합으로 4자 이상 입력해 주세요.',
  password: '비밀번호를 확인해 주세요.',
  nickname: '닉네임은 2~10자로 입력해 주세요.',
  sports: '관심 운동을 한 개 이상 선택해 주세요.',
};
function korean(msg = '') {
  const m = /^(login_id|password|nickname|sports)\b[^:]*:/.exec(msg);
  if (m) return SERVER_FIELD[m[1]];
  return /^[\x00-\x7F]+$/.test(msg) ? '입력한 정보를 다시 확인해 주세요.' : msg; // 남은 영어 문구도 그대로 보이지 않게
}
const PW_RULE = /^(?=.*[A-Za-z])(?=.*\d).{8,}$/;
// 서버 오류 문구 → 틀린 칸 (auth.py 문구 기준). 칸을 알 수 없는 오류(연결 등)는 빈 배열
function fieldsOf(msg = '') {
  if (msg.includes('아이디 또는 비밀번호')) return ['login', 'pw'];
  if (msg.includes('아이디 또는 닉네임')) return ['login', 'nick'];
  if (msg.includes('아이디')) return ['login'];
  if (msg.includes('닉네임')) return ['nick'];
  if (msg.includes('비밀번호 확인')) return ['repeat'];
  if (msg.includes('비밀번호')) return ['pw'];
  return [];
}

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
  // 오류: { msg, fields: 틀린 칸들, n: 흔들 때마다 +1 }
  const [err, setErrState] = useState({ msg: '', fields: [], n: 0 });
  const fail = (raw, fields) => {
    const msg = korean(raw);
    setErrState((e) => ({ msg, fields: fields || fieldsOf(msg), n: e.n + 1 }));
  };
  const clearErr = (name) => setErrState((e) => (!e.msg || (name && e.fields.length && !e.fields.includes(name)) ? e : { msg: '', fields: [], n: e.n }));
  useEffect(() => { let alive = true; api.sports().then((data) => { if (alive) setSports(data.items); }).catch(() => {}); return () => { alive = false; }; }, []);
  const submit = async (event) => {
    event.preventDefault();
    if (busy || loading) return;
    if (!login.trim() || !pw) return fail('아이디와 비밀번호를 입력해 주세요.', [!login.trim() && 'login', !pw && 'pw'].filter(Boolean));
    // 서버와 같은 기준으로 먼저 확인 (auth.py: 아이디 4자 이상, 닉네임 2자 이상, 가입 비밀번호 영문+숫자 8자 이상)
    if (login.trim().length < 4) return fail('아이디는 4자 이상 입력해 주세요.', ['login']);
    if (signup && nick.trim().length < 2) return fail('닉네임은 2자 이상 입력해 주세요.', ['nick']);
    if (signup && !PW_RULE.test(pw)) return fail('비밀번호는 영문과 숫자를 포함해 8자 이상 입력해 주세요.', ['pw']);
    if (signup && pw !== repeat) return fail('비밀번호 확인이 일치하지 않아요.', ['repeat']);
    if (signup && !likes.length) return fail('관심 운동을 한 개 이상 선택해 주세요.', ['sports']);
    setBusy(true); setErrState((e) => ({ msg: '', fields: [], n: e.n }));
    try {
      const data = { login_id: login.trim(), password: pw, remember };
      if (signup) await onSignup({ ...data, nickname: nick.trim(), sports: likes });
      else await onLogin(data);
      setPw(''); setRepeat('');
    } catch (e) { fail(e.message); }
    finally { setBusy(false); }
  };
  const bad = (name) => err.msg && err.fields.includes(name);
  const shake = err.n % 2 ? 'shake-a' : 'shake-b';
  const field = (value, name) => `login-field${value ? ' filled' : ''}${bad(name) ? ` invalid ${shake}` : ''}`;
  // 이유는 틀린 칸 중 마지막 칸 바로 아래에 한 번만
  const lastBad = ORDER.filter((n) => bad(n)).pop();
  const below = (name) => (lastBad === name ? <p className="field-err" role="alert">{err.msg}</p> : null);
  const general = err.msg && !err.fields.length ? err.msg : error && korean(error);
  return <section className={`login member-login${signup ? ' signing-up' : ''}`} aria-label={signup ? '회원가입' : '로그인'}>
    <div className="login-top">
      <div className="login-brand">
        <span className="login-logo"><BrandMark size={52} /></span>
        <p className="brand-word login-word">FLO</p>
      </div>
      <p>내 주변 운동시설을 찾고, 날씨와 거리까지 고려해 운동 장소를 추천받아 보세요.</p>
    </div>
    <form className="login-form member-form" onSubmit={submit} noValidate>
      <h2>{signup ? '회원가입' : '로그인'}</h2>
      {dbDown && <div className="auth-notice" role="status">
        지금은 데이터베이스에 연결되지 않아 로그인·회원가입·모임 기능을 쓸 수 없어요.
        아래 <b>로그인 없이 둘러보기</b>로 장소 검색·추천은 그대로 볼 수 있어요.
      </div>}
      <div className={field(login, 'login')}>
        <Icon path={ICON.mail} stroke="#8aa89c" />
        <input type="text" aria-label="아이디" aria-invalid={bad('login') || undefined} placeholder="아이디 또는 이메일" autoComplete="username" maxLength={254} value={login} disabled={busy || loading} onChange={(e) => { setLogin(e.target.value); clearErr('login'); }} />
      </div>
      {below('login')}
      {signup && <>
        <p className="member-hint">아이디는 영문 소문자·숫자 및 . _ @ + - 조합으로 4자 이상 입력해 주세요.</p>
        <div className={field(nick, 'nick')}><input aria-label="닉네임" aria-invalid={bad('nick') || undefined} placeholder="닉네임 (2~10자)" autoComplete="nickname" minLength={2} maxLength={10} value={nick} disabled={busy} onChange={(e) => { setNick(e.target.value); clearErr('nick'); }} required /></div>
        {below('nick')}
      </>}
      <div className={`${field(pw, 'pw')} pw`}>
        <Icon path={ICON.lock} stroke="#8aa89c" />
        <input type={show ? 'text' : 'password'} aria-label="비밀번호" aria-invalid={bad('pw') || undefined} placeholder={signup ? '비밀번호 (영문·숫자 포함 8자 이상)' : '비밀번호'} autoComplete={signup ? 'new-password' : 'current-password'} maxLength={128} value={pw} disabled={busy || loading} onChange={(e) => { setPw(e.target.value); clearErr('pw'); }} />
        <button type="button" className="icon-btn" aria-label="비밀번호 보기" onClick={() => setShow(!show)}><Icon path={show ? ICON.eye : ICON.eyeOff} size={19} stroke="#8aa89c" /></button>
      </div>
      {below('pw')}
      {signup && <>
        <div className={field(repeat, 'repeat')}><input type={show ? 'text' : 'password'} aria-label="비밀번호 확인" aria-invalid={bad('repeat') || undefined} placeholder="비밀번호 확인" autoComplete="new-password" maxLength={128} value={repeat} disabled={busy} onChange={(e) => { setRepeat(e.target.value); clearErr('repeat'); }} required /></div>
        {below('repeat')}
        <fieldset className={`member-sports${bad('sports') ? ` invalid ${shake}` : ''}`}><legend>관심 운동 (한 개 이상)</legend><div className="member-chips">
          {sports.map((s) => <button key={s.sport_code} type="button" className={`chip${likes.includes(s.sport_code) ? ' on' : ''}`} aria-pressed={likes.includes(s.sport_code)} disabled={busy} onClick={() => { clearErr('sports'); setLikes((current) => current.includes(s.sport_code) ? current.filter((c) => c !== s.sport_code) : [...current, s.sport_code]); }}>{s.sport_name}</button>)}
          {!sports.length && <span className="member-hint">운동 목록을 불러오지 못해 기본 관심 운동은 러닝으로 설정돼요.</span>}
        </div></fieldset>
        {below('sports')}
      </>}
      <label className="member-remember"><input type="checkbox" checked={remember} onChange={(e) => setRemember(e.target.checked)} disabled={busy || loading} />로그인 유지</label>
      {general && <div className="auth-err" role="alert">{general}</div>}
      {loading && <p className="member-hint" role="status">로그인 상태를 확인하고 있어요.</p>}
      <button type="submit" className="btn-primary btn-login" disabled={busy || loading}>{busy ? '처리 중…' : signup ? '가입하기' : '로그인'}</button>
      <div className="login-links">
        <button type="button" className="link-strong" disabled={busy} onClick={() => { setSignup(!signup); clearErr(); setPw(''); setRepeat(''); }}>{signup ? '로그인으로 돌아가기' : '회원가입'}</button>
        {error && <button type="button" disabled={busy || loading} onClick={onRetry}>다시 연결</button>}
      </div>
      <button type="button" className="btn-ghost btn-guest" disabled={busy} onClick={onGuest}>로그인 없이 둘러보기</button>
      <p className="member-hint">둘러보기에서는 장소 검색·추천·저장을 쓸 수 있고, 모임은 이 기기에만 저장되는 체험으로 써 볼 수 있어요. 나중에 로그인하면 저장한 장소를 계정으로 옮겨 드려요.</p>
    </form>
  </section>;
}
