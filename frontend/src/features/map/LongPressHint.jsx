import { useEffect, useState } from 'react';

// 지도를 처음 쓸 때 한 번만: 길게 눌러(PC는 오른쪽 클릭) 위치를 고를 수 있다는 짧은 안내.
// 몇 초 뒤 저절로 사라지고, 본 적이 있으면 localStorage 에 기억해 다시 띄우지 않는다.
const KEY = 'flo.map.longPressHint';
const SHOW_MS = 4000;
const FADE_MS = 300;

const seen = () => { try { return localStorage.getItem(KEY) === '1'; } catch { return true; } };
const touchFirst = () => window.matchMedia?.('(hover: none), (pointer: coarse)').matches ?? true;

export default function LongPressHint({ active, top }) {
  const [phase, setPhase] = useState('hidden'); // hidden | in | out
  useEffect(() => {
    if (!active || phase !== 'hidden' || seen()) return;
    try { localStorage.setItem(KEY, '1'); } catch { /* 기억 못 해도 이번엔 보여 준다 */ }
    setPhase('in');
  }, [active, phase]);
  useEffect(() => {
    if (phase !== 'in' && phase !== 'out') return undefined;
    const t = setTimeout(() => setPhase(phase === 'in' ? 'out' : 'done'), phase === 'in' ? SHOW_MS : FADE_MS);
    return () => clearTimeout(t);
  }, [phase]);
  if (phase !== 'in' && phase !== 'out') return null;
  return (
    <div className={`map-hint${phase === 'out' ? ' out' : ''}`} role="status" style={{ top }}>
      {touchFirst() ? '지도를 길게 눌러 장소를 선택할 수 있어요.' : '지도를 오른쪽 클릭해 장소를 선택할 수 있어요.'}
    </div>
  );
}
