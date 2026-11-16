// 운동 모임 규칙. React와 상관없는 순수 함수만 둔다 (logic.test.js 로 검사).
// 바꾸는 함수는 원본을 고치지 않고 새 목록을 돌려준다: { groups, msg } 또는 실패 시 { msg }.

export const CAPACITY = { min: 2, max: 30 };
export const CODE_LENGTH = 6;
export const CODE_MAX_TRIES = 5;
export const CODE_LOCK_MS = 60000;

// [화면 문구, 글자색, 배경색]
export const STATUS = {
  RECRUITING: ['모집 중', '#0f6e7e', '#e3f1f3'],
  FULL: ['모집 완료', '#a93f1c', '#fdece6'],
  IN_PROGRESS: ['진행 중', '#4b3a86', '#ece8f5'],
  COMPLETED: ['종료', '#7b9389', '#edf7f2'],
  CANCELLED: ['취소됨', '#7b9389', '#edf7f2'],
};

/* ───────── 날짜·시간 (브라우저 현지 시각 기준) ───────── */
const pad = (n) => String(n).padStart(2, '0');
export const ymd = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export function parseDate(s) {
  const [y, m, d] = String(s).split('-').map(Number);
  return new Date(y, m - 1, d);
}
export function dateTime(date, time) {
  const d = parseDate(date);
  const [h, m] = String(time).split(':').map(Number);
  d.setHours(h, m || 0, 0, 0);
  return d;
}
export function toMin(t) {
  const [h, m] = String(t).split(':').map(Number);
  return h * 60 + (m || 0);
}
export function addMin(t, mins) {
  const total = Math.min(toMin(t) + mins, 23 * 60 + 59);
  return `${pad(Math.floor(total / 60))}:${pad(total % 60)}`;
}
const addDays = (d, n) => {
  const out = new Date(d.getTime());
  out.setDate(out.getDate() + n);
  return out;
};
const dayDiff = (s, now) => Math.round((parseDate(s) - parseDate(ymd(now))) / 864e5);

export function dateLabel(s) {
  const d = parseDate(s);
  return `${d.getMonth() + 1}월 ${d.getDate()}일 (${'일월화수목금토'[d.getDay()]})`;
}
export function dayWord(s, now) {
  const diff = dayDiff(s, now);
  return diff === 0 ? '오늘' : diff === 1 ? '내일' : dateLabel(s);
}

/* ───────── 모임 상태 ───────── */
export const joined = (g) => g.members.filter((m) => m.status === 'JOINED');
export const isIn = (g, uid) => g.members.some((m) => m.userId === uid && m.status === 'JOINED');
// 종료 시점까지 참여를 유지한 회원과 모임장만 지난 모임을 조회한다.
export const isParticipant = (g, uid) => !!uid && (g.hostId === uid || isIn(g, uid));
export const hasEnded = (g, now) => g.status === 'COMPLETED' || dateTime(g.date, g.end) <= now;
export const visibleTo = (g, uid, now = new Date()) => (
  hasEnded(g, now) ? isParticipant(g, uid) : g.visibility !== 'PRIVATE' || isParticipant(g, uid)
);

// 모집 완료·진행 중·종료는 저장하지 않고 인원과 시각으로 그때그때 계산한다
export function statusOf(g, now) {
  if (g.cancelledAt) return 'CANCELLED';
  if (hasEnded(g, now)) return 'COMPLETED';
  if (dateTime(g.date, g.start) <= now) return 'IN_PROGRESS';
  if (joined(g).length >= g.max) return 'FULL';
  return 'RECRUITING';
}
const isOver = (g, now) => ['COMPLETED', 'CANCELLED'].includes(statusOf(g, now));

/* ───────── 참여 코드 ───────── */
export const normCode = (s) => String(s || '').replace(/[^0-9]/g, '');
export function genCode(groups, random = Math.random) {
  const used = new Set(groups.map((g) => g.code).filter(Boolean));
  let code;
  do {
    code = Array.from({ length: CODE_LENGTH }, () => Math.floor(random() * 10)).join('');
  } while (used.has(code));
  return code;
}
export function findByCode(groups, code) {
  return groups.find((g) => g.visibility === 'PRIVATE' && g.code === code && !g.cancelledAt) || null;
}

/* ───────── 동작 ───────── */
const replace = (groups, next) => groups.map((g) => (g.id === next.id ? next : g));
const member = (userId, role, at) => ({ userId, role, status: 'JOINED', joinedAt: at, leftAt: null });

export function joinGroup(groups, id, uid, code, now) {
  const g = groups.find((x) => x.id === id);
  if (!g) return { msg: '존재하지 않는 모임이에요' };
  if (g.cancelledAt) return { msg: '취소된 모임이에요' };
  if (dateTime(g.date, g.start) <= now) return { msg: '이미 시작했거나 끝난 모임이에요' };
  if (isIn(g, uid)) return { msg: '이미 참여한 모임이에요' };
  if (g.visibility === 'PRIVATE' && normCode(code) !== g.code) return { msg: '초대 전용 모임이에요 · 참여 코드가 필요해요' };
  const count = joined(g).length;
  if (count >= g.max) return { msg: '정원이 가득 찼어요' };
  const at = now.toISOString();
  const left = g.members.some((m) => m.userId === uid);
  const members = left
    ? g.members.map((m) => (m.userId === uid ? { ...m, status: 'JOINED', joinedAt: at, leftAt: null } : m))
    : [...g.members, member(uid, 'MEMBER', at)];
  return {
    groups: replace(groups, { ...g, members }),
    msg: count + 1 >= g.max ? '참여했어요 · 정원이 다 차서 모집 완료됐어요' : '모임에 참여했어요',
  };
}

export function leaveGroup(groups, id, uid, now) {
  const g = groups.find((x) => x.id === id);
  if (!g) return { msg: '존재하지 않는 모임이에요' };
  if (dateTime(g.date, g.start) <= now) return { msg: '시작한 모임은 참여를 취소할 수 없어요' };
  if (!isIn(g, uid)) return { msg: '참여 중인 모임이 아니에요' };
  if (g.hostId === uid) return { msg: '모임을 만든 사람은 참여 취소 대신 모임 취소를 해야 해요' };
  const members = g.members.map((m) => (m.userId === uid ? { ...m, status: 'LEFT', leftAt: now.toISOString() } : m));
  return { groups: replace(groups, { ...g, members }), msg: '참여를 취소했어요' };
}

export function cancelGroup(groups, id, uid, now) {
  const g = groups.find((x) => x.id === id);
  if (!g) return { msg: '존재하지 않는 모임이에요' };
  if (g.hostId !== uid) return { msg: '모임을 만든 사람만 취소할 수 있어요' };
  if (g.cancelledAt) return { msg: '이미 취소된 모임이에요' };
  return { groups: replace(groups, { ...g, cancelledAt: now.toISOString() }), msg: '모임을 취소했어요 · 참여자 기록은 남아요' };
}

export function regenCode(groups, id, uid, random) {
  const g = groups.find((x) => x.id === id);
  if (!g || g.hostId !== uid || g.visibility !== 'PRIVATE') return { msg: '모임장만 코드를 바꿀 수 있어요' };
  const code = genCode(groups, random);
  return { groups: replace(groups, { ...g, code }), msg: `새 코드 ${code} · 이전 코드로는 더 이상 참여할 수 없어요` };
}

/* ───────── 만들기·수정 ───────── */
export function newForm(now, sport = '') {
  let date = now;
  let hour = now.getHours() + 1;
  if (hour > 21) {
    date = addDays(now, 1);
    hour = 19;
  }
  const start = `${pad(hour)}:00`;
  return { id: '', place: null, sport, title: '', date: ymd(date), start, end: addMin(start, 120), max: 6, desc: '', visibility: 'PUBLIC' };
}
export function editForm(g) {
  const { id, place, sport, title, date, start, end, max, desc, visibility } = g;
  return { id, place, sport, title, date, start, end, max, desc: desc || '', visibility };
}

export function validateForm(f, groups, uid, now) {
  if (!f.place) return '운동 장소를 골라 주세요.';
  if (f.place.custom && !Number.isFinite(f.place.lat)) return '지도에서 모임 위치를 눌러 주세요.';
  if (f.place.custom && !f.place.name.trim()) return '지도에서 고른 위치의 이름을 적어 주세요. 예: 은파호수 물빛다리 앞';
  if (!f.sport) return '운동 종목을 골라 주세요.';
  if (f.title.trim().length < 2) return '모임 제목을 2자 이상 적어 주세요.';
  if (!f.date || !f.start || !f.end) return '날짜와 시작·종료 시간을 입력해 주세요.';
  if (toMin(f.end) <= toMin(f.start)) return '종료 시간은 시작 시간보다 늦어야 해요.';
  if (dateTime(f.date, f.start) <= now) return '시작 시간은 지금 이후여야 해요.';
  if (f.max < CAPACITY.min || f.max > CAPACITY.max) return `최대 인원은 ${CAPACITY.min}~${CAPACITY.max}명이에요.`;
  if (f.id) {
    const g = groups.find((x) => x.id === f.id);
    if (!g) return '존재하지 않는 모임이에요.';
    if (g.hostId !== uid) return '모임을 만든 사람만 수정할 수 있어요.';
    const count = joined(g).length;
    if (f.max < count) return `최대 인원을 현재 참여 인원(${count}명)보다 적게 줄일 수 없어요.`;
  }
  return '';
}

// 실패하면 { warn }, 성공하면 { groups, id, msg }
export function saveGroup(groups, f, uid, now, random) {
  const warn = validateForm(f, groups, uid, now);
  if (warn) return { warn };
  const at = now.toISOString();
  const priv = f.visibility === 'PRIVATE';
  const fields = {
    place: f.place, sport: f.sport, title: f.title.trim(), desc: f.desc.trim(),
    date: f.date, start: f.start, end: f.end, max: f.max, visibility: f.visibility,
  };
  const privateMsg = (code) => `초대 전용 모임이에요 · 참여 코드 ${code} 를 단톡방에 공유하세요`;
  if (f.id) {
    const g = groups.find((x) => x.id === f.id);
    const code = priv ? g.code || genCode(groups, random) : '';
    return {
      groups: replace(groups, { ...g, ...fields, code, updatedAt: at }),
      id: f.id,
      msg: priv ? privateMsg(code) : '모임을 수정했어요',
    };
  }
  const id = `g${now.getTime()}`;
  const code = priv ? genCode(groups, random) : '';
  const group = { id, hostId: uid, ...fields, code, createdAt: at, cancelledAt: null, members: [member(uid, 'HOST', at)] };
  return { groups: [...groups, group], id, msg: priv ? privateMsg(code) : '모임을 만들었어요 · 나도 참여 인원 1명으로 들어가요' };
}

/* ───────── 목록 ───────── */
export const EMPTY_FILTER = { q: '', sport: '', region: '', date: 'all', openOnly: false };
export const DATE_OPTIONS = [['all', '전체 날짜'], ['today', '오늘'], ['tomorrow', '내일'], ['week', '7일 안'], ['weekend', '이번 주말']];
export const SEGMENTS = [['all', '전체 모임'], ['mine', '내가 만든'], ['joined', '참여 중'], ['past', '지난 모임']];

function inDateRange(date, range, now) {
  if (range === 'all') return true;
  const diff = dayDiff(date, now);
  if (range === 'today') return diff === 0;
  if (range === 'tomorrow') return diff === 1;
  if (range === 'week') return diff >= 0 && diff <= 6;
  const dow = parseDate(date).getDay();
  return (dow === 0 || dow === 6) && diff >= 0 && diff <= 7;
}

// 필터를 걸기 전 단계: 필터 선택지(종목·지역)도 이 목록에서 뽑는다
export function segmentGroups(groups, seg, uid, now) {
  if (seg === 'past') return groups.filter((g) => statusOf(g, now) === 'COMPLETED' && isParticipant(g, uid));
  return groups.filter((g) => visibleTo(g, uid, now) && !isOver(g, now) && (
    seg === 'mine' ? g.hostId === uid : seg === 'joined' ? isIn(g, uid) && g.hostId !== uid : true
  ));
}

export function filterGroups(list, f, sportName, now, { newestFirst = false } = {}) {
  const q = f.q.trim().toLowerCase();
  return list.filter((g) => {
    if (f.sport && g.sport !== f.sport) return false;
    if (f.region && g.place.municipality !== f.region) return false;
    if (f.openOnly && statusOf(g, now) !== 'RECRUITING') return false;
    if (!inDateRange(g.date, f.date, now)) return false;
    return !q || `${g.title} ${g.place.name} ${g.place.municipality} ${sportName(g.sport)}`.toLowerCase().includes(q);
  }).sort((a, b) => (newestFirst ? -1 : 1) * (dateTime(a.date, a.start) - dateTime(b.date, b.start)));
}

// 모임 장소로 고를 수 있는 곳: 추천 목록의 장소×종목 한 줄을 장소 하나로 묶는다
export function placeOptions(items, sport, query) {
  const q = query.trim().toLowerCase();
  const byPlace = new Map();
  for (const it of items) {
    if (it.kind === 'ROUTE') continue; // 코스 ID와 시설 ID를 섞지 않는다
    if (!byPlace.has(it.place_id)) {
      byPlace.set(it.place_id, {
        place_id: it.place_id, name: it.name, municipality: it.municipality, address: it.address, sports: [],
      });
    }
    const sports = byPlace.get(it.place_id).sports;
    if (!sports.some((s) => s.code === it.sport_code)) sports.push({ code: it.sport_code, name: it.sport_name });
  }
  return [...byPlace.values()].filter((p) => (
    (!sport || p.sports.some((s) => s.code === sport))
    && (!q || `${p.name} ${p.municipality} ${p.address || ''}`.toLowerCase().includes(q))
  ));
}

// 홈과 시설 상세에는 공개 모임만 표시한다. 초대 전용은 내 모임·코드로 접근한다.
export function publicGroups(groups, now, { placeId = '', recruitingOnly = false, limit = Infinity } = {}) {
  return groups.filter((g) => g.visibility === 'PUBLIC' && !isOver(g, now)
    && (!placeId || g.place.place_id === placeId)
    && (!recruitingOnly || statusOf(g, now) === 'RECRUITING'))
    .sort((a, b) => dateTime(a.date, a.start) - dateTime(b.date, b.start)).slice(0, limit);
}

// 시설 상세에서 만들기를 시작할 때 실제 시설 ID와 가능한 종목을 이어 준다.
export function formAtPlace(items, placeId, sport, now) {
  const form = newForm(now);
  const p = placeOptions(items, '', '').find((entry) => entry.place_id === placeId);
  if (!p) return form;
  const { place_id, name, municipality, address, sports } = p;
  return { ...form, place: { place_id, name, municipality, address },
    sport: sports.some((s) => s.code === sport) ? sport : sports.length === 1 ? sports[0].code : '' };
}

/* ───────── 지도에서 고른 모임 위치 ───────── */
// 시설 대신 지도에서 직접 찍은 위치는 place_id 가 없고 lat·lng·이름만 있다.
export const MEET_NAME_MAX = 50;

// 두 좌표 사이 직선거리(m)
export function distanceM(a, b) {
  const R = 6371000, p = Math.PI / 180;
  const dLat = (b.lat - a.lat) * p, dLng = (b.lng - a.lng) * p;
  const x = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * p) * Math.cos(b.lat * p) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(x));
}

export const fmtM = (m) => (m >= 1000 ? `${(m / 1000).toFixed(1)}km` : `${Math.round(m)}m`);

// 지도에서 찍은 지점과 가장 가까운 시설 { place, meters }. 이름 추천과 지역(시군) 표시에 쓴다.
export function nearestPlace(items, point) {
  let best = null;
  for (const it of items) {
    if (it.kind === 'ROUTE' || !Number.isFinite(it.lat) || !Number.isFinite(it.lng)) continue;
    const meters = distanceM(point, it);
    if (!best || meters < best.meters) best = { place: it, meters };
  }
  return best;
}

// 지도 클릭 지점을 모임 장소 형태로 바꾼다. 1km 안에 시설이 있으면 "○○ 근처"를 이름으로 추천한다.
export function meetPlace(items, point, name = '') {
  const near = nearestPlace(items, point);
  const suggested = near && near.meters <= 1000 ? `${near.place.name} 근처`.slice(0, MEET_NAME_MAX) : '';
  return {
    place_id: '', custom: true, lat: point.lat, lng: point.lng,
    name: name || suggested, municipality: near ? near.place.municipality : '', address: '',
    near: near ? { name: near.place.name, meters: Math.round(near.meters) } : null,
  };
}
