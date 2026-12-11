import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createBackManager } from './useBackClose.js';

// 브라우저의 비동기 history.go/back + 동기 pushState 동작을 그대로 모사하는 가짜 window.
function createMockWindow(initialUrl = 'http://localhost:5174/', initialState = null) {
  const entries = [{ url: initialUrl, state: initialState }];
  let index = 0;
  const listeners = new Set();
  const pendingNavs = [];
  let pushCount = 0;
  let goCount = 0;

  const win = {
    location: { href: initialUrl },
    history: {
      get length() { return entries.length; },
      get state() { return entries[index]?.state ?? null; },
      pushState(state, _title, url) {
        pushCount += 1;
        const nextUrl = url ? new URL(url, entries[index].url).href : entries[index].url;
        entries.splice(index + 1);
        entries.push({ url: nextUrl, state });
        index = entries.length - 1;
        win.location.href = nextUrl;
      },
      go(delta) {
        goCount += 1;
        // 실제 브라우저처럼 history.go/back은 비동기 태스크로 popstate를 발생시킨다.
        pendingNavs.push(delta);
      },
      back() {
        this.go(-1);
      },
    },
    addEventListener(type, fn) {
      if (type === 'popstate') listeners.add(fn);
    },
    removeEventListener(type, fn) {
      if (type === 'popstate') listeners.delete(fn);
    },
    // 테스트 제어용 도우미
    get index() { return index; },
    get entries() { return entries; },
    get pushCount() { return pushCount; },
    get goCount() { return goCount; },
    flushNav() {
      while (pendingNavs.length) {
        const delta = pendingNavs.shift();
        const next = index + delta;
        if (next < 0 || next >= entries.length) continue;
        index = next;
        win.location.href = entries[index].url;
        const event = { state: entries[index].state };
        for (const fn of [...listeners]) fn(event);
      }
    },
    userBack(steps = 1) {
      const next = index - steps;
      if (next < 0) return false; // 앱을 떠남
      index = next;
      win.location.href = entries[index].url;
      const event = { state: entries[index].state };
      for (const fn of [...listeners]) fn(event);
      return true;
    },
    userForward(steps = 1) {
      const next = index + steps;
      if (next >= entries.length) return false;
      index = next;
      win.location.href = entries[index].url;
      const event = { state: entries[index].state };
      for (const fn of [...listeners]) fn(event);
      return true;
    },
  };
  return win;
}

const flushMicrotasks = () => new Promise((resolve) => setTimeout(resolve, 0));

test('단일 오버레이: 열면 history를 1칸 쌓고 뒤로가기로 닫으며 앱에 머문다', async () => {
  const win = createMockWindow('http://localhost:5174/?club=CLUB_SEED_RUN');
  const mgr = createBackManager(win);
  let closed = 0;

  const id = mgr.register(() => { closed += 1; mgr.unregister(id); });
  await flushMicrotasks();

  assert.equal(win.index, 1);
  assert.equal(win.location.href, 'http://localhost:5174/?club=CLUB_SEED_RUN');

  assert.equal(win.userBack(), true);
  assert.equal(closed, 1);
  assert.equal(win.index, 0);
  assert.equal(mgr.size, 0);
  assert.equal(mgr.depth, 0);

  // 오버레이가 닫힌 뒤 한 번 더 뒤로가면 앱을 벗어난다.
  assert.equal(win.userBack(), false);
  mgr.destroy();
});

test('X 버튼으로 직접 닫으면 history 항목을 소비하고 onClose를 중복 호출하지 않는다', async () => {
  const win = createMockWindow();
  const mgr = createBackManager(win);
  let closed = 0;

  const id = mgr.register(() => { closed += 1; });
  await flushMicrotasks();
  assert.equal(win.index, 1);

  // X 버튼으로 직접 닫기
  mgr.unregister(id);
  await flushMicrotasks();
  win.flushNav();
  await flushMicrotasks();

  assert.equal(closed, 0);
  assert.equal(win.index, 0);
  assert.equal(mgr.depth, 0);
  // 이제 뒤로가면 두 번 누를 필요 없이 바로 앱을 떠난다.
  assert.equal(win.userBack(), false);
  mgr.destroy();
});

test('중첩 오버레이(모임 상세 → 장소 상세)는 뒤로가기 두 번에 위에서부터 순서대로 닫힌다', async () => {
  const win = createMockWindow();
  const mgr = createBackManager(win);
  const order = [];

  const clubId = mgr.register(() => { order.push('club'); mgr.unregister(clubId); });
  await flushMicrotasks();
  const placeId = mgr.register(() => { order.push('place'); mgr.unregister(placeId); });
  await flushMicrotasks();

  assert.equal(win.index, 2);

  win.userBack();
  assert.deepEqual(order, ['place']);
  assert.equal(win.index, 1);
  assert.equal(mgr.size, 1);

  win.userBack();
  assert.deepEqual(order, ['place', 'club']);
  assert.equal(win.index, 0);
  assert.equal(mgr.size, 0);
  mgr.destroy();
});

test('중첩 오버레이에서 위쪽만 X로 닫으면 뒤로가기가 아래쪽 하나만 닫는다', async () => {
  const win = createMockWindow();
  const mgr = createBackManager(win);
  const order = [];

  const clubId = mgr.register(() => { order.push('club'); });
  await flushMicrotasks();
  const placeId = mgr.register(() => { order.push('place'); });
  await flushMicrotasks();
  assert.equal(win.index, 2);

  // 장소 상세만 X로 닫기
  mgr.unregister(placeId);
  await flushMicrotasks();
  win.flushNav();
  await flushMicrotasks();

  assert.deepEqual(order, []);
  assert.equal(win.index, 1);

  // 뒤로가면 모임 상세만 닫힌다
  win.userBack();
  assert.deepEqual(order, ['club']);
  assert.equal(win.index, 0);
  mgr.destroy();
});

test('두 오버레이가 동시에 닫히면 history.go(-2) 한 번으로 정리한다', async () => {
  const win = createMockWindow();
  const mgr = createBackManager(win);
  let closed = 0;

  const a = mgr.register(() => { closed += 1; });
  const b = mgr.register(() => { closed += 1; });
  await flushMicrotasks();
  assert.equal(win.index, 2);

  mgr.unregister(b);
  mgr.unregister(a);
  await flushMicrotasks();
  assert.equal(win.goCount, 1);
  win.flushNav();
  await flushMicrotasks();

  assert.equal(closed, 0);
  assert.equal(win.index, 0);
  assert.equal(mgr.depth, 0);
  mgr.destroy();
});

test('같은 틱에서 A를 닫고 B를 열면(예: 모임 폼 → 지도 위치 고르기) history 항목을 재사용한다', async () => {
  const win = createMockWindow();
  const mgr = createBackManager(win);
  const closed = [];

  const a = mgr.register(() => { closed.push('A'); });
  await flushMicrotasks();
  assert.equal(win.pushCount, 1);
  assert.equal(win.index, 1);

  // 같은 커밋에서 A 닫기 + B 열기
  mgr.unregister(a);
  mgr.register(() => { closed.push('B'); });
  await flushMicrotasks();

  assert.equal(win.pushCount, 1);
  assert.equal(win.goCount, 0);
  assert.equal(win.index, 1);

  win.userBack();
  assert.deepEqual(closed, ['B']);
  assert.equal(win.index, 0);
  mgr.destroy();
});

test('A를 X로 닫아 history.go(-1)이 진행 중일 때 B를 열면 B가 닫히지 않고 새 항목을 쌓는다', async () => {
  const win = createMockWindow();
  const mgr = createBackManager(win);
  const closed = [];

  const a = mgr.register(() => { closed.push('A'); });
  await flushMicrotasks();

  // A 닫기 → history.go(-1)이 아직 완료되지 않은 상태
  mgr.unregister(a);
  await flushMicrotasks();
  assert.equal(win.goCount, 1);

  // popstate 도착 전에 B 열기
  mgr.register(() => { closed.push('B'); });
  await flushMicrotasks();

  // 이제 A의 history.go(-1) popstate 도착
  win.flushNav();
  await flushMicrotasks();

  assert.deepEqual(closed, []);
  assert.equal(win.index, 1);
  assert.equal(mgr.size, 1);

  // 뒤로가기로 B가 정상적으로 닫힌다
  win.userBack();
  assert.deepEqual(closed, ['B']);
  assert.equal(win.index, 0);
  mgr.destroy();
});

test('onClose 안에서 즉시 새 오버레이를 열어도(지도 고르기 취소 → 폼 복귀) 새로 연 오버레이가 유지된다', async () => {
  const win = createMockWindow();
  const mgr = createBackManager(win);
  const closed = [];

  mgr.register(() => {
    closed.push('mapPick');
    mgr.register(() => { closed.push('formRestored'); });
  });
  await flushMicrotasks();
  assert.equal(win.index, 1);

  // 뒤로가기 1회: mapPick 취소 후 폼 복귀
  win.userBack();
  await flushMicrotasks();
  assert.deepEqual(closed, ['mapPick']);
  assert.equal(mgr.size, 1);
  assert.equal(win.index, 1);

  // 뒤로가기 2회: 복귀된 폼 닫기
  win.userBack();
  assert.deepEqual(closed, ['mapPick', 'formRestored']);
  assert.equal(win.index, 0);
  mgr.destroy();
});

test('닫힌 오버레이의 앞으로가기 항목으로 들어가면 빈 항목을 자동 정리한다', async () => {
  const win = createMockWindow();
  const mgr = createBackManager(win);
  let closed = 0;

  mgr.register(() => { closed += 1; });
  await flushMicrotasks();
  win.userBack();
  assert.equal(closed, 1);
  assert.equal(win.index, 0);

  // 브라우저 앞으로가기 버튼 클릭
  assert.equal(win.userForward(), true);
  await flushMicrotasks();
  win.flushNav();
  await flushMicrotasks();

  assert.equal(closed, 1);
  assert.equal(win.index, 0);
  assert.equal(mgr.depth, 0);
  mgr.destroy();
});

test('기존 history.state 속성과 URL을 훼손하지 않는다', async () => {
  const win = createMockWindow('http://localhost:5174/?club=ABC#top', { existing: 42 });
  const mgr = createBackManager(win);

  mgr.register(() => {});
  await flushMicrotasks();

  assert.equal(win.history.state.existing, 42);
  assert.equal(win.location.href, 'http://localhost:5174/?club=ABC#top');
  mgr.destroy();
});
