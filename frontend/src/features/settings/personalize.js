// 설정한 관심 운동 종목을 화면에 반영하는 계산 (React 없음)

// sportCounts 결과([[code, {name, n}], ...])에서 관심 종목을 앞으로. 나머지는 원래 순서(시설 많은 순) 그대로.
export function likesFirst(counts, likes = []) {
  if (!likes.length) return counts;
  const liked = counts.filter(([code]) => likes.includes(code));
  return [...liked, ...counts.filter(([code]) => !likes.includes(code))];
}
