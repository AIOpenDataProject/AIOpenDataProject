import { useEffect, useRef } from 'react';
import Icon, { ICON } from './Icon.jsx';

const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

// 스마트폰: 아래에서 올라오는 시트 / 넓은 화면: 가운데 창 (CSS가 바꿈)
// 키보드: 열리면 창 안으로 포커스가 들어오고, Esc 로 닫히며, Tab 은 창 안에서만 돈다.
// 닫히면 창을 열었던 버튼으로 포커스를 돌려준다.
export default function Modal({ title, out, onClose, foot, children, className = '' }) {
  const box = useRef(null);

  useEffect(() => {
    const opener = document.activeElement;
    const el = box.current;
    // 안쪽 입력칸이 autoFocus 로 이미 포커스를 가져갔으면 그대로 둔다
    if (el && !el.contains(document.activeElement)) el.focus({ preventScroll: true });
    return () => {
      if (opener && opener !== document.body && document.contains(opener)) opener.focus?.({ preventScroll: true });
    };
  }, []);

  const onKeyDown = (e) => {
    if (e.key === 'Escape') {
      e.stopPropagation(); // 겹친 창이 있으면 맨 위 창만 닫는다
      onClose?.();
      return;
    }
    if (e.key !== 'Tab') return;
    const list = [...box.current.querySelectorAll(FOCUSABLE)].filter((n) => n.offsetParent !== null);
    if (!list.length) { e.preventDefault(); return; }
    const first = list[0], last = list[list.length - 1];
    if (e.shiftKey && (document.activeElement === first || document.activeElement === box.current)) {
      e.preventDefault(); last.focus();
    } else if (!e.shiftKey && document.activeElement === last) {
      e.preventDefault(); first.focus();
    }
  };

  return (
    <>
      <div className={`scrim${out ? ' out' : ''}`} onClick={onClose} />
      <div
        ref={box} tabIndex={-1} onKeyDown={onKeyDown}
        className={`modal${out ? ' out' : ''}${className ? ' ' + className : ''}`} role="dialog" aria-modal="true" aria-label={title}
      >
        <div className="modal-head">
          <h2>{title}</h2>
          <button type="button" className="modal-close" aria-label="닫기" onClick={onClose}><Icon path={ICON.close} width={1.9} /></button>
        </div>
        <div className="modal-body no-scrollbar">{children}</div>
        {foot}
      </div>
    </>
  );
}
