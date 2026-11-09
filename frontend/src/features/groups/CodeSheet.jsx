import { useRef, useState } from 'react';
import Modal from '../../components/Modal.jsx';
import { CODE_LENGTH, CODE_LOCK_MS, CODE_MAX_TRIES, normCode } from './logic.js';

export default function CodeSheet({ onLookup, onFound, onClose }) {
  const [code, setCode] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const pending = useRef(false);
  const tries = useRef(0);
  const lockUntil = useRef(0);
  const submit = async (event) => {
    event.preventDefault();
    if (pending.current) return;
    const now = Date.now();
    if (lockUntil.current > now) return setErr(`${Math.ceil((lockUntil.current - now) / 1000)}초 뒤에 다시 시도해 주세요.`);
    if (code.length !== CODE_LENGTH) return setErr(`참여 코드는 숫자 ${CODE_LENGTH}자리예요.`);
    pending.current = true; setBusy(true); setErr('');
    try {
      const result = await onLookup(code);
      tries.current = 0; onFound(result, code);
    } catch (e) {
      if ([403, 404].includes(e.status)) tries.current += 1;
      if (tries.current >= CODE_MAX_TRIES || e.status === 429) {
        tries.current = 0; lockUntil.current = now + CODE_LOCK_MS;
        setErr('여러 번 시도해서 잠시 막혔어요. 1분 뒤에 다시 시도해 주세요.');
      } else setErr(e.message);
    } finally { pending.current = false; setBusy(false); }
  };
  return <Modal title="참여 코드 입력" onClose={onClose}>
    <form className="gm-form gm-code-form" onSubmit={submit}>
      <p className="gm-note">모임장이 공유한 숫자 6자리 코드를 입력하세요. 코드를 모르면 초대 전용 모임에 참여할 수 없어요.</p>
      <input className="gm-input gm-code-input mono" value={code} maxLength={CODE_LENGTH} inputMode="numeric" autoFocus disabled={busy}
        autoComplete="one-time-code" placeholder="숫자 6자리" aria-label="참여 코드" onChange={(e) => { setCode(normCode(e.target.value).slice(0, CODE_LENGTH)); setErr(''); }} />
      {err && <p className="gm-warn" role="alert">{err}</p>}
      <button type="submit" className="btn-primary" disabled={busy}>{busy ? '확인 중…' : '모임 찾기'}</button>
    </form>
  </Modal>;
}
