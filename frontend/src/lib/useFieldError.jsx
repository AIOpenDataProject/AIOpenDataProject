import { useEffect, useState } from 'react';
import '../components/fieldShake.css';

// 폼에서 빠진·틀린 칸을 알려 준다: 그 칸으로 스크롤해 커서를 옮기고, 칸을 빨갛게 하며 짧게 흔들고, 칸 아래에 이유를 띄운다.
// 칸 감싸는 요소에 data-field="이름" 과 className={`cl-field${fe.cls('이름')}`} 를, 칸 아래에 <FieldErr fe={fe} name="이름" /> 를 둔다.
export default function useFieldError() {
  const [err, setErr] = useState(null); // { field, msg, n }
  const fail = (field, msg) => { setErr((e) => ({ field, msg, n: (e?.n || 0) + 1 })); return false; };
  const clear = (field) => setErr((e) => (e && (!field || e.field === field) ? null : e));
  useEffect(() => {
    if (!err) return;
    const el = document.querySelector(`[data-field="${err.field}"]`);
    if (!el) return;
    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    el.scrollIntoView({ block: 'center', behavior: reduce ? 'auto' : 'smooth' });
    el.querySelector('input:not([type=hidden]), textarea, select, button')?.focus({ preventScroll: true });
  }, [err?.n]); // eslint-disable-line react-hooks/exhaustive-deps
  const on = (field) => err?.field === field;
  return {
    err, fail, clear, on,
    // 같은 칸에서 또 틀려도 다시 흔들리도록 a/b 를 번갈아 붙인다
    cls: (field) => (on(field) ? ` invalid ${err.n % 2 ? 'shake-a' : 'shake-b'}` : ''),
  };
}

export function FieldErr({ fe, name }) {
  return fe.on(name) ? <p className="field-err" role="alert">{fe.err.msg}</p> : null;
}
