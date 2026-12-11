// 둘러보기(로그인 없이) 체험용 모임 저장소.
// 서버의 /api/activity 와 똑같은 함수 이름·응답 모양을 흉내 내서, 화면 코드는 서버/체험을 구분하지 않는다.
// 데이터는 이 브라우저(localStorage)에만 저장되고 다른 사람에게는 보이지 않는다. 탭을 닫아도 남는다.
import { CAPACITY, dateTime, endsAt, genCode } from './logic.js';
import { canRead, commentProblem } from './comments.js';
import { DEMO_USERS, seedComments, seedGroups } from './seed.js';

export const GUEST_USER = { id: 'guest', nickname: '둘러보기 손님', color: '#7b5ea7', interests: [] };
const KEY = 'playlist.guest.groups.v2'; // v2: 종료 시간 없음 + 댓글

let memory = null; // 저장소를 못 쓰는 브라우저에서도 이번 화면 동안은 유지

function load() {
  if (memory) return memory;
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) || 'null');
    if (saved && Array.isArray(saved.groups)) return (memory = { comments: [], ...saved });
  } catch { /* 처음 상태로 시작 */ }
  // 처음 들어오면 예시 모임(seed.js)을 서버 응답 모양으로 바꿔 넣는다
  const groups = seedGroups(new Date()).map(({ place, cancelledAt, ...g }) => ({
    ...g, placeId: place.place_id || '', meet: place.custom ? { lat: place.lat, lng: place.lng, name: place.name } : null,
    cancelled: !!cancelledAt, endedAt: null,
  }));
  return (memory = { groups, comments: seedComments(new Date()) });
}
function save() {
  try { localStorage.setItem(KEY, JSON.stringify(memory)); } catch { /* 이번 화면에서만 유지 */ }
}
export function resetLocalGroups() {
  memory = null;
  try { localStorage.removeItem(KEY); } catch { /* 무시 */ }
}

const fail = (message) => { throw new Error(message); };
const find = (id) => load().groups.find((g) => g.id === id) || fail('존재하지 않는 번개 모임이에요.');
const isMember = (g, uid) => g.members.some((m) => m.userId === uid && m.status === 'JOINED');
const count = (g) => g.members.filter((m) => m.status === 'JOINED').length;
// 모임장이 끝냈거나 시작하고 12시간이 지나면 끝난 모임
const ended = (g) => !!g.endedAt || endsAt(g) <= new Date();
const started = (g) => dateTime(g.date, g.start) <= new Date();
const participant = (g, uid) => g.hostId === uid || isMember(g, uid);
const history = (g) => started(g) || ended(g);
const allowed = (g, uid, code = '') => (history(g) ? participant(g, uid)
  : g.visibility !== 'PRIVATE' || participant(g, uid) || (!g.cancelled && !!code && code === g.code));

// 서버의 serialize_group 과 같은 모양으로 돌려준다 (참여 코드는 모임장에게만)
function serialize(g, uid) {
  const { cancelled, ...rest } = g;
  return { ...rest, inHistory: history(g), status: cancelled ? 'CANCELLED' : g.endedAt ? 'COMPLETED' : 'RECRUITING', code: g.hostId === uid ? g.code : '' };
}
function profiles(groups) {
  const ids = new Set(groups.flatMap((g) => g.members.map((m) => m.userId)));
  const all = [...DEMO_USERS.map((u) => ({ id: u.id, nickname: u.name, color: u.color })), GUEST_USER];
  return all.filter((p) => ids.has(p.id)).map(({ id, nickname, color }) => ({ id, nickname, color }));
}
const nameOf = (id) => (id === GUEST_USER.id ? GUEST_USER.nickname : DEMO_USERS.find((u) => u.id === id)?.name || '회원');
const result = (g, uid) => ({ group: serialize(g, uid), profiles: profiles([g]) });

function fields(data) {
  const title = String(data.title || '').trim();
  if (title.length < 2) fail('번개 모임 제목은 2자 이상이어야 해요.');
  if (!data.placeId && !(Number.isFinite(data.meetLat) && Number.isFinite(data.meetLng) && String(data.meetName || '').trim())) {
    fail('번개 모임 장소를 골라 주세요.');
  }
  if (dateTime(data.date, data.start) <= new Date()) fail('시작 시간은 현재 이후여야 해요.');
  if (data.max < CAPACITY.min || data.max > CAPACITY.max) fail(`최대 인원은 ${CAPACITY.min}~${CAPACITY.max}명이에요.`);
  return {
    placeId: data.placeId || '',
    meet: data.placeId ? null : { lat: data.meetLat, lng: data.meetLng, name: String(data.meetName).trim() },
    sport: data.sport, title, desc: String(data.desc || '').trim(), date: data.date, start: data.start, max: data.max,
  };
}
function hostOnly(g, uid) {
  if (g.hostId !== uid) fail('번개 모임을 만든 사람만 변경할 수 있어요.');
  if (g.cancelled) fail('취소된 번개 모임이에요.');
  if (started(g)) fail('이미 시작한 번개 모임은 변경할 수 없어요.');
}

// uid: 지금 사용자 ID (둘러보기는 항상 GUEST_USER.id)
export function createLocalActivity(uid = GUEST_USER.id) {
  // 서버 초안의 댓글 한 줄 모양: { id, parentId, userId, name, body, isPublic, createdAt, likes, liked, canDelete, deleted }
  const commentOut = (c, g, me) => {
    const deleted = !!c.deletedAt;
    return {
      id: c.id, parentId: c.parentId, userId: deleted ? '' : c.userId, name: deleted ? '' : nameOf(c.userId),
      body: deleted ? '' : c.body, isPublic: true, createdAt: c.createdAt,
      likes: deleted ? 0 : c.likes.length, liked: !deleted && c.likes.includes(me),
      canDelete: !deleted && c.userId === me, deleted,
    };
  };
  const likeToggle = (id, commentId, on) => {
    const g = find(id);
    const all = load().comments;
    const c = all.find((x) => x.id === commentId && x.groupId === id && !x.deletedAt) || fail('지워진 댓글이에요.');
    const parent = c.parentId && all.find((x) => x.id === c.parentId);
    if (!allowed(g, uid) || !canRead(c, parent, participant(g, uid))) fail('이 댓글을 볼 수 없어요.');
    c.likes = on ? [...new Set([...c.likes, uid])] : c.likes.filter((u) => u !== uid);
    return { comment: commentOut(c, g, uid) };
  };
  const run = (fn) => Promise.resolve().then(fn); // 서버처럼 비동기로 돌려준다
  const commit = (fn) => run(() => { const out = fn(); save(); return out; });
  return {
    state: () => run(() => {
      const groups = load().groups.filter((g) => allowed(g, uid)).map((g) => serialize(g, uid));
      return { groups, profiles: profiles(groups), schedules: [] };
    }),
    create: (data) => commit(() => {
      const at = new Date().toISOString();
      const store = load();
      const g = {
        id: `local-${Date.now()}`, hostId: uid, ...fields(data), visibility: data.visibility === 'PRIVATE' ? 'PRIVATE' : 'PUBLIC',
        code: '', createdAt: at, demo: false, cancelled: false,
        members: [{ userId: uid, role: 'HOST', status: 'JOINED', joinedAt: at, leftAt: null }],
      };
      if (g.visibility === 'PRIVATE') g.code = genCode(store.groups);
      store.groups.push(g);
      return result(g, uid);
    }),
    edit: (id, data) => commit(() => {
      const g = find(id);
      hostOnly(g, uid);
      const next = fields(data);
      if (next.max < count(g)) fail('현재 참여 인원보다 정원을 줄일 수 없어요.');
      Object.assign(g, next);
      if (data.visibility === 'PRIVATE' && !g.code) g.code = genCode(load().groups);
      if (data.visibility !== 'PRIVATE') g.code = '';
      g.visibility = data.visibility === 'PRIVATE' ? 'PRIVATE' : 'PUBLIC';
      return result(g, uid);
    }),
    join: (id, code = '') => commit(() => {
      const g = find(id);
      if (g.cancelled) fail('취소된 번개 모임이에요.');
      if (started(g)) fail('이미 시작한 번개 모임은 변경할 수 없어요.');
      if (!allowed(g, uid, code)) fail('유효한 참여 코드가 필요해요.');
      if (isMember(g, uid)) fail('이미 참여한 번개 모임이에요.');
      if (count(g) >= g.max) fail('정원이 가득 찼어요.');
      const at = new Date().toISOString();
      const old = g.members.find((m) => m.userId === uid);
      if (old) Object.assign(old, { status: 'JOINED', joinedAt: at, leftAt: null });
      else g.members.push({ userId: uid, role: 'MEMBER', status: 'JOINED', joinedAt: at, leftAt: null });
      return result(g, uid);
    }),
    leave: (id) => commit(() => {
      const g = find(id);
      if (g.cancelled) fail('취소된 번개 모임이에요.');
      if (started(g)) fail('이미 시작한 번개 모임은 변경할 수 없어요.');
      if (g.hostId === uid) fail('모임장은 참여 취소 대신 번개 모임을 취소해 주세요.');
      const m = g.members.find((x) => x.userId === uid && x.status === 'JOINED') || fail('참여 중인 번개 모임이 아니에요.');
      Object.assign(m, { status: 'LEFT', leftAt: new Date().toISOString() });
      return { status: 'ok' };
    }),
    cancel: (id) => commit(() => {
      const g = find(id);
      hostOnly(g, uid);
      g.cancelled = true;
      return { status: 'ok' };
    }),
    // 모임장이 시작 이후 바로 끝내기
    end: (id) => commit(() => {
      const g = find(id);
      if (g.hostId !== uid) fail('번개 모임을 만든 사람만 끝낼 수 있어요.');
      if (g.cancelled) fail('취소된 번개 모임이에요.');
      if (!started(g)) fail('시작 시간 이후에 끝낼 수 있어요.');
      if (ended(g)) fail('이미 끝난 번개 모임이에요.');
      g.endedAt = new Date().toISOString();
      return result(g, uid);
    }),
    /* ───── 댓글 (서버 API 초안과 같은 모양) ───── */
    comments: (id) => run(() => {
      const g = find(id);
      if (!allowed(g, uid)) fail('이 번개 모임의 댓글을 볼 수 없어요.');
      const all = load().comments.filter((c) => c.groupId === id);
      const byId = new Map(all.map((c) => [c.id, c]));
      const mine = participant(g, uid);
      const comments = all.filter((c) => canRead(c, c.parentId && byId.get(c.parentId), mine)).map((c) => commentOut(c, g, uid));
      return { comments };
    }),
    addComment: (id, data) => commit(() => {
      const g = find(id);
      const parent = data.parentId ? load().comments.find((c) => c.id === data.parentId && c.groupId === id) : null;
      const problem = commentProblem(data, {
        participant: participant(g, uid), cancelled: g.cancelled, parent: parent && { ...parent, deleted: !!parent.deletedAt },
      });
      if (problem) fail(problem);
      const c = {
        id: `c${Date.now()}${Math.floor(Math.random() * 1000)}`, groupId: id, parentId: parent ? parent.id : null, userId: uid,
        body: String(data.body).trim(), isPublic: true,
        createdAt: new Date().toISOString(), deletedAt: null, likes: [],
      };
      load().comments.push(c);
      return { comment: commentOut(c, g, uid) };
    }),
    deleteComment: (id, commentId) => commit(() => {
      const g = find(id);
      const c = load().comments.find((x) => x.id === commentId && x.groupId === id && !x.deletedAt) || fail('이미 지워진 댓글이에요.');
      if (c.userId !== uid) fail('작성자만 지울 수 있어요.');
      c.deletedAt = new Date().toISOString();
      return { status: 'ok' };
    }),
    like: (id, commentId) => commit(() => likeToggle(id, commentId, true)),
    unlike: (id, commentId) => commit(() => likeToggle(id, commentId, false)),
    regenerate: (id) => commit(() => {
      const g = find(id);
      hostOnly(g, uid);
      if (g.visibility !== 'PRIVATE') fail('초대 전용 번개 모임만 코드를 변경할 수 있어요.');
      const others = load().groups.filter((x) => x.id !== id);
      let code;
      do code = genCode(others); while (code === g.code);
      g.code = code;
      return result(g, uid);
    }),
    lookup: (code) => run(() => {
      const g = load().groups.find((x) => x.visibility === 'PRIVATE' && x.code === code && !x.cancelled);
      if (!g) fail('이 코드로 열린 운동 모임이 없어요.');
      if (!allowed(g, uid, code)) fail(history(g) ? '지난 번개 모임은 시작 시점의 참여자와 모임장만 볼 수 있어요.' : '유효한 참여 코드가 필요해요.');
      return result(g, uid);
    }),
  };
}
