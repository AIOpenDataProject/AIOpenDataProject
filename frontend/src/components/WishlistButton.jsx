import { useEffect, useRef, useState } from 'react';
import { FLY_MS } from '../lib/flyToWishlist.js';
import './heart.css';

// 위쪽 찜 목록 아이콘(하트 + 개수). 개수가 늘면 날아온 하트가 닿는 때에 맞춰 숫자를 올리고 배지를 톡 튀게 한다.
export default function WishlistButton({ count = 0, onClick, className = '' }) {
  const [shown, setShown] = useState(count);
  const [bump, setBump] = useState(false);
  const first = useRef(true);
  useEffect(() => {
    if (first.current) { first.current = false; setShown(count); return undefined; }
    if (count <= shown) { setShown(count); return undefined; }
    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const t = setTimeout(() => { setShown(count); setBump(true); }, reduce ? 0 : FLY_MS - 60);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [count]);
  useEffect(() => {
    if (!bump) return undefined;
    const t = setTimeout(() => setBump(false), 450);
    return () => clearTimeout(t);
  }, [bump]);
  return (
    <button type="button" className={`wl-btn${bump ? ' bump' : ''} ${className}`.trim()} data-wishlist-target onClick={onClick}
      aria-label={`찜 목록 ${shown}개`}>
      <svg viewBox="0 0 24 24" width="23" height="23" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinejoin="round" aria-hidden="true">
        <path d="M12 20s-7-4.4-9.2-8.6C1.3 8.3 3.1 5 6.4 5c2 0 3.6 1.2 4.6 2.6l1 1.3 1-1.3C14 6.2 15.6 5 17.6 5c3.3 0 5.1 3.3 3.6 6.4C19 15.6 12 20 12 20z" />
      </svg>
      {shown > 0 && <span className="wl-badge">{shown > 99 ? '99+' : shown}</span>}
    </button>
  );
}
