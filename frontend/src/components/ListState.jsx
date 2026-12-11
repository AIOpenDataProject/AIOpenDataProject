// 목록이 비었거나 불러오는 중일 때 보여 줄 문구. 보여 줄 게 없으면 null
export function ListSkeleton({ rows = 5, label = '추천 목록을 계산하는 중이에요…' }) {
  return (
    <div className="sk-list" role="status" aria-live="polite" aria-busy="true">
      <span className="sr-only">{label}</span>
      {Array.from({ length: rows }, (_, i) => (
        <div className="row sk-row" key={i} aria-hidden="true">
          <div className="sk sk-rank" />
          <div className="sk-main">
            <div className="sk sk-meta" />
            <div className="sk sk-name" style={{ width: `${62 - (i % 3) * 12}%` }} />
            <div className="sk sk-sum" />
            <div className="sk-tags"><div className="sk sk-tag" /><div className="sk sk-tag" /></div>
          </div>
        </div>
      ))}
    </div>
  );
}

// skeleton: 화면마다 실제 배치와 같은 스켈레톤(없으면 목록 줄 모양)
export default function ListState({ loading, error, count, onReload, skeleton }) {
  if (loading) return skeleton || <ListSkeleton />;
  if (error) {
    return (
      <div className="empty" role="alert">
        목록을 불러오지 못했어요.<br />{error}
        <button type="button" className="more-btn" onClick={onReload}>다시 시도</button>
      </div>
    );
  }
  if (!count) return <div className="empty">조건에 맞는 장소가 없어요.<br />필터를 줄이거나 지도를 옮겨 다시 검색해 보세요.</div>;
  return null;
}
