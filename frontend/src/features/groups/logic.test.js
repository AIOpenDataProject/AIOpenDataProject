// 실행: frontend 폴더에서 node --test src/features/groups/logic.test.js
import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  cancelGroup, editForm, endGroup, endsAt, myActiveGroups, myPastGroups, suggestTitle, EMPTY_FILTER, filterGroups, findByCode, genCode, joined, joinGroup, leaveGroup, newForm,
  formAtPlace, publicGroups, placeOptions, regenCode, saveGroup, segmentGroups, statusOf, validateForm, visibleTo,
} from './logic.js';
import { seedGroups } from './seed.js';

const NOW = new Date(2026, 10, 2, 12, 0); // 2026-11-02 월요일 12:00
const seed = () => seedGroups(NOW);
const byId = (groups, id) => groups.find((g) => g.id === id);
const formFor = (over = {}) => ({
  ...newForm(NOW), title: '테스트 모임', sport: 'RUNNING', date: '2026-11-03',
  place: { place_id: 'P1', name: '공원', municipality: '전주시', address: '' }, ...over,
});

test('상태는 인원과 시각으로 계산한다', () => {
  const groups = seed();
  assert.equal(statusOf(byId(groups, 'g1'), NOW), 'RECRUITING');
  assert.equal(statusOf(byId(groups, 'g4'), NOW), 'FULL');
  assert.equal(statusOf(byId(groups, 'g6'), NOW), 'COMPLETED');
  const g = { ...byId(groups, 'g1'), date: '2026-11-02', start: '11:00' };
  assert.equal(statusOf(g, NOW), 'IN_PROGRESS');
  assert.equal(statusOf({ ...g, cancelledAt: 'x' }, NOW), 'CANCELLED');
});

test('참여하면 인원이 늘고, 정원이 차면 모집 완료가 된다', () => {
  const r = joinGroup(seed(), 'g2', 'u1', '', NOW);
  assert.equal(joined(byId(r.groups, 'g2')).length, 4);
  assert.equal(statusOf(byId(r.groups, 'g2'), NOW), 'FULL');
  assert.match(r.msg, /모집 완료/);
});

test('참여할 수 없는 경우', () => {
  const groups = seed();
  assert.equal(joinGroup(groups, 'g4', 'u1', '', NOW).groups, undefined); // 정원 초과
  assert.equal(joinGroup(groups, 'g1', 'u2', '', NOW).groups, undefined); // 이미 참여
  assert.equal(joinGroup(groups, 'g6', 'u3', '', NOW).groups, undefined); // 지난 모임
  assert.equal(joinGroup(groups, 'nope', 'u1', '', NOW).groups, undefined);
});

test('초대 전용 모임은 코드가 맞아야 참여한다', () => {
  const groups = seed();
  assert.equal(joinGroup(groups, 'g8', 'u1', '000000', NOW).groups, undefined);
  assert.ok(joinGroup(groups, 'g8', 'u1', '482915', NOW).groups);
  assert.equal(findByCode(groups, '482915').id, 'g8');
  assert.equal(findByCode(groups, '000000'), null);
});

test('초대 전용 모임은 만든 사람과 참여자에게만 보인다', () => {
  const g = byId(seed(), 'g8');
  assert.equal(visibleTo(g, 'u1', NOW), false);
  assert.equal(visibleTo(g, 'u2', NOW), true);
  assert.equal(visibleTo(g, 'u3', NOW), true);
  assert.ok(!segmentGroups(seed(), 'all', 'u1', NOW).some((x) => x.id === 'g8'));
});

test('참여를 취소하면 자리가 다시 나고, 다시 참여해도 중복되지 않는다', () => {
  const left = leaveGroup(seed(), 'g4', 'u3', NOW);
  assert.equal(statusOf(byId(left.groups, 'g4'), NOW), 'RECRUITING');
  const back = joinGroup(left.groups, 'g4', 'u3', '', NOW);
  assert.equal(byId(back.groups, 'g4').members.filter((m) => m.userId === 'u3').length, 1);
  assert.equal(joined(byId(back.groups, 'g4')).length, 3);
});

test('모임장은 참여 취소 대신 모임 취소만 할 수 있다', () => {
  const groups = seed();
  assert.equal(leaveGroup(groups, 'g1', 'u2', NOW).groups, undefined);
  assert.equal(cancelGroup(groups, 'g1', 'u3', NOW).groups, undefined);
  const r = cancelGroup(groups, 'g1', 'u2', NOW);
  assert.equal(statusOf(byId(r.groups, 'g1'), NOW), 'CANCELLED');
  assert.equal(cancelGroup(r.groups, 'g1', 'u2', NOW).groups, undefined);
  assert.equal(joinGroup(r.groups, 'g1', 'u1', '', NOW).groups, undefined);
});

test('코드를 바꾸면 이전 코드로 찾을 수 없다', () => {
  const r = regenCode(seed(), 'g8', 'u2', () => 0.1);
  assert.equal(byId(r.groups, 'g8').code, '111111');
  assert.equal(findByCode(r.groups, '482915'), null);
  assert.equal(regenCode(seed(), 'g8', 'u3').groups, undefined); // 모임장만 가능
});

test('코드는 6자리 숫자이고 겹치지 않는다', () => {
  let n = 0;
  const seq = [0.4, 0.8, 0.2, 0.9, 0.1, 0.5, 0, 0, 0, 0, 0, 0];
  assert.equal(genCode(seed(), () => seq[n++]), '000000'); // 482915 는 이미 쓰여 건너뜀
});

test('입력값 검사', () => {
  const v = (over) => validateForm(formFor(over), seed(), 'u1', NOW);
  assert.equal(v({}), '');
  assert.match(v({ place: null }), /장소/);
  assert.match(v({ sport: '' }), /종목/);
  assert.match(v({ title: ' a ' }), /2자/);
  assert.match(v({ date: '2026-11-02', start: '11:00' }), /지금 이후/);
  assert.match(v({ max: 31 }), /2~30/);
});

test('수정할 때 현재 인원보다 정원을 줄일 수 없고, 다른 사람은 수정할 수 없다', () => {
  const groups = seed();
  const f = { ...editForm(byId(groups, 'g1')), date: '2026-11-05', max: 2 };
  assert.match(saveGroup(groups, f, 'u2', NOW).warn, /현재 참여 인원/);
  assert.match(saveGroup(groups, { ...f, max: 8 }, 'u3', NOW).warn, /만든 사람/);
  assert.equal(byId(saveGroup(groups, { ...f, max: 8 }, 'u2', NOW).groups, 'g1').max, 8);
});

test('만들면 내가 모임장 겸 첫 참여자가 된다', () => {
  const r = saveGroup(seed(), formFor(), 'u1', NOW);
  const g = byId(r.groups, r.id);
  assert.equal(g.hostId, 'u1');
  assert.deepEqual(joined(g).map((m) => m.role), ['HOST']);
  assert.equal(g.code, '');
});

test('초대 전용으로 만들면 코드가 생기고, 공개로 바꾸면 없어진다', () => {
  const r = saveGroup(seed(), formFor({ visibility: 'PRIVATE' }), 'u1', NOW);
  const g = byId(r.groups, r.id);
  assert.match(g.code, /^\d{6}$/);
  const pub = saveGroup(r.groups, { ...editForm(g), visibility: 'PUBLIC' }, 'u1', NOW);
  assert.equal(byId(pub.groups, r.id).code, '');
});

test('목록: 끝난 모임은 빼고, 시작이 빠른 순으로 필터한다', () => {
  const base = segmentGroups(seed(), 'all', 'u1', NOW);
  assert.ok(!base.some((g) => g.id === 'g6'));
  const list = filterGroups(base, EMPTY_FILTER, (c) => c, NOW);
  assert.equal(list[0].id, 'g2');
  assert.deepEqual(filterGroups(base, { ...EMPTY_FILTER, region: '군산시' }, (c) => c, NOW).map((g) => g.id), ['g5']);
  assert.deepEqual(filterGroups(base, { ...EMPTY_FILTER, q: '은파' }, (c) => c, NOW).map((g) => g.id), ['g5']);
  assert.deepEqual(filterGroups(base, { ...EMPTY_FILTER, date: 'tomorrow' }, (c) => c, NOW).map((g) => g.id), ['g2']);
  assert.ok(!filterGroups(base, { ...EMPTY_FILTER, openOnly: true }, (c) => c, NOW).some((g) => g.id === 'g4'));
});

test('목록: 내가 만든 / 참여 중', () => {
  assert.deepEqual(segmentGroups(seed(), 'mine', 'u3', NOW).map((g) => g.id).sort(), ['g2', 'g5']);
  assert.deepEqual(segmentGroups(seed(), 'joined', 'u1', NOW).map((g) => g.id), ['g7']);
});

test('장소 목록: 장소×종목 줄을 장소 하나로 묶는다', () => {
  const items = [
    { place_id: 'A', sport_code: 'BADMINTON', sport_name: '배드민턴', name: '체육관', municipality: '전주시', address: '주소' },
    { place_id: 'A', sport_code: 'BASKETBALL', sport_name: '농구', name: '체육관', municipality: '전주시', address: '주소' },
    { place_id: 'B', sport_code: 'RUNNING', sport_name: '러닝', name: '공원', municipality: '군산시', address: null },
  ];
  assert.equal(placeOptions(items, '', '').length, 2);
  assert.equal(placeOptions(items, '', '').find((p) => p.place_id === 'A').sports.length, 2);
  assert.deepEqual(placeOptions(items, 'RUNNING', '').map((p) => p.place_id), ['B']);
  assert.deepEqual(placeOptions(items, '', '군산').map((p) => p.place_id), ['B']);
});


test('홈 공개 목록은 초대 전용·취소·종료 모임을 제외한다', () => {
  const groups = seed();
  const cancelled = cancelGroup(groups, 'g1', 'u2', NOW).groups;
  const list = publicGroups(cancelled, NOW);
  assert.ok(!list.some((g) => ['g1', 'g6', 'g8'].includes(g.id)));
  assert.ok(list.some((g) => g.id === 'g4')); // 정원 마감도 시설 상세에서 볼 수 있다
  assert.ok(publicGroups(groups, NOW, { recruitingOnly: true }).every((g) => statusOf(g, NOW) === 'RECRUITING'));
  assert.equal(publicGroups(groups, NOW, { limit: 2 }).length, 2);
});

test('시설 상세의 모임 목록은 시설 ID로 연결하고 비공개 모임을 노출하지 않는다', () => {
  assert.deepEqual(publicGroups(seed(), NOW, { placeId: 'SPORT_00127' }).map((g) => g.id), ['g1']);
  assert.deepEqual(publicGroups(seed(), NOW, { placeId: 'SPORT_00063' }), []);
});

test('모임 장소 선택은 코스를 제외하고 중복 종목을 합친다', () => {
  const row = { place_id: 'A', kind: 'PLACE', name: '체육관', sport_code: 'BADMINTON', sport_name: '배드민턴' };
  const list = placeOptions([row, { ...row }, { ...row, place_id: 'ROUTE_1', kind: 'ROUTE' }], '', '');
  assert.equal(list.length, 1);
  assert.equal(list[0].sports.length, 1);
});

test('시설에서 시작한 모임 폼은 시설 ID와 실제 가능한 종목을 유지한다', () => {
  const rows = [{ place_id: 'A', name: '체육관', sport_code: 'BADMINTON', sport_name: '배드민턴' },
    { place_id: 'A', name: '체육관', sport_code: 'BASKETBALL', sport_name: '농구' }];
  const f = formAtPlace(rows, 'A', 'BASKETBALL', NOW);
  assert.equal(f.place.place_id, 'A');
  assert.equal(f.sport, 'BASKETBALL');
  assert.equal(formAtPlace(rows, 'A', 'RUNNING', NOW).sport, '');
  assert.equal(formAtPlace(rows.slice(0, 1), 'A', 'RUNNING', NOW).sport, 'BADMINTON');
});

test('가상의 코스 ID는 시설 모임의 장소로 미리 선택되지 않는다', () => {
  const f = formAtPlace([{ kind: 'ROUTE', place_id: 'ROUTE_1', sport_code: 'CYCLING' }], 'ROUTE_1', 'CYCLING', NOW);
  assert.equal(f.place, null);
});

const historyGroup = (over = {}) => ({
  ...byId(seed(), 'g1'), id: 'past', hostId: 'host', date: '2026-11-01', start: '10:00',
  members: [{ userId: 'host', status: 'JOINED' }, { userId: 'member', status: 'JOINED' }, { userId: 'left', status: 'LEFT' }],
  visibility: 'PUBLIC', cancelledAt: null, ...over,
});

test('지난 모임은 모임장과 시작 시점 참여자에게만 보인다', () => {
  for (const visibility of ['PUBLIC', 'PRIVATE']) {
    const g = historyGroup({ visibility });
    for (const uid of ['host', 'member']) {
      assert.deepEqual(segmentGroups([g], 'past', uid, NOW).map((x) => x.id), ['past']);
      assert.equal(visibleTo(g, uid, NOW), true);
    }
    for (const uid of ['left', 'outsider', '']) {
      assert.deepEqual(segmentGroups([g], 'past', uid, NOW), []);
      assert.equal(visibleTo(g, uid, NOW), false);
    }
  }
});

test('지난 모임은 기존 목록에서 빠지고 취소·예정 모임은 포함하지 않는다', () => {
  const past = historyGroup();
  for (const seg of ['all', 'mine', 'joined']) assert.deepEqual(segmentGroups([past], seg, 'host', NOW), []);
  for (const over of [
    { cancelledAt: NOW.toISOString() },
    { date: '2026-11-03' },
  ]) assert.deepEqual(segmentGroups([historyGroup(over)], 'past', 'member', NOW), []);
});

test('지난 모임은 최근 순 정렬과 검색·종목·지역 필터를 지원한다', () => {
  const a = historyGroup({ id: 'old', date: '2026-10-30' });
  const b = historyGroup({ id: 'new', date: '2026-11-01' });
  const list = segmentGroups([a, b], 'past', 'member', NOW);
  assert.deepEqual(filterGroups(list, EMPTY_FILTER, (x) => x, NOW, { newestFirst: true }).map((g) => g.id), ['new', 'old']);
  for (const key of ['q', 'sport', 'region']) {
    assert.deepEqual(filterGroups(list, { ...EMPTY_FILTER, [key]: '__missing__' }, (x) => x, NOW, { newestFirst: true }), []);
  }
});

test('종료 시각 경계와 서버 완료 상태에도 참여자 권한을 적용한다', () => {
  // 시작 + 12시간이 되는 순간부터 끝난 모임
  const g = historyGroup({ date: '2026-11-02', start: '00:00' });
  assert.equal(statusOf(g, NOW), 'COMPLETED');
  assert.equal(statusOf(historyGroup({ date: '2026-11-02', start: '00:01' }), NOW), 'IN_PROGRESS');
  assert.equal(segmentGroups([g], 'past', 'member', NOW).length, 1);
  const serverEnded = historyGroup({ date: '2026-11-03', status: 'COMPLETED' });
  assert.equal(statusOf(serverEnded, NOW), 'COMPLETED');
  assert.equal(visibleTo(serverEnded, 'outsider', NOW), false);
});

test('종료 시간 입력 없이 시작 12시간 뒤에 끝나고, 자정을 넘겨도 맞게 계산한다', () => {
  assert.equal('end' in newForm(NOW), false);
  const night = historyGroup({ date: '2026-11-01', start: '22:00' }); // 11/2 10:00 에 끝남
  assert.equal(endsAt(night).getTime(), new Date(2026, 10, 2, 10, 0).getTime());
  assert.equal(statusOf(night, NOW), 'COMPLETED');
  assert.equal(statusOf(night, new Date(2026, 10, 2, 9, 59)), 'IN_PROGRESS');
});

test('모임장은 시작 이후에 모임을 바로 끝낼 수 있다', () => {
  const live = historyGroup({ date: '2026-11-02', start: '11:00' });
  assert.match(endGroup([live], 'past', 'member', NOW).msg, /만든 사람/);
  assert.match(endGroup([{ ...live, start: '13:00' }], 'past', 'host', NOW).msg, /시작 시간 이후/);
  assert.match(endGroup([{ ...live, cancelledAt: 'x' }], 'past', 'host', NOW).msg, /취소/);
  const r = endGroup([live], 'past', 'host', NOW);
  const ended = r.groups[0];
  assert.equal(statusOf(ended, NOW), 'COMPLETED');
  assert.deepEqual(segmentGroups([ended], 'past', 'member', NOW).map((g) => g.id), ['past']);
  assert.match(endGroup(r.groups, 'past', 'host', NOW).msg, /이미 끝난/);
});

test('제목 초안은 요일·때·장소·종목으로 만들고 괄호 설명은 뺀다', () => {
  const names = { FUTSAL: '풋살', BADMINTON: '배드민턴' };
  const name = (c) => names[c];
  // 2026-11-07 은 토요일
  assert.equal(suggestTitle({ date: '2026-11-07', start: '19:00', place: { name: '덕진공원' }, sport: 'FUTSAL' }, name), '토요일 저녁 덕진공원 풋살');
  assert.equal(suggestTitle({ date: '2026-11-03', start: '07:00', place: { name: '화산체육관 종합관(배드민턴,농구,탁구)' }, sport: 'BADMINTON' }, name), '화요일 아침 화산체육관 종합관 배드민턴');
  assert.equal(suggestTitle({ date: '2026-11-03', start: '12:30', place: null, sport: '' }, name), '화요일 점심');
  // 지도에서 고른 지점의 주소는 동 이름만 제목에 넣는다
  assert.equal(suggestTitle({ date: '2026-11-07', start: '19:00', place: { name: '전북특별자치도 전주시 완산구 서신동 756-5' }, sport: '' }, name), '토요일 저녁 서신동');
  assert.equal(suggestTitle({ date: '2026-11-07', start: '19:00', place: { name: '전북특별자치도 전주시 완산구 효자동3가 산 194-19' }, sport: '' }, name), '토요일 저녁 효자동3가');
  assert.equal(suggestTitle({ date: '2026-11-07', start: '19:00', place: { name: '우리 동네 공원' }, sport: '' }, name), '토요일 저녁 우리 동네 공원');
  assert.ok(suggestTitle({ date: '2026-11-03', start: '05:00', place: { name: 'ㄱ'.repeat(60) }, sport: '' }).length <= 40);
  assert.equal(newForm(NOW).titleAuto, true);
  assert.equal(editForm(byId(seed(), 'g1')).titleAuto, false);
});

test('프로필: 참여 중은 끝나지 않은 내 모임, 참여했던은 지난 모임 기준', () => {
  const groups = seed();
  const active = myActiveGroups(groups, 'u2', NOW).map((g) => g.id);
  assert.ok(active.includes('g1') && active.includes('g2') && active.includes('g8'));
  assert.ok(!active.includes('g6')); // 지난 모임
  assert.deepEqual(myPastGroups(groups, 'u2', NOW).map((g) => g.id), ['g6']);
  assert.deepEqual(myPastGroups(groups, 'u4', NOW), []);
  const left = leaveGroup(groups, 'g2', 'u2', NOW).groups;
  assert.ok(!myActiveGroups(left, 'u2', NOW).some((g) => g.id === 'g2'));
});
