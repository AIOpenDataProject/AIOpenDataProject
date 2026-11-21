import Row from '../../components/Row.jsx';
import { keyOf } from '../../lib/logic.js';

// 지도 탭 아래 장소 목록(바텀시트)의 '저장 | 전체' 탭. 저장이 첫 번째 탭이자 기본 화면이다.
export function SheetTabs({ view, onView, savedCount }) {
  return (
    <div className="st-sheet-tabs" role="tablist" aria-label="장소 목록 종류">
      {[['saved', `저장 ${savedCount}`], ['all', '전체']].map(([id, label]) => (
        <button key={id} type="button" role="tab" aria-selected={view === id} className={view === id ? 'on' : ''} onClick={() => onView(id)}>{label}</button>
      ))}
    </div>
  );
}

// 저장 탭의 목록. 비어 있으면 안내와 '전체 장소 보기' 버튼
export function SavedSheetList({ items, mode, weather, onOpen, onAll }) {
  if (!items.length) {
    return (
      <div className="st-sheet-empty">
        <strong>아직 저장한 장소가 없어요</strong>
        <p>장소 카드의 저장 버튼을 누르면 여기에 모여요.</p>
        <button type="button" className="btn-primary" onClick={onAll}>전체 장소 보기</button>
      </div>
    );
  }
  return items.map((it) => <Row key={keyOf(it)} it={it} mode={mode} weather={weather} onOpen={() => onOpen(keyOf(it))} />);
}
