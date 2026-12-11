// 지도 '저장한 장소' 그룹(폴더) 및 커스텀 아이콘 관리 저장소.
import { createElement, useCallback, useEffect, useState } from 'react';

const KEY_PREFIX = 'flo.savedGroups.v1.';
const DEFAULT_GROUPS = [{ id: 'fav', name: '내 장소' }];
// 예전 기본 그룹 이름('자주 가는 곳')으로 저장된 브라우저도 '내 장소'로 보이게 한다
const renameOldDefault = (g) => (g.id === 'fav' && g.name === '자주 가는 곳' ? { ...g, name: '내 장소' } : g);

// 원형 안에 깔끔하게 그려지는 짙은 초록 선형(가운데가 빈) 아이콘 8종 — 기본값은 빈 별(star)
export const SAVED_ICONS = [
  { id: 'star', label: '별', path: '<polygon points="12 2.8 14.9 8.7 21.4 9.6 16.7 14.2 17.8 20.6 12 17.6 6.2 20.6 7.3 14.2 2.6 9.6 9.1 8.7 12 2.8"/>' },
  { id: 'heart', label: '하트', path: '<path d="M12 20.2s-7.2-4.6-9.1-8.8C1.5 8.3 3.3 5 6.6 5c2 0 3.6 1.1 4.4 2.5L12 9l1-1.5C13.8 6.1 15.4 5 17.4 5c3.3 0 5.1 3.3 3.7 6.4-1.9 4.2-9.1 8.8-9.1 8.8z"/>' },
  { id: 'flag', label: '깃발', path: '<path d="M5 21V4m0 0h11l-2 4.5L16 13H5"/>' },
  { id: 'home', label: '집·아지트', path: '<path d="m3.5 10.5 8.5-7 8.5 7V20a1 1 0 0 1-1 1H15v-6H9v6H4.5a1 1 0 0 1-1-1z"/>' },
  { id: 'pin', label: '위치', path: '<path d="M12 21s-6.5-5.8-6.5-11a6.5 6.5 0 1 1 13 0c0 5.2-6.5 11-6.5 11z"/><circle cx="12" cy="10" r="2.3"/>' },
  { id: 'bolt', label: '번개', path: '<polygon points="13 2 4.5 13.5 11.5 13.5 10.5 22 19.5 10.5 12.5 10.5 13 2"/>' },
  { id: 'tree', label: '공원', path: '<path d="M12 3 6.5 12h3.5L6 18h12l-4-6h3.5L12 3z"/><path d="M12 18v3.5"/>' },
  { id: 'trophy', label: '목표', path: '<path d="M8 21h8m-4-4v4M6 4h12v4a6 6 0 0 1-12 0V4z"/><path d="M6 6H3.5a1.5 1.5 0 0 0 0 3H6m12-3h2.5a1.5 1.5 0 0 1 0 3H18"/>' },
];

// fill 을 주면 아이콘 안쪽을 칠한다 (지도 마커용). 목록·고르기 화면은 기본값(빈 아이콘) 그대로.
export function savedIconSvg(iconId = 'star', size = 18, color = '#009b95', fill = 'none') {
  const item = SAVED_ICONS.find((i) => i.id === iconId) || SAVED_ICONS[0];
  return `<svg viewBox="0 0 24 24" width="${size}" height="${size}" fill="${fill}" stroke="${color}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${item.path}</svg>`;
}

export function SavedIconGlyph({ id = 'star', size = 18, color = '#009b95', fill = 'none' }) {
  const item = SAVED_ICONS.find((i) => i.id === id) || SAVED_ICONS[0];
  return createElement('svg', {
    viewBox: '0 0 24 24',
    width: size,
    height: size,
    fill,
    stroke: color,
    strokeWidth: '2',
    strokeLinecap: 'round',
    strokeLinejoin: 'round',
    'aria-hidden': 'true',
    dangerouslySetInnerHTML: { __html: item.path },
  });
}

function readStore(viewer) {
  if (!viewer) return { groups: DEFAULT_GROUPS, map: {}, icons: {} };
  try {
    const raw = localStorage.getItem(KEY_PREFIX + viewer);
    if (!raw) return { groups: DEFAULT_GROUPS, map: {}, icons: {} };
    const parsed = JSON.parse(raw);
    const groups = Array.isArray(parsed.groups) && parsed.groups.length ? parsed.groups.map(renameOldDefault) : DEFAULT_GROUPS;
    const map = parsed.map && typeof parsed.map === 'object' ? parsed.map : {};
    const icons = parsed.icons && typeof parsed.icons === 'object' ? parsed.icons : {};
    return { groups, map, icons };
  } catch {
    return { groups: DEFAULT_GROUPS, map: {}, icons: {} };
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

  const assignItem = useCallback((itemKey, groupId, iconId) => {
    if (!itemKey) return;
    persist((prev) => ({
      ...prev,
      map: groupId ? { ...prev.map, [itemKey]: groupId } : prev.map,
      icons: iconId ? { ...prev.icons, [itemKey]: iconId } : prev.icons,
    }));
  }, [persist]);

  const setIcon = useCallback((itemKey, iconId) => {
    if (!itemKey || !iconId) return;
    persist((prev) => ({ ...prev, icons: { ...prev.icons, [itemKey]: iconId } }));
  }, [persist]);

  const removeItem = useCallback((itemKey) => {
    if (!itemKey) return;
    persist((prev) => {
      const nextMap = { ...prev.map };
      const nextIcons = { ...prev.icons };
      delete nextMap[itemKey];
      delete nextIcons[itemKey];
      return { ...prev, map: nextMap, icons: nextIcons };
    });
  }, [persist]);

  const groupOf = useCallback((itemKey) => data.map[itemKey] || DEFAULT_GROUPS[0].id, [data.map]);
  const iconOf = useCallback((itemKey) => data.icons[itemKey] || 'star', [data.icons]);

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
    setIcon,
    removeItem,
    groupOf,
    iconOf,
    groupNameOf,
  };
}
