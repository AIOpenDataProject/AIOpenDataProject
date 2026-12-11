import BrandMark from './BrandMark.jsx';
import { requestSettings } from '../features/settings/openSettings.js';
import { FILLED } from './TabIconsFilled.jsx';
import WishlistButton from './WishlistButton.jsx';
import './Tabbar.css';

// 설정 버튼 아이콘. 누르면 requestSettings() 로 App 의 설정 화면을 연다(탭바 props 는 그대로 둔다).
const GEAR = <svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/></svg>;

const TABS = [
  ['home', '홈', 'home'],
  ['places', '운동시설', 'grid'],
  ['map', '지도', 'pin'],
  ['groups', '모임', 'users'],
  ['rec', '추천', 'star'],
  ['profile', '프로필', 'person'],
];

function NavIcon({ name, on }) {
  const common = { width: 22, height: 22, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: on ? 2.3 : 1.8, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': true };
  if (on && FILLED[name]) return FILLED[name]; // 지금 탭: 안이 채워진 아이콘
  if (name === 'home') return <svg {...common}><path d="m3.5 10.5 8.5-7 8.5 7V20a1 1 0 0 1-1 1H15v-6H9v6H4.5a1 1 0 0 1-1-1z" /></svg>;
  if (name === 'grid') return <svg {...common}><rect x="3.5" y="4" width="7" height="7" rx="2"/><rect x="13.5" y="4" width="7" height="7" rx="2"/><rect x="3.5" y="14" width="7" height="7" rx="2"/><rect x="13.5" y="14" width="7" height="7" rx="2"/></svg>;
  if (name === 'pin') return <svg {...common}><path d="M12 21s-7-6.2-7-11.5A7 7 0 0 1 19 9.5C19 14.8 12 21 12 21z"/><circle cx="12" cy="9.5" r="2.5"/></svg>;
  if (name === 'users') return <svg {...common}><circle cx="9" cy="8" r="3.4"/><path d="M2.8 20a6.2 6.2 0 0112.4 0M15.5 4.9a3.4 3.4 0 010 6.2M17.6 14.4a6.2 6.2 0 013.6 5.6"/></svg>;
  if (name === 'star') return <svg {...common}><path d="m12 3 1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z"/><path d="m19 16 .7 1.8L21.5 18l-1.8.7L19 20.5l-.7-1.8L16.5 18l1.8-.2z"/></svg>;
  if (name === 'person') return <svg {...common}><circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0116 0"/></svg>;
  return <svg {...common} fill={on ? 'currentColor' : 'none'}><path d="M12 20s-7-4.4-9.2-8.6C1.3 8.3 3.1 5 6.4 5c2 0 3.6 1.2 4.6 2.6l1 1.3 1-1.3C14 6.2 15.6 5 17.6 5c3.3 0 5.1 3.3 3.6 6.4C19 15.6 12 20 12 20z"/></svg>;
}

// v2 시안처럼 PC에서는 상단 내비게이션, 모바일에서는 하단 내비게이션.
// 탭 수는 CSS 변수로 전달해 모바일 열 수와 메뉴 개수가 일치하게 한다.
export default function Tabbar({ tab, onTab, wide, savedCount = 0, onSaved }) {
  const tabs = wide ? TABS : TABS.filter(([id]) => id !== 'rec');
  const activeTab = !wide && tab === 'rec' ? 'home' : tab;
  return (
    <>
      <header className="v2-mobile-header">
        <div className="v2-brand-mark"><BrandMark size={34} /></div>
        <strong className="brand-word">FLO</strong>
        {!wide && <WishlistButton count={savedCount} onClick={onSaved} />}
        <button type="button" className="st-gear" aria-label="설정" onClick={requestSettings}>{GEAR}</button>
      </header>
      <nav className="tabbar" aria-label="주요 메뉴" style={{ '--tab-count': tabs.length }}>
        <div className="tab-brand"><span><BrandMark size={34} /></span><b className="brand-word">FLO</b></div>
        {tabs.map(([id, label, glyph]) => {
          const on = activeTab === id;
          return <button type="button" key={id} className={on ? 'on' : ''} aria-current={on ? 'page' : undefined} onClick={() => onTab(id)}>
            <span className="tab-icon"><NavIcon name={glyph} on={on} /></span>
            {label}
          </button>;
        })}
        {wide && <WishlistButton className="wl-btn-wide" count={savedCount} onClick={onSaved} />}
        <button type="button" className="st-gear-wide" aria-label="설정" onClick={requestSettings}><span className="tab-icon">{GEAR}</span>설정</button>
      </nav>
    </>
  );
}
