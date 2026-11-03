import Icon, { ICON } from './Icon.jsx';

// 스마트폰: 아래에서 올라오는 시트 / 넓은 화면: 가운데 창 (CSS가 바꿈)
export default function Modal({ title, out, onClose, foot, children, className = '' }) {
  return (
    <>
      <div className={`scrim${out ? ' out' : ''}`} onClick={onClose} />
      <div className={`modal${out ? ' out' : ''}${className ? ' ' + className : ''}`} role="dialog" aria-modal="true" aria-label={title}>
        <div className="modal-head">
          <h2>{title}</h2>
          <button className="modal-close" aria-label="닫기" onClick={onClose}><Icon path={ICON.close} width={1.9} /></button>
        </div>
        <div className="modal-body no-scrollbar">{children}</div>
        {foot}
      </div>
    </>
  );
}
