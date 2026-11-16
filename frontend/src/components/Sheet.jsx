import { useRef } from 'react';

// 스마트폰 화면의 바텀시트. 손잡이를 끌면 높이가 바뀌고, 놓으면 가까운 높이(snaps)에 붙는다.
// 넓은 화면에서는 CSS가 왼쪽 패널로 바꿔서, 드래그 없이 그대로 쓴다.
export default function Sheet({ height, dragging, snaps, onDrag, onSnap, index, head, children }) {
  const drag = useRef(null);

  const down = (e) => {
    drag.current = { y: e.clientY, base: height, moved: false, h: height };
    e.currentTarget.setPointerCapture?.(e.pointerId);
  };
  const move = (e) => {
    const d = drag.current;
    if (!d) return;
    d.h = Math.min(snaps[snaps.length - 1], Math.max(snaps[0], d.base + (d.y - e.clientY)));
    if (Math.abs(d.h - d.base) > 3) d.moved = true;
    onDrag(d.h);
  };
  const up = () => {
    const d = drag.current;
    if (!d) return;
    drag.current = null;
    if (d.moved) onSnap(snaps.reduce((best, v, i) => (Math.abs(v - d.h) < Math.abs(snaps[best] - d.h) ? i : best), 0));
    else onSnap((index + 1) % snaps.length); // 손잡이를 누르기만 하면 다음 높이로
  };

  return (
    <div className={`sheet${dragging ? ' dragging' : ''}`} style={{ height }}>
      <div className="grab" onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}><i /></div>
      {head}
      <div className="sheet-list no-scrollbar">{children}</div>
    </div>
  );
}
