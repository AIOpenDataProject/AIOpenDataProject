import { useState } from 'react';
import Icon, { ICON } from './Icon.jsx';
import BrandMark from './BrandMark.jsx';

// 시안과 같은 로그인 화면. 회원 기능은 아직 없어서 형식만 확인하고 들어간다.
export default function Login({ onDone, toast }) {
  const [email, setEmail] = useState('');
  const [pw, setPw] = useState('');
  const [show, setShow] = useState(false);
  const [err, setErr] = useState('');

  const submit = (e) => {
    e.preventDefault();
    const m = email.trim();
    if (!m) return setErr('이메일을 입력해 주세요');
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(m)) return setErr('이메일 형식을 확인해 주세요');
    if (pw.length < 4) return setErr('비밀번호는 4자 이상 입력해 주세요');
    onDone();
  };
  const field = (value, isErr) => `login-field${isErr ? ' error' : value ? ' filled' : ''}`;

  return (
    <section className="login">
      <div className="login-top">
        <span className="login-logo"><BrandMark size={26} /></span>
        <h1>오늘, 뭐 하고 운동하지?<br />전북의 운동 장소를 찾고</h1>
        <p>내 주변 운동시설을 찾고, 날씨와 거리까지 고려해 운동 장소를 추천받아 보세요.</p>
      </div>
      <form className="login-form" onSubmit={submit}>
        <div className={field(email, err && !email)}>
          <Icon path={ICON.mail} stroke="#8aa89c" />
          <input type="email" placeholder="이메일" autoComplete="email" value={email} onChange={(e) => { setEmail(e.target.value); setErr(''); }} />
        </div>
        <div className={`${field(pw, err && email)} pw`}>
          <Icon path={ICON.lock} stroke="#8aa89c" />
          <input type={show ? 'text' : 'password'} placeholder="비밀번호" autoComplete="current-password" value={pw} onChange={(e) => { setPw(e.target.value); setErr(''); }} />
          <button type="button" className="icon-btn" aria-label="비밀번호 보기" onClick={() => setShow(!show)}>
            <Icon path={show ? ICON.eye : ICON.eyeOff} size={19} stroke="#8aa89c" />
          </button>
        </div>
        {err && <div className="auth-err">{err}</div>}
        <button type="submit" className="btn-primary btn-login">로그인</button>
        <div className="login-links">
          <button type="button" className="link-strong" onClick={onDone}>가입 없이 둘러보기</button>
          <span className="divider" />
          <span className="link-soft">시연 모드</span>
        </div>
      </form>
      <div className="login-foot">현재 main은 인증 서버가 연결되지 않은 시연 버전입니다.<br />실제 로그인·회원가입은 추후 통합됩니다.</div>
    </section>
  );
}
