// 찜 모션: 누른 하트 자리에서 작은 빨간 하트를 만들어 위쪽 찜 목록 아이콘([data-wishlist-target])으로 날려 보낸다.
// 다크 모드 필터(.screen)의 영향을 받지 않도록 body 에 붙였다가 끝나면 지운다.
export const FLY_MS = 620;
const HEART = '<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path fill="#ff3344" d="M12 20s-7-4.4-9.2-8.6C1.3 8.3 3.1 5 6.4 5c2 0 3.6 1.2 4.6 2.6l1 1.3 1-1.3C14 6.2 15.6 5 17.6 5c3.3 0 5.1 3.3 3.6 6.4C19 15.6 12 20 12 20z"/></svg>';

const visibleTarget = () => [...document.querySelectorAll('[data-wishlist-target]')]
  .find((el) => { const r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0; });

export function flyToWishlist(fromEl) {
  if (!fromEl || typeof document === 'undefined') return;
  if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
  const target = visibleTarget();
  if (!target) return;
  const a = fromEl.getBoundingClientRect(), b = target.getBoundingClientRect();
  const x0 = a.left + a.width / 2 - 11, y0 = a.top + a.height / 2 - 11;
  const dx = b.left + b.width / 2 - 11 - x0, dy = b.top + b.height / 2 - 11 - y0;
  const el = document.createElement('div');
  el.className = 'wl-fly';
  el.innerHTML = HEART;
  el.style.cssText = `position:fixed;left:${x0}px;top:${y0}px;width:22px;height:22px;z-index:9999;pointer-events:none;will-change:transform,opacity;`;
  document.body.appendChild(el);
  // 살짝 위로 떠올랐다가(곡선) 아이콘 쪽으로 작아지며 들어간다
  const anim = el.animate([
    { transform: 'translate(0,0) scale(1.15)', opacity: 1 },
    { transform: `translate(${dx * 0.35}px, ${dy * 0.35 - 40}px) scale(.9)`, opacity: 1, offset: 0.4 },
    { transform: `translate(${dx}px, ${dy}px) scale(.4)`, opacity: 0.6 },
  ], { duration: FLY_MS, easing: 'cubic-bezier(.45,0,.25,1)' });
  anim.onfinish = () => el.remove();
  anim.oncancel = () => el.remove();
}
