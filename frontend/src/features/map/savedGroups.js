// 지도 '저장한 장소' 그룹(폴더) 관리 저장소.
// 공공데이터 시설(key)과 사용자가 지도에 직접 찍어 저장한 핀(pin:<id>)을 모두 그룹별로 묶어 관리한다.
import { useCallback, useEffect, useState } from 'react';

const KEY_PREFIX = 'flo.savedGroups.v1.';
const DEFAULT_GROUPS = [{ id: 'fav', name: '자주 가는 곳' }];

function readStore(viewer) {
  if (!viewer) return { groups: DEFAULT_GROUPS, map: {} };
  try {
    const raw = localStorage.getItem(KEY_PREFIX + viewer);
    if (!raw) return { groups: DEFAULT_GROUPS, map: {} };
    const parsed = JSON.parse(raw);
    const groups = Array.isArray(parsed.groups) && parsed.groups.length ? parsed.groups : DEFAULT_GROUPS;
    const map = parsed.map && typeof parsed.map === 'object' ? parsed.map : {};
    return { groups, map };
  } catch {
    return { groups: DEFAULT_GROUPS, map: {} };
  }
}

function writeStore(viewer, data) {
  if (!viewer) return;
  try {
    localStorage.setItem(KEY_PREFIX + viewer, JSON.stringify(data));
  } catch { /* ignore */ }
}

export default function useSavedGroups(viewer) {
  const [data, setData] = useState(() => readStore(viewer));
  const [activeGroup, setActiveGroup] = useState('ALL');

  useEffect(() => {
    setData(readStore(viewer));
    setActiveGroup('ALL');
  }, [viewer]);

  const persist = useCallback((updater) => {
    setData((prev) => {
      const next = updater(prev);
      writeStore(viewer, next);
      return next;
    });
  }, [viewer]);

  const createGroup = useCallback((rawName) => {
    const name = (rawName || '').trim().slice(0, 20);
    if (!name) return null;
    const existing = data.groups.find((g) => g.name === name);
    if (existing) return existing;
    const created = { id: 'grp_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5), name };
    persist((prev) => ({ ...prev, groups: [...prev.groups, created] }));
    return created;
  }, [data.groups, persist]);

  const assignItem = useCallback((itemKey, groupId) => {
    if (!itemKey || !groupId) return;
    persist((prev) => ({ ...prev, map: { ...prev.map, [itemKey]: groupId } }));
  }, [persist]);

  const removeItem = useCallback((itemKey) => {
    if (!itemKey) return;
    persist((prev) => {
      const nextMap = { ...prev.map };
      delete nextMap[itemKey];
      return { ...prev, map: nextMap };
    });
  }, [persist]);

  const groupOf = useCallback((itemKey) => data.map[itemKey] || DEFAULT_GROUPS[0].id, [data.map]);

  const groupNameOf = useCallback(
    (itemKey) => {
      const gid = groupOf(itemKey);
      return data.groups.find((g) => g.id === gid)?.name || DEFAULT_GROUPS[0].name;
    },
    [data.groups, groupOf],
  );

  return {
    groups: data.groups,
    activeGroup,
    setActiveGroup,
    createGroup,
    assignItem,
    removeItem,
    groupOf,
    groupNameOf,
  };
}
