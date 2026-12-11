import { useEffect, useRef, useState } from 'react';
import { createPinRepository, pinStorageKey, readPinOrder, writePinOrder } from './pinStore.js';
import {
  attachPinPhotos,
  pinPhotoStorageKey,
  readPinPhotos,
  removePinPhoto,
  saveGuestPinWithPhotoFallback,
  saveMemberPinPhoto,
} from './pinPhoto.js';
import { api } from '../../lib/api.js';
import { applySavedOrder, insertAt, mergeReorderedSubset } from '../../lib/listOrder.js';
import { pointKey, upsertPin } from './logic.js';

export default function useMapTools({ viewer, member = false, visible, picking, toast }) {
  const [stored, setStored] = useState({ owner: null, pins: [] });
  const [view, setView] = useState(null);
  const owner = useRef(viewer); owner.current = viewer;
  const generation = useRef(0), pending = useRef(false);
  const [ready, setReady] = useState(false);
  const pins = stored.owner === viewer ? stored.pins : [];
  const panel = view?.owner === viewer ? view : null;
  const close = () => setView(null);
  useEffect(() => {
    const version = ++generation.current;
    pending.current = false; setReady(false);
    setView(null);
    const reload = async () => {
      if (!viewer) { setStored({ owner: null, pins: [] }); return; }
      try {
        const rawPins = member ? (await api.me.markers()).items : createPinRepository(window.localStorage).list(viewer);
        const pins = member
          ? attachPinPhotos(
              applySavedOrder(rawPins, readPinOrder(window.localStorage, viewer), (p) => p.id),
              readPinPhotos(window.localStorage, viewer),
            )
          : rawPins;
        if (generation.current === version) { setStored({ owner: viewer, pins }); setReady(true); }
      } catch (e) { if (generation.current === version) { setStored({ owner: viewer, pins: [] }); toast('저장한 위치 조회 실패: ' + e.message); } }
    };
    reload();
    const sync = (event) => {
      if (!event.key || event.key === pinStorageKey(viewer || '') || event.key === pinPhotoStorageKey(viewer || '')) reload();
    };
    window.addEventListener('storage', sync);
    return () => { generation.current += 1; window.removeEventListener('storage', sync); };
  }, [viewer, member]);
  useEffect(() => { if (!visible || picking) setView(null); }, [visible, picking]);
  const open = (next) => setView({ ...next, owner: viewer });
  const save = async (value) => {
    if (!viewer || owner.current !== viewer) return '사용자를 확인해 주세요.';
    if (!ready) return '저장한 위치를 불러온 후 다시 시도해 주세요.';
    if (pending.current) return '저장 중이에요.';
    pending.current = true;
    const version = generation.current;
    try {
      let next;
      let photoDropped = false;
      if (member) {
        const candidate = upsertPin(pins, value)[0];
        const previous = pins.find((p) => p.id === candidate.id || pointKey(p) === pointKey(candidate));
        const { marker } = await api.me.saveMarker({ name: candidate.name, lat: candidate.lat, lng: candidate.lng, memo: candidate.memo }, previous?.id);
        const photoRes = saveMemberPinPhoto(window.localStorage, viewer, marker.id, candidate.photo || '');
        photoDropped = photoRes.photoDropped;
        const savedPin = photoRes.photo ? { ...marker, photo: photoRes.photo } : marker;
        next = [savedPin, ...pins.filter((p) => p.id !== savedPin.id)];
        writePinOrder(window.localStorage, viewer, next.map((p) => p.id));
      } else {
        const res = saveGuestPinWithPhotoFallback(createPinRepository(window.localStorage), viewer, value);
        next = res.pins;
        photoDropped = res.photoDropped;
      }
      if (generation.current === version) {
        setStored({ owner: viewer, pins: next });
        close();
        toast(photoDropped ? '저장 공간이 부족해 사진 없이 저장했어요.' : '장소를 저장했어요.');
      }
      return '';
    } catch (e) { return e.message; }
    finally { if (generation.current === version) pending.current = false; }
  };
  const remove = async (id, { silent = false } = {}) => {
    if (pending.current || !ready) return false;
    pending.current = true;
    const version = generation.current;
    try {
      if (member) {
        await api.me.deleteMarker(id);
        removePinPhoto(window.localStorage, viewer, id);
      }
      const next = member ? pins.filter((p) => p.id !== id) : createPinRepository(window.localStorage).remove(viewer, id);
      if (member) writePinOrder(window.localStorage, viewer, next.map((p) => p.id));
      if (generation.current === version) {
        setStored({ owner: viewer, pins: next });
        close();
        if (!silent) toast('저장한 위치를 삭제했어요.');
        return true;
      }
      return false;
    } catch (e) {
      if (generation.current === version) toast(e.message);
      return false;
    } finally { if (generation.current === version) pending.current = false; }
  };
  const reorder = (orderedIds) => {
    if (!viewer || !ready) return;
    const next = member
      ? mergeReorderedSubset(pins, orderedIds, (p) => p.id)
      : createPinRepository(window.localStorage).reorder(viewer, orderedIds);
    if (member) writePinOrder(window.localStorage, viewer, next.map((p) => p.id));
    setStored({ owner: viewer, pins: next });
  };
  const restore = async (pin, index) => {
    if (!viewer || owner.current !== viewer || !ready || pending.current) return false;
    pending.current = true;
    const version = generation.current;
    try {
      let next;
      if (member) {
        const { marker } = await api.me.saveMarker({ name: pin.name, lat: pin.lat, lng: pin.lng, memo: pin.memo || '' });
        const photoRes = pin.photo ? saveMemberPinPhoto(window.localStorage, viewer, marker.id, pin.photo) : { photo: '', photoDropped: false };
        const restored = photoRes.photo ? { ...marker, photo: photoRes.photo } : marker;
        next = insertAt(pins, restored, index, (p) => p.id);
        writePinOrder(window.localStorage, viewer, next.map((p) => p.id));
      } else {
        next = createPinRepository(window.localStorage).restore(viewer, pin, index);
      }
      if (generation.current === version) setStored({ owner: viewer, pins: next });
      return true;
    } catch (e) {
      if (generation.current === version) toast(e.message);
      return false;
    } finally { if (generation.current === version) pending.current = false; }
  };
  return {
    pins, panel, close, save, remove, reorder, restore, member,
    openList: () => open({ kind: 'list' }),
    edit: (point) => open({ kind: 'edit', point }),
    select: (point) => open({ kind: 'saved', point }),
    showAmenities: (request) => open({ kind: 'amenities', request, selected: null }),
    selectAmenity: (point) => setView((current) => current?.kind === 'amenities' ? { ...current, selected: point } : current),
    changeAmenity: (kind) => setView((current) => current?.kind === 'amenities' ? { ...current, request: { ...current.request, kind }, selected: null } : current),
    dismiss: () => { if (!panel) return false; close(); return true; },
  };
}
