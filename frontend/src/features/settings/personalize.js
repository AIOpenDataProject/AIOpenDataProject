// 설정한 관심 운동 종목을 화면에 반영하는 계산 (React 없음)

// sportCounts 결과([[code, {name, n}], ...])에서 관심 종목을 앞으로. 나머지는 원래 순서(시설 많은 순) 그대로.
export function likesFirst(counts, likes = []) {
  if (!likes.length) return counts;
  const liked = counts.filter(([code]) => likes.includes(code));
  return [...liked, ...counts.filter(([code]) => !likes.includes(code))];
}

// 추천 목록(장소×종목)에서 관심 종목 항목을 앞으로. 관심 종목끼리·나머지끼리는 원래 순서(추천 점수 순) 유지.
export function likedItemsFirst(items, likes = []) {
  if (!likes.length) return items;
  return [...items.filter((it) => likes.includes(it.sport_code)), ...items.filter((it) => !likes.includes(it.sport_code))];
}
