// 둘러보기(손님)로 이 기기에 저장한 것을 방금 로그인·가입한 회원 계정으로 옮긴다.
// 옮기는 것: 저장한 장소, 지도에 저장한 위치(핀), 저장 그룹·아이콘, 관심 운동, 기본 위치(계정에 없을 때만).
// 옮기는 데 성공한 것만 손님 저장소에서 지운다. 실패한 것은 남겨 두어 다음 로그인 때 다시 시도한다.
// 둘러보기 체험 모임(localActivity)은 예시 데이터라 옮기지 않는다.
import { api } from '../../lib/api.js';
import { homeToServer, setSaved } from '../../lib/personalization.js';
import { createPinRepository } from '../map/pinStore.js';
import { readGuestLikes, readHome, writeGuestLikes } from './homeLocation.js';

const GUEST = 'guest';
const SAVED_KEY = 'playlist.saved.v3.' + GUEST; // usePersonalization 의 손님 저장 키
const HOME_KEY = 'playlist.home.' + GUEST; // homeLocation 의 손님 기본 위치 키
const GROUPS_PREFIX = 'flo.savedGroups.v1.'; // savedGroups 의 저장 키

function readJson(key, fallback) {
  try { const v = JSON.parse(localStorage.getItem(key)); return v ?? fallback; } catch { return fallback; }
}
function writeJson(key, value) {
  try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* 저장소를 못 쓰는 경우 */ }
}
function remove(key) {
  try { localStorage.removeItem(key); } catch { /* 저장소를 못 쓰는 경우 */ }
}
const sameSpot = (a, b) => Math.abs(a.lat - b.lat) < 1e-5 && Math.abs(a.lng - b.lng) < 1e-5;

async function moveSaved() {
  const saved = readJson(SAVED_KEY, []).filter((k) => typeof k === 'string');
  if (!saved.length) return 0;
  const have = new Set((await api.me.saved()).items.map((it) => it.key));
  const left = [];
  let moved = 0;
  for (const key of saved) {
    if (have.has(key)) continue;
    try { await setSaved(key, true); moved += 1; } catch { left.push(key); }
  }
  if (left.length) writeJson(SAVED_KEY, left); else remove(SAVED_KEY);
  return moved;
}

async function movePins() {
  const repo = createPinRepository(window.localStorage);
  const pins = repo.list(GUEST);
  if (!pins.length) return 0;
  const have = (await api.me.markers()).items || [];
  let moved = 0;
  for (const pin of pins) {
    try {
      if (!have.some((h) => sameSpot(h, pin))) {
        await api.me.saveMarker({ name: pin.name, lat: pin.lat, lng: pin.lng, memo: pin.memo });
        moved += 1;
      }
      repo.remove(GUEST, pin.id);
    } catch { /* 남겨 두고 다음에 다시 */ }
  }
  return moved;
}

// 저장 그룹·아이콘은 회원도 이 브라우저에만 저장한다. 회원 쪽 값이 있으면 그대로 두고 빈 곳만 채운다.
function moveSavedGroups(userId) {
  const guest = readJson(GROUPS_PREFIX + GUEST, null);
  if (!guest) return;
  const mine = readJson(GROUPS_PREFIX + userId, null);
  if (!mine) {
    writeJson(GROUPS_PREFIX + userId, guest);
  } else {
    const groups = [...(mine.groups || [])];
    for (const g of guest.groups || []) if (!groups.some((m) => m.id === g.id)) groups.push(g);
    writeJson(GROUPS_PREFIX + userId, {
      groups,
      map: { ...(guest.map || {}), ...(mine.map || {}) },
      icons: { ...(guest.icons || {}), ...(mine.icons || {}) },
    });
  }
  remove(GROUPS_PREFIX + GUEST);
}

async function moveLikes(user) {
  const guestLikes = readGuestLikes();
  if (!guestLikes.length) return user;
  const current = user.likes || [];
  const merged = [...current, ...guestLikes.filter((c) => !current.includes(c))];
  const next = merged.length === current.length ? user : (await api.auth.interests(merged)).user;
  writeGuestLikes([]);
  return next;
}

async function moveHome() {
  const home = readHome(GUEST);
  if (!home) return;
  const current = await api.me.home();
  if (!current.location) await api.me.saveHome(homeToServer(home));
  remove(HOME_KEY);
}

// 반환: { user: 관심 운동이 반영된 회원 정보, moved: 옮긴 장소·위치 수 }. 오류를 던지지 않는다.
export async function migrateGuestData(user) {
  let next = user, moved = 0;
  try { moved += await moveSaved(); } catch { /* 다음 로그인 때 다시 */ }
  try { moved += await movePins(); } catch { /* 다음 로그인 때 다시 */ }
  try { moveSavedGroups(user.id); } catch { /* 무시 */ }
  try { next = await moveLikes(user); } catch { /* 무시 */ }
  try { await moveHome(); } catch { /* 무시 */ }
  return { user: next, moved };
}
