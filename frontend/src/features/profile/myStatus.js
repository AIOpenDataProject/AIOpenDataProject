// 마이페이지에 보여 줄 '내 일정'·'내 모임'을 실제 상태로만 나눈다. 데이터에 없는 상태는 만들지 않는다.
import { hasStarted, isIn, isParticipant, startsAt, statusOf } from '../groups/logic.js';

/* ───────── 운동 일정 (번개 모임) ───────── */
// 참여 예정: 내가 만들었거나 참여 중(JOINED)이고, 취소·종료되지 않은 일정. 시작이 가까운 순.
// 이미 시작했지만 아직 끝나지 않은 일정(진행 중)도 '완료'가 아니므로 여기에 둔다.
export function upcomingSchedules(groups, uid, now) {
  return groups
    .filter((g) => isParticipant(g, uid) && !['COMPLETED', 'CANCELLED'].includes(statusOf(g, now)))
    .sort((a, b) => startsAt(a) - startsAt(b));
}

// 참여 완료: 일정이 실제로 끝났고(모임장이 끝냈거나 종료 시각이 지남), 끝날 때까지 참여자로 남아 있던 일정.
// 시작 전에 참여를 취소한 사람(LEFT)과 취소된 일정은 넣지 않는다. 최근 순.
export function completedSchedules(groups, uid, now) {
  return groups
    .filter((g) => isParticipant(g, uid) && statusOf(g, now) === 'COMPLETED')
    .sort((a, b) => startsAt(b) - startsAt(a));
}

// 참여 취소는 참여자(모임장 제외)가 시작 전 · 취소되지 않은 일정에서만 할 수 있다 (groups/logic.leaveGroup 과 같은 조건).
export const canLeaveSchedule = (g, uid, now) => isIn(g, uid) && g.hostId !== uid && !g.cancelledAt && !hasStarted(g, now);

/* ───────── 정기 모임 ───────── */
// 서버 myStatus: HOST · JOINED · PENDING · REJECTED · LEFT · null
export const isJoinedClub = (c) => c.myStatus === 'HOST' || c.myStatus === 'JOINED';
export const isPendingClub = (c) => c.myStatus === 'PENDING';
export const joinedClubs = (clubs) => clubs.filter(isJoinedClub);
export const pendingClubs = (clubs) => clubs.filter(isPendingClub);

/* ───────── 가입 신청 기록 (이 브라우저) ───────── */
// 서버는 승인 대기 중인 본인 신청 정보를 모임장에게만 돌려준다. 그래서 신청 날짜와 '승인됨' 여부는
// 이 브라우저에서 실제로 본 것만 기억한다: 신청한 때, 그리고 승인 대기였던 모임이 가입 완료로 바뀐 것.
const KEY = (uid) => `flo.clubApply.${uid || 'guest'}`;
function read(uid, storage) {
  try { const v = JSON.parse(storage.getItem(KEY(uid)) || '{}'); return v && typeof v === 'object' ? v : {}; } catch { return {}; }
}
function write(uid, storage, data) {
  try { storage.setItem(KEY(uid), JSON.stringify(data)); } catch { /* 저장 못 해도 화면은 그대로 */ }
}
const store = () => (typeof localStorage === 'undefined' ? null : localStorage);

// 가입 신청을 보낸 순간 기록 (clubStore.joinClub 이 PENDING 결과를 받았을 때)
export function rememberApplied(uid, clubId, at = new Date().toISOString(), storage = store()) {
  if (!storage) return;
  const data = read(uid, storage);
  data[clubId] = { ...(data[clubId] || {}), appliedAt: at, pending: true, approvedAt: null };
  write(uid, storage, data);
}

// 신청 날짜: 체험 모드는 모임 데이터의 내 신청 항목, 로그인은 이 브라우저에서 기록한 시각. 둘 다 없으면 null.
export function appliedAtOf(club, uid, storage = store()) {
  const mine = (club.pendingMembers || []).find((m) => m.userId === (uid || 'guest'));
  if (mine?.joinedAt) return mine.joinedAt;
  return (storage && read(uid, storage)[club.id]?.appliedAt) || null;
}

// 지금 받은 모임 목록으로 기록을 갱신하고, '승인 대기 → 가입 완료'로 바뀐 걸 이 브라우저가 본 모임 id 를 돌려준다.
// 거절(REJECTED)·신청 취소(LEFT/null)는 승인으로 보지 않고 기록에서 지운다.
export function syncApplications(uid, clubs, storage = store()) {
  if (!storage) return [];
  const data = read(uid, storage);
  let changed = false;
  for (const c of clubs) {
    const rec = data[c.id];
    if (isPendingClub(c)) {
      if (!rec?.pending) { data[c.id] = { ...(rec || {}), pending: true, approvedAt: null }; changed = true; }
    } else if (rec?.pending) {
      if (isJoinedClub(c)) data[c.id] = { ...rec, pending: false, approvedAt: new Date().toISOString(), seen: false };
      else delete data[c.id];
      changed = true;
    }
  }
  if (changed) write(uid, storage, data);
  return Object.entries(data).filter(([id, r]) => r.approvedAt && !r.seen && clubs.some((c) => c.id === id && isJoinedClub(c))).map(([id]) => id);
}

// '가입한 모임'을 열어 본 뒤에는 새 승인 표시를 끈다
export function markApprovalsSeen(uid, ids, storage = store()) {
  if (!storage || !ids.length) return;
  const data = read(uid, storage);
  for (const id of ids) if (data[id]) data[id] = { ...data[id], seen: true };
  write(uid, storage, data);
}
