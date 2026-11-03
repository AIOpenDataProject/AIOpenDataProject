import { useRef, useState } from 'react';
import Modal from '../../components/Modal.jsx';
import { CODE_LENGTH, CODE_LOCK_MS, CODE_MAX_TRIES, findByCode, normCode } from './logic.js';

// 참여 코드 입력 창. 잘못된 코드를 계속 넣어 보지 못하게 5번 틀리면 1분간 막는다.
export default function CodeSheet({ groups, onFound, onClose }) {
  const [code, setCode] = useState('');
  const [err, setErr] = useState('');
  const tries = useRef(0);
  const lockUntil = useRef(0);

  const submit = (e) => {
    e.preventDefault();
    const now = Date.now();
    if (lockUntil.current > now) return setErr(`여러 번 틀려서 잠시 막혔어요. ${Math.ceil((lockUntil.current - now) / 1000)}초 뒤에 다시 시도해 주세요.`);
    if (code.length !== CODE_LENGTH) return setErr(`참여 코드는 숫자 ${CODE_LENGTH}자리예요.`);
    const g = findByCode(groups, code);
    if (g) return onFound(g, code);
    tries.current += 1;
    if (tries.current >= CODE_MAX_TRIES) {
      tries.current = 0;
      lockUntil.current = now + CODE_LOCK_MS;
      return setErr(`코드가 ${CODE_MAX_TRIES}번 틀렸어요. 1분 뒤에 다시 시도해 주세요.`);
    }
    return setErr(`이 코드로 열린 모임이 없어요. 모임장에게 코드를 다시 확인해 주세요. (${tries.current}/${CODE_MAX_TRIES})`);
  };

  return (
    <Modal title="참여 코드 입력" onClose={onClose}>
      <form className="gm-form gm-code-form" onSubmit={submit}>
        <p className="gm-note">모임장이 단톡방 등에 공유한 숫자 6자리 코드를 입력하세요. 코드를 모르면 초대 전용 모임에 참여할 수 없어요.</p>
        <input
          className="gm-input gm-code-input mono" value={code} maxLength={CODE_LENGTH} inputMode="numeric" autoFocus
          autoComplete="one-time-code" placeholder="숫자 6자리" aria-label="참여 코드"
          onChange={(e) => { setCode(normCode(e.target.value).slice(0, CODE_LENGTH)); setErr(''); }}
        />
        {err && <p className="gm-warn" role="alert">{err}</p>}
        <button type="submit" className="btn-primary">모임 찾기</button>
      </form>
    </Modal>
  );
}
