// 지도 위 '저장' 칩이 눌려 있는데 저장한 장소가 없을 때 아래 목록에 보이는 안내 (⑥)
export default function MapSavedEmpty({ onAll }) {
  return (
    <div className="st-sheet-empty">
      <strong>아직 저장한 장소가 없어요</strong>
      <p>장소 카드의 저장 버튼을 누르면 지도와 여기에 모여요.</p>
      <button type="button" className="btn-primary" onClick={onAll}>전체 장소 보기</button>
    </div>
  );
}
