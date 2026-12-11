import { cleanPinPhoto } from './pinPhoto.js';

export const MAX_PINS = 100;
const number = (v) => typeof v === 'number' && Number.isFinite(v);
export const validPoint = (p) => !!p && number(p.lat) && number(p.lng) && Math.abs(p.lat) <= 90 && Math.abs(p.lng) <= 180;
export const pointKey = (p) => validPoint(p) ? p.lat.toFixed(6) + ':' + p.lng.toFixed(6) : '';
export function cleanPins(value) {
  if (!Array.isArray(value)) return [];
  const ids = new Set(), points = new Set();
  return value.filter((p) => {
    if (!validPoint(p) || typeof p.id !== 'string' || !p.id || typeof p.name !== 'string' || !p.name.trim() || ids.has(p.id) || points.has(pointKey(p))) return false;
    ids.add(p.id); points.add(pointKey(p)); return true;
  }).slice(0, MAX_PINS).map((p) => {
    const photo = cleanPinPhoto(p.photo);
    return {
      id: p.id, lat: p.lat, lng: p.lng, name: p.name.trim().slice(0, 50),
      memo: typeof p.memo === 'string' ? p.memo.slice(0, 200) : '',
      ...(photo ? { photo } : {}),
    };
  });
}
export function upsertPin(list, value, idFactory = () => (globalThis.crypto?.randomUUID?.() || 'pin-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 10))) {
  if (!validPoint(value)) throw new Error('유효한 지도 위치를 선택해 주세요.');
  const name = String(value.name || '').trim();
  if (!name || name.length > 50) throw new Error('이름을 1~50자로 입력해 주세요.');
  if (String(value.memo || '').length > 200) throw new Error('메모는 200자 이내로 입력해 주세요.');
  const pins = cleanPins(list);
  const previous = pins.find((p) => (value.id && p.id === value.id) || pointKey(p) === pointKey(value));
  if (!previous && pins.length >= MAX_PINS) throw new Error('위치는 최대 100개까지 저장할 수 있어요.');
  const photo = Object.prototype.hasOwnProperty.call(value, 'photo')
    ? cleanPinPhoto(value.photo)
    : cleanPinPhoto(previous?.photo);
  const pin = {
    id: previous?.id || idFactory(), lat: value.lat, lng: value.lng, name, memo: String(value.memo || ''),
    ...(photo ? { photo } : {}),
  };
  return [pin, ...pins.filter((p) => p.id !== pin.id && pointKey(p) !== pointKey(pin))];
}
export function amenitiesFrom(data) {
  const normalize = (rows, kind) => {
    const seen = new Set();
    return (Array.isArray(rows) ? rows : []).flatMap((row) => {
      const id = row[kind === 'parking' ? 'parking_id' : 'toilet_id'];
      const p = { lat: row.lat, lng: row.lng };
      if (id === undefined || id === null || !validPoint(p) || seen.has(String(id))) return [];
      seen.add(String(id));
      return [{ ...p, id: kind + ':' + id, name: row.name || (kind === 'parking' ? '주차장' : '화장실'), kind,
        distance: typeof row.distance_m === 'number' ? row.distance_m : null }];
    });
  };
  return { parking: normalize(data?.nearby_parking, 'parking'), toilet: normalize(data?.nearby_toilets, 'toilet') };
}
