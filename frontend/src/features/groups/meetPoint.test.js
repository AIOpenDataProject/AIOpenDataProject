// 실행: frontend 폴더에서 npm test
// 지도에서 고른 모임 위치와 둘러보기 체험 저장소(localActivity) 검사
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { meetPlace, nearestPlace, newForm, validateForm } from './logic.js';
import { createLocalActivity, GUEST_USER, resetLocalGroups } from './localActivity.js';

const ITEMS = [
  { place_id: 'A', name: '덕진공원', municipality: '전주시', lat: 35.8476, lng: 127.1213, sport_code: 'RUNNING' },
  { place_id: 'B', name: '은파공원', municipality: '군산시', lat: 35.9553, lng: 126.7106, sport_code: 'RUNNING' },
  { place_id: 'R', kind: 'ROUTE', name: '코스', lat: 35.8477, lng: 127.1214 },
];

test('가장 가까운 시설을 찾고 자전거 코스는 뺀다', () => {
  const near = nearestPlace(ITEMS, { lat: 35.8480, lng: 127.1220 });
  assert.equal(near.place.place_id, 'A');
  assert.ok(near.meters < 100);
});

test('지도 클릭 지점: 1km 안 시설이면 "○○ 근처" 이름을 추천하고, 멀면 비워 둔다', () => {
  const p = meetPlace(ITEMS, { lat: 35.8480, lng: 127.1220 });
  assert.equal(p.custom, true);
  assert.equal(p.place_id, '');
  assert.equal(p.name, '덕진공원 근처');
  assert.equal(p.municipality, '전주시');
  const far = meetPlace(ITEMS, { lat: 35.70, lng: 127.40 });
  assert.equal(far.name, '');
  const named = meetPlace(ITEMS, { lat: 35.8480, lng: 127.1220 }, '전북특별자치도 전주시 덕진구 백제대로 567');
  assert.equal(named.name, '전북특별자치도 전주시 덕진구 백제대로 567');
  assert.equal(named.lat, 35.8480);
  assert.equal(named.lng, 127.1220);
  assert.equal(meetPlace(ITEMS, { lat: 35.8480, lng: 127.1220 }, '  정문 앞  ').name, '정문 앞');
});

test('지도에서 고른 위치는 이름이 있어야 저장할 수 있다', () => {
  const now = new Date(2026, 10, 2, 12, 0);
  const f = { ...newForm(now), title: '테스트 모임', sport: 'RUNNING', date: '2026-11-03', place: meetPlace(ITEMS, { lat: 35.70, lng: 127.40 }) };
  assert.match(validateForm(f, [], 'u1', now), /이름/);
  assert.equal(validateForm({ ...f, place: { ...f.place, name: '정문 앞' } }, [], 'u1', now), '');
});

const tomorrow = () => {
  const d = new Date(Date.now() + 864e5);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
const body = (over = {}) => ({ placeId: null, meetLat: 35.848, meetLng: 127.122, meetName: '정문 앞', sport: 'RUNNING', title: '체험 모임', desc: '', date: tomorrow(), start: '10:00', max: 4, visibility: 'PUBLIC', ...over });

test('체험 저장소: 예시 모임을 보여 주고, 지도 위치로 모임을 만든다', async () => {
  resetLocalGroups();
  const local = createLocalActivity();
  const before = await local.state();
  assert.ok(before.groups.some((g) => g.id === 'g9' && g.meet && !g.placeId));
  assert.ok(!before.groups.some((g) => g.id === 'g8')); // 초대 전용 예시는 목록에 안 보임
  const made = await local.create(body());
  assert.equal(made.group.hostId, GUEST_USER.id);
  assert.deepEqual(made.group.meet, { lat: 35.848, lng: 127.122, name: '정문 앞' });
  assert.ok((await local.state()).groups.some((g) => g.id === made.group.id));
  await assert.rejects(local.create(body({ meetName: '' })), /장소/);
});

test('체험 저장소: 참여·취소·코드 입장', async () => {
  resetLocalGroups();
  const local = createLocalActivity();
  const joined = await local.join('g3');
  assert.ok(joined.group.members.some((m) => m.userId === GUEST_USER.id && m.status === 'JOINED'));
  await assert.rejects(local.join('g3'), /이미/);
  await local.leave('g3');
  await assert.rejects(local.lookup('000000'), /없어요/);
  const found = await local.lookup('482915');
  assert.equal(found.group.id, 'g8');
  assert.equal(found.group.code, ''); // 모임장이 아니면 코드는 안 내려 준다
  const priv = await local.create(body({ visibility: 'PRIVATE' }));
  assert.match(priv.group.code, /^\d{6}$/);
  await local.cancel(priv.group.id);
  assert.equal((await local.state()).groups.find((g) => g.id === priv.group.id).status, 'CANCELLED');
});
