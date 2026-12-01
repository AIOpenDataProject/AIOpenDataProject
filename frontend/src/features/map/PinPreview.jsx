import Icon, { ICON } from '../../components/Icon.jsx';
import usePointAddress from './usePointAddress.js';

export default function PinPreview({
  point, title, bottom, ready, onClose, children,
}) {
  const address = usePointAddress(point, ready);

  return (
    <section
      className="preview map-pin-preview"
      style={{ bottom }}
      aria-label={title}
    >
      <div className="preview-head">
        <div className="row-main">
          <div className="row-name" style={{ fontSize: 16 }}>
            {title}
          </div>
          <div className="row-summary" aria-live="polite">
            {address}
          </div>
          {point.memo && (
            <div className="row-summary">{point.memo}</div>
          )}
        </div>

        <button
          type="button"
          className="preview-close"
          aria-label="위치 정보 닫기"
          onClick={onClose}
        >
          <Icon path={ICON.close} size={20} />
        </button>
      </div>

      <div className="preview-actions">{children}</div>
    </section>
  );
}
