import { useEffect, useState } from 'react';
import { api } from '../../lib/api.js';
import { slotAt, SLOTS } from '../../lib/logic.js';
import { validPoint } from './logic.js';

// 목록을 다시 계산할 때 스켈레톤을 최소 이만큼(ms) 보여 준다
export const MIN_SKELETON_MS = 350;
// 매번 새 배열을 만들면 목록을 쓰는 화면이 '바뀌었다'고 보고 끝없이 다시 그린다(흰 화면). 같은 값을 돌려준다.
const EMPTY = Object.freeze({ items: Object.freeze([]), weights: Object.freeze({}), loading: true, error: null });
const empty = () => EMPTY;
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
    let timer = 0;
    const started = Date.now();
    // 응답이 너무 빨리 와도 스켈레톤이 깜빡이고 사라지지 않게 잠깐은 보여 준다
    const show = (data) => {
      const wait = Math.max(0, MIN_SKELETON_MS - (Date.now() - started));
      timer = setTimeout(() => { if (alive) setRec({ key: recKey, data }); }, wait);
    };
    setRec({ key: recKey, data: empty() });
    api.recommendations({ lat: base.lat, lng: base.lng, at: slotAt(slot), mode })
      .then((value) => show({ items: value.items, weights: value.score_weights, loading: false, error: null }))
      .catch((e) => show({ ...empty(), loading: false, error: e.message }));
    return () => { alive = false; clearTimeout(timer); };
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
