import { cleanPins, upsertPin } from './logic.js';

// D 담당자의 회원별 저장 API가 연결되면 이 어댑터를 교체한다.
// 현재는 서버 동기화 없이 사용자별 localStorage만 사용한다.
export const pinStorageKey = (owner) => 'playlist.map.pins.v1:' + encodeURIComponent(owner);
export function createPinRepository(storage) {
  const requireOwner = (owner) => { if (!owner) throw new Error('사용자를 확인해 주세요.'); };
  return {
    list(owner) {
      requireOwner(owner);
      const raw = storage.getItem(pinStorageKey(owner));
      try { return cleanPins(raw ? JSON.parse(raw) : []); } catch { return []; }
    },
    save(owner, value) {
      requireOwner(owner);
      const pins = upsertPin(this.list(owner), value);
      storage.setItem(pinStorageKey(owner), JSON.stringify(pins));
      return pins;
    },
    remove(owner, id) {
      requireOwner(owner);
      const pins = this.list(owner).filter((p) => p.id !== id);
      storage.setItem(pinStorageKey(owner), JSON.stringify(pins));
      return pins;
    },
  };
}
