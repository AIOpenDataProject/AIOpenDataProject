import { useEffect, useRef, useState } from 'react';
import { createPinRepository, pinStorageKey } from './pinStore.js';

export default function useMapTools({ viewer, visible, picking, toast }) {
  const [stored, setStored] = useState({ owner: null, pins: [] });
  const [view, setView] = useState(null);
  const owner = useRef(viewer); owner.current = viewer;
  const pins = stored.owner === viewer ? stored.pins : [];
  const panel = view?.owner === viewer ? view : null;
  const close = () => setView(null);
  useEffect(() => {
    setView(null);
    const reload = () => {
      if (!viewer) { setStored({ owner: null, pins: [] }); return; }
      try { setStored({ owner: viewer, pins: createPinRepository(window.localStorage).list(viewer) }); }
      catch { setStored({ owner: viewer, pins: [] }); }
    };
    reload();
    const sync = (event) => { if (!event.key || event.key === pinStorageKey(viewer || '')) reload(); };
    window.addEventListener('storage', sync);
    return () => window.removeEventListener('storage', sync);
  }, [viewer]);
  useEffect(() => { if (!visible || picking) setView(null); }, [visible, picking]);
  const open = (next) => setView({ ...next, owner: viewer });
  const save = (value) => {
    if (!viewer || owner.current !== viewer) return '사용자를 확인해 주세요.';
    try {
      const next = createPinRepository(window.localStorage).save(viewer, value);
      setStored({ owner: viewer, pins: next }); close(); toast('이 브라우저에 위치를 저장했어요.');
      return '';
    } catch (e) { return e.message.includes('입력') || e.message.includes('최대') ? e.message : '위치를 저장하지 못했어요. 브라우저 저장 공간과 설정을 확인해 주세요.'; }
  };
  const remove = (id) => {
    try {
      const next = createPinRepository(window.localStorage).remove(viewer, id);
      setStored({ owner: viewer, pins: next }); close(); toast('저장한 위치를 삭제했어요.');
    } catch { toast('삭제하지 못했어요. 브라우저 저장 설정을 확인해 주세요.'); }
  };
  return {
    pins, panel, close, save, remove,
    openList: () => open({ kind: 'list' }),
    edit: (point) => open({ kind: 'edit', point }),
    select: (point) => open({ kind: 'saved', point }),
    showAmenities: (request) => open({ kind: 'amenities', request, selected: null }),
    selectAmenity: (point) => setView((current) => current?.kind === 'amenities' ? { ...current, selected: point } : current),
    changeAmenity: (kind) => setView((current) => current?.kind === 'amenities' ? { ...current, request: { ...current.request, kind }, selected: null } : current),
    dismiss: () => { if (!panel) return false; close(); return true; },
  };
}
