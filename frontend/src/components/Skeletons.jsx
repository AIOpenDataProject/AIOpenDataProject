// 처음 불러오는 동안 실제 화면과 같은 배치로 먼저 그리는 회색 상자들. 실제 카드와 같은 클래스(틀)를 써서 자리가 그대로 맞는다.
import './skeleton.css';

const Box = ({ w, h, r, style, className = '' }) => (
  <div className={`sk ${className}`.trim()} style={{ width: w, height: h, borderRadius: r, ...style }} />
);

// 운동시설 목록: 시설 카드 격자
export function PlaceGridSkeleton({ count = 6 }) {
  return (
    <div className="v2-places-grid sk-grid" role="status" aria-busy="true" aria-live="polite">
      <span className="sr-only">운동시설을 불러오는 중이에요…</span>
      {Array.from({ length: count }, (_, i) => (
        <article className="v2-place-card sk-card" key={i} aria-hidden="true">
          <div className="v2-place-open">
            <div className="v2-place-visual sk" />
            <div className="v2-place-content">
              <Box w={`${72 - (i % 3) * 12}%`} h={15} />
              <Box w="42%" h={11} />
              <Box w="58%" h={11} />
            </div>
          </div>
          <Box className="sk-heart" w={22} h={22} r={11} />
        </article>
      ))}
    </div>
  );
}

// 추천 운동 장소: 1위 카드 + 다른 추천 카드
export function RecSkeleton({ rest = 3 }) {
  return (
    <div role="status" aria-busy="true" aria-live="polite">
      <span className="sr-only">추천 장소를 계산하는 중이에요…</span>
      <div className="rc-top sk-card" aria-hidden="true">
        <div className="rc-top-head"><Box w={120} h={13} /><Box w={52} h={13} /></div>
        <div className="rc-top-main">
          <div className="rc-top-title" style={{ flex: 1 }}><Box w="70%" h={22} /><Box w="34%" h={13} style={{ marginTop: 8 }} /></div>
          <div className="rc-top-score"><Box w={64} h={38} r={8} /><Box w={52} h={11} style={{ marginTop: 6, marginLeft: 'auto' }} /></div>
        </div>
        <div className="rc-factors" style={{ '--n': 3 }}>
          {[0, 1, 2].map((k) => (
            <div className="rc-factor" key={k}><Box w={24} h={24} r={12} /><Box w={64} h={14} style={{ marginTop: 4 }} /><Box w={36} h={11} /></div>
          ))}
        </div>
        <Box w="100%" h={74} r={12} style={{ marginTop: 14 }} />
        <Box w="100%" h={48} r={12} style={{ marginTop: 14 }} />
      </div>
      <div className="rc-rest-head" aria-hidden="true"><Box w={110} h={18} /><Box w={36} h={12} /></div>
      <div className="rc-list" aria-hidden="true">
        {Array.from({ length: rest }, (_, i) => (
          <div className="rc-card sk-card" key={i}>
            <div className="rc-card-head"><Box w={90} h={12} /><Box w={96} h={12} style={{ marginLeft: 'auto' }} /></div>
            <div className="rc-card-main">
              <div className="rc-card-title" style={{ flex: 1 }}><Box w={`${64 - i * 10}%`} h={16} /><Box w="50%" h={12} style={{ marginTop: 6 }} /></div>
              <div className="rc-card-score"><Box w={36} h={24} r={6} /></div>
            </div>
            <div className="rc-chips"><Box w={38} h={22} r={6} /><Box w={38} h={22} r={6} /><Box w={38} h={22} r={6} /></div>
          </div>
        ))}
      </div>
    </div>
  );
}
