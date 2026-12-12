import test from 'node:test';
import assert from 'node:assert/strict';
import {
  appliedAtOf, canLeaveSchedule, completedSchedules, joinedClubs, markApprovalsSeen, pendingClubs, rememberApplied, syncApplications, upcomingSchedules,
} from './myStatus.js';

const NOW = new Date(2026, 11, 11, 12, 0);
const g = (id, date, start, extra = {}) => ({
  id, date, start, max: 8, hostId: 'host', cancelledAt: null, endedAt: null,
  members: [{ userId: 'host', status: 'JOINED' }, { userId: 'me', status: 'JOINED' }], ...extra,
});
const ids = (list) => list.map((x) => x.id);

test('참여 예정: 참여 중이고 끝나지 않은 일정만, 시작이 가까운 순', () => {
  const groups = [
    g('later', '2026-12-20', '09:00'),
    g('soon', '2026-12-12', '19:30'),
    g('live', '2026-12-11', '11:00'), // 시작했지만 아직 안 끝남 → 예정 쪽(진행 중)
    g('cancelled', '2026-12-13', '10:00', { cancelledAt: '2026-12-10T00:00:00' }),
    g('left', '2026-12-14', '10:00', { members: [{ userId: 'host', status: 'JOINED' }, { userId: 'me', status: 'LEFT' }] }),
    g('other', '2026-12-15', '10:00', { members: [{ userId: 'host', status: 'JOINED' }] }),
  ];
  assert.deepEqual(ids(upcomingSchedules(groups, 'me', NOW)), ['live', 'soon', 'later']);
});

test('참여 완료: 실제로 끝난 일정 중 끝까지 참여자였던 것만, 최근 순 (시간만 지났다고 넣지 않음)', () => {
  const groups = [
    g('old', '2026-11-01', '09:00'),
    g('recent', '2026-12-05', '09:00'),
    g('endedByHost', '2026-12-11', '10:00', { endedAt: '2026-12-11T11:30:00' }),
    g('live', '2026-12-11', '11:00'), // 진행 중 → 완료 아님
    g('cancelledPast', '2026-12-01', '09:00', { cancelledAt: '2026-11-30T00:00:00' }),
    g('leftBefore', '2026-12-02', '09:00', { members: [{ userId: 'host', status: 'JOINED' }, { userId: 'me', status: 'LEFT' }] }),
  ];
  assert.deepEqual(ids(completedSchedules(groups, 'me', NOW)), ['endedByHost', 'recent', 'old']);
});

test('참여 취소는 시작 전 · 모임장이 아닌 참여자만', () => {
  assert.equal(canLeaveSchedule(g('a', '2026-12-12', '10:00'), 'me', NOW), true);
  assert.equal(canLeaveSchedule(g('a', '2026-12-12', '10:00'), 'host', NOW), false);
  assert.equal(canLeaveSchedule(g('a', '2026-12-11', '11:00'), 'me', NOW), false);
  assert.equal(canLeaveSchedule(g('a', '2026-12-12', '10:00', { cancelledAt: 'x' }), 'me', NOW), false);
});

test('나의 모임 개수에는 가입 확정(모임장·가입 완료)만, 승인 대기·거절·신청 취소는 제외', () => {
  const clubs = [
    { id: 'h', myStatus: 'HOST' }, { id: 'j', myStatus: 'JOINED' }, { id: 'p', myStatus: 'PENDING' },
    { id: 'r', myStatus: 'REJECTED' }, { id: 'l', myStatus: 'LEFT' }, { id: 'n', myStatus: null },
  ];
  assert.deepEqual(ids(joinedClubs(clubs)), ['h', 'j']);
  assert.deepEqual(ids(pendingClubs(clubs)), ['p']);
});

function memoryStorage() {
  const m = new Map();
  return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)) };
}

test('승인 대기 → 가입 완료로 바뀐 것만 새 승인으로, 거절·취소는 승인으로 보지 않음', () => {
  const st = memoryStorage();
  rememberApplied('me', 'a', '2026-12-10T09:00:00.000Z', st);
  assert.deepEqual(syncApplications('me', [{ id: 'a', myStatus: 'PENDING' }, { id: 'b', myStatus: 'PENDING' }, { id: 'c', myStatus: 'PENDING' }], st), []);
  assert.equal(appliedAtOf({ id: 'a' }, 'me', st), '2026-12-10T09:00:00.000Z');
  assert.equal(appliedAtOf({ id: 'b' }, 'me', st), null); // 신청 시각을 모르면 만들지 않는다
  const now = [{ id: 'a', myStatus: 'JOINED' }, { id: 'b', myStatus: 'REJECTED' }, { id: 'c', myStatus: 'LEFT' }];
  assert.deepEqual(syncApplications('me', now, st), ['a']);
  markApprovalsSeen('me', ['a'], st);
  assert.deepEqual(syncApplications('me', now, st), []);
});

test('처음부터 가입 완료였던 모임은 새 승인으로 표시하지 않음', () => {
  const st = memoryStorage();
  assert.deepEqual(syncApplications('me', [{ id: 'x', myStatus: 'JOINED' }], st), []);
});

test('체험 모드: 모임 데이터의 내 신청 항목에서 신청 날짜를 읽음', () => {
  const club = { id: 'a', pendingMembers: [{ userId: 'guest', joinedAt: '2026-12-09T10:00:00.000Z' }] };
  assert.equal(appliedAtOf(club, '', memoryStorage()), '2026-12-09T10:00:00.000Z');
});
