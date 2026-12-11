// 저장 목록 순서 변경·복원용 순수 배열 유틸리티.

export function moveItem(list, fromIndex, toIndex) {
  if (!Array.isArray(list) || fromIndex === toIndex) return Array.isArray(list) ? [...list] : [];
  if (fromIndex < 0 || fromIndex >= list.length || toIndex < 0 || toIndex >= list.length) {
    return [...list];
  }
  const next = [...list];
  const [moved] = next.splice(fromIndex, 1);
  next.splice(toIndex, 0, moved);
  return next;
}

// 그룹·필터 등으로 일부 항목만 보이는 상태에서 순서를 바꿨을 때,
// 숨겨진 항목의 자리는 그대로 두고 보이는 항목들끼리만 새 순서로 재배치한다.
export function mergeReorderedSubset(fullList, nextVisibleIds, getId = (item) => item) {
  if (!Array.isArray(fullList)) return [];
  if (!Array.isArray(nextVisibleIds) || !nextVisibleIds.length) return [...fullList];

  const visibleSet = new Set(nextVisibleIds);
  const byId = new Map();
  const slots = [];
  fullList.forEach((item, index) => {
    const id = getId(item);
    if (visibleSet.has(id) && !byId.has(id)) {
      byId.set(id, item);
      slots.push(index);
    }
  });

  const ordered = nextVisibleIds.map((id) => byId.get(id)).filter((item) => item !== undefined);
  if (ordered.length !== slots.length) return [...fullList];

  const next = [...fullList];
  slots.forEach((slotIndex, i) => {
    next[slotIndex] = ordered[i];
  });
  return next;
}

// 저장된 순서(orderIds)를 서버·저장소 목록에 적용한다.
// 아직 순서 목록에 없는 새로 저장된 항목은 원래 순서대로 앞에 두고, 나머지를 orderIds 순으로 정렬한다.
export function applySavedOrder(items, orderIds, getId = (item) => item) {
  if (!Array.isArray(items) || !items.length) return [];
  if (!Array.isArray(orderIds) || !orderIds.length) return [...items];

  const rank = new Map();
  orderIds.forEach((id, i) => {
    if (typeof id === 'string' && !rank.has(id)) rank.set(id, i);
  });
  if (!rank.size) return [...items];

  const fresh = [];
  const known = [];
  for (const item of items) {
    const id = getId(item);
    if (rank.has(id)) known.push(item);
    else fresh.push(item);
  }
  known.sort((a, b) => rank.get(getId(a)) - rank.get(getId(b)));
  return [...fresh, ...known];
}

// 삭제 되돌리기용: 원래 인덱스(범위 보정)에 항목을 다시 끼워 넣는다.
export function insertAt(list, item, index, getId = (x) => x) {
  const base = Array.isArray(list) ? [...list] : [];
  const targetId = getId(item);
  if (base.some((x) => getId(x) === targetId)) return base;
  const pos = Number.isInteger(index) ? Math.max(0, Math.min(index, base.length)) : base.length;
  base.splice(pos, 0, item);
  return base;
}
