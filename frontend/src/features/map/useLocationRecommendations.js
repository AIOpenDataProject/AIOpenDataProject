import { useEffect, useState } from 'react';
import { api } from '../../lib/api.js';
import { slotAt, SLOTS } from '../../lib/logic.js';
import { validPoint } from './logic.js';

const empty = () => ({ items: [], weights: {}, loading: true, error: null });
export async function weatherAt(base, client = api) {
  const list = await Promise.all(SLOTS.map((slot) => client.weather({ lat: base.lat, lng: base.lng, at: slotAt(slot.id) })
    .catch((e) => ({ available: false, reason: e.message }))));
  return Object.fromEntries(SLOTS.map((slot, i) => [slot.id, list[i]]));
}
// 기준 위치가 바뀌면 이전 위치의 예보·추천을 즉시 숨기고 늦은 응답도 버린다.
export default function useLocationRecommendations({ viewer, base, slot, mode, reload }) {
  const baseKey = viewer && validPoint(base) ? viewer + ':' + base.lat + ':' + base.lng : '';
  const recKey = baseKey + ':' + slot + ':' + mode + ':' + reload;
  const wxKey = baseKey + ':' + reload;
  const [rec, setRec] = useState({ key: '', data: empty() });
  const [wx, setWx] = useState({ key: '', data: {} });
  useEffect(() => {
    if (!baseKey) return undefined;
    let alive = true;
    setRec({ key: recKey, data: empty() });
    api.recommendations({ lat: base.lat, lng: base.lng, at: slotAt(slot), mode })
      .then((value) => { if (alive) setRec({ key: recKey, data: { items: value.items, weights: value.score_weights, loading: false, error: null } }); })
      .catch((e) => { if (alive) setRec({ key: recKey, data: { ...empty(), loading: false, error: e.message } }); });
    return () => { alive = false; };
  }, [recKey]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!baseKey) return undefined;
    let alive = true;
    setWx({ key: wxKey, data: {} });
    weatherAt(base).then((data) => { if (alive) setWx({ key: wxKey, data }); });
    return () => { alive = false; };
  }, [wxKey]); // eslint-disable-line react-hooks/exhaustive-deps
  return { data: rec.key === recKey && baseKey ? rec.data : empty(), weather: wx.key === wxKey && baseKey ? wx.data : {} };
}
