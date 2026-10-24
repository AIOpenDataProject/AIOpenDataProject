import Icon, { ICON } from './Icon.jsx';

const TABS = [
  ['map', '탐색', ICON.pin],
  ['rec', '추천', ICON.chart],
  ['saved', '저장', ICON.save],
];

// 스마트폰: 아래 탭바 / 넓은 화면: 왼쪽 패널 위 메뉴 (로고는 넓은 화면에서만 보임)
export default function Tabbar({ tab, savedCount, onTab }) {
  return (
    <nav className="tabbar">
      <div className="tab-brand"><span><Icon path={ICON.logo} size={17} stroke="#fff" width={1.9} /></span>플레이리스트</div>
      {TABS.map(([id, label, path]) => {
        const on = tab === id;
        return (
          <button key={id} className={on ? 'on' : ''} onClick={() => onTab(id)}>
            <span className="tab-icon">
              <Icon path={path} size={24} stroke={on ? '#0f2a22' : '#9bb5aa'} width={on ? 2 : 1.6} />
              {id === 'saved' && savedCount > 0 && <span className="tab-badge">{savedCount}</span>}
            </span>
            {label}
          </button>
        );
      })}
    </nav>
  );
}
