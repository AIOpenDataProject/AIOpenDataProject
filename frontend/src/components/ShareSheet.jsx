import { useEffect, useRef, useState } from 'react';
import Modal from './Modal.jsx';
import SportIcon from './SportIcon.jsx';
import './ShareSheet.css';

// 공유창 공통 틀: 정기 모임·번개 모임이 같은 모양을 쓰고, 미리보기 내용만 각자 넘긴다.
const CLOSE_MS = 200;
const DONE_MS = 1500;

const SVG = {
  link: '<path d="M10 14a4.5 4.5 0 006.4 0l3-3a4.5 4.5 0 00-6.4-6.4l-1.2 1.2"/><path d="M14 10a4.5 4.5 0 00-6.4 0l-3 3a4.5 4.5 0 006.4 6.4l1.2-1.2"/>',
  text: '<rect x="8" y="8" width="12" height="12" rx="2.5"/><path d="M16 8V6.5A2.5 2.5 0 0013.5 4h-7A2.5 2.5 0 004 6.5v7A2.5 2.5 0 006.5 16H8"/>',
  share: '<path d="M12 15V4M8 8l4-4 4 4"/><path d="M5 12v6.5A1.5 1.5 0 006.5 20h11a1.5 1.5 0 001.5-1.5V12"/>',
  check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
  join: '<circle cx="9" cy="8" r="3.4"/><path d="M2.8 20a6.2 6.2 0 0112.4 0"/><path d="M19 8v6M16 11h6"/>',
  target: '<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="3.5"/>',
  members: '<circle cx="9" cy="8" r="3.4"/><path d="M2.8 20a6.2 6.2 0 0112.4 0"/><path d="M15.5 4.9a3.4 3.4 0 010 6.2M17.6 14.4a6.2 6.2 0 013.6 5.6"/>',
  calendar: '<rect x="3.5" y="5" width="17" height="15" rx="3"/><path d="M3.5 10h17M8 3v4M16 3v4"/>',
  pin: '<path d="M12 21s7-6.3 7-11a7 7 0 10-14 0c0 4.7 7 11 7 11z"/><circle cx="12" cy="10" r="2.4"/>',
  lock: '<rect x="4.5" y="10.5" width="15" height="9.5" rx="3"/><path d="M8.5 10.5V8a3.5 3.5 0 017 0v2.5"/>',
};

export function ShareIcon({ name, size = 16 }) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} fill="none" stroke="currentColor" strokeWidth="1.8"
      strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" dangerouslySetInnerHTML={{ __html: SVG[name] }} />
  );
}

// 클립보드 복사: 실제로 성공했을 때만 true
async function writeClipboard(text) {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch { /* 아래 방법으로 다시 시도 */ }
  try {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.cssText = 'position:fixed;top:0;left:0;opacity:0;';
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand('copy');
    ta.remove();
    return ok;
  } catch {
    return false;
  }
}

/**
 * kind: '정기 모임' | '번개 모임'
 * preview: { image, sport, title, sub, facts: [{ icon, text }] }
 * code: 초대(참여) 코드가 있으면 보여 준다
 */
export default function ShareSheet({ kind, preview, code, codeLabel = '초대 코드', url, inviteText, shareTitle, hint, toast, onClose }) {
  const [out, setOut] = useState(false);
  const [done, setDone] = useState('');
  const timers = useRef([]);
  useEffect(() => () => timers.current.forEach(clearTimeout), []);
  const later = (fn, ms) => timers.current.push(setTimeout(fn, ms));

  const close = () => {
    if (out) return;
    setOut(true);
    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    later(onClose, reduce ? 0 : CLOSE_MS);
  };

  const copy = async (key, text, okMsg) => {
    const ok = await writeClipboard(text);
    if (!ok) { toast?.('복사하지 못했어요. 다시 시도해 주세요.'); return; }
    toast?.(okMsg);
    setDone(key);
    later(() => setDone((d) => (d === key ? '' : d)), DONE_MS);
  };

  const canShare = typeof navigator !== 'undefined' && typeof navigator.share === 'function';
  const share = async () => {
    if (canShare) {
      try {
        await navigator.share({ title: shareTitle, text: inviteText, url });
        return;
      } catch (err) {
        if (err?.name === 'AbortError') return; // 사용자가 닫음
      }
    }
    // 앱 공유를 못 쓰는 환경: 링크 복사로 대신한다
    copy('share', url, '이 기기에서는 앱 공유가 안 돼서 링크를 복사했어요.');
  };

  const actions = [
    { key: 'link', label: '링크 복사', icon: 'link', run: () => copy('link', url, '링크를 복사했어요.') },
    { key: 'text', label: '초대 문구 복사', icon: 'text', run: () => copy('text', inviteText, '초대 문구를 복사했어요.') },
    { key: 'share', label: '앱으로 공유', icon: 'share', run: share },
  ];

  return (
    <Modal title="모임 공유하기" out={out} onClose={close} className="share-sheet">
      <div className="ss-card">
        <div className="ss-card-top">
          <span className="ss-kind">{kind}</span>
          <span className="ss-brand" aria-label="FLO">FLO</span>
        </div>
        <div className="ss-hero">
          <span className="ss-thumb">
            {preview.image
              ? <img src={preview.image} alt="" width="56" height="56" />
              : <SportIcon code={preview.sport} size={30} color="#009b95" />}
          </span>
          <div className="ss-title">
            <strong>{preview.title}</strong>
            {preview.sub && <p>{preview.sub}</p>}
          </div>
        </div>
        {preview.facts?.length > 0 && (
          <ul className="ss-facts">
            {preview.facts.map((f) => (
              <li key={f.text}>
                <ShareIcon name={f.icon} size={15} />
                <span>{f.label && <em>{f.label}</em>}{f.text}</span>
              </li>
            ))}
          </ul>
        )}
        {code && (
          <div className="ss-code">
            <span>{codeLabel}</span>
            <b className="mono">{code}</b>
          </div>
        )}
      </div>

      {hint && <p className="ss-hint">{hint}</p>}

      <div className="ss-actions">
        {actions.map((a) => (
          <button key={a.key} type="button" className={`ss-act${done === a.key ? ' done' : ''}`} onClick={a.run}>
            <span className="ss-act-circle">
              <ShareIcon name={done === a.key ? 'check' : a.icon} size={22} />
            </span>
            <span className="ss-act-label">{a.label}</span>
          </button>
        ))}
      </div>
    </Modal>
  );
}
