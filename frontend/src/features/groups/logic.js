// 운동 모임 규칙. React와 상관없는 순수 함수만 둔다 (logic.test.js 로 검사).
// 바꾸는 함수는 원본을 고치지 않고 새 목록을 돌려준다: { groups, msg } 또는 실패 시 { msg }.

export const CAPACITY = { min: 2, max: 30 };
export const CODE_LENGTH = 6;
export const CODE_MAX_TRIES = 5;
export const CODE_LOCK_MS = 60000;
// 종료시간 생략 시 실제 종료 상태를 계산하는 기본 길이. 이력 이동은 시작 시각이다.
export const ENDS_AFTER_HOURS = 12;
export const TITLE_MAX = 40;

// [화면 문구, 글자색, 배경색]
export const STATUS = {
  RECRUITING: ['모집 중', '#009b95', '#e3f4f0'],
  FULL: ['모집 완료', '#7c8691', '#f2f4f6'], // 빨간색은 '1자리 남음'(LAST_SEAT)에만 쓰므로 마감은 회색
  IN_PROGRESS: ['진행 중', '#4b3a86', '#ece8f5'],
  COMPLETED: ['종료', '#7b9389', '#eef8f5'],
  CANCELLED: ['취소됨', '#7b9389', '#eef8f5'],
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
// 시작 시각과 자동으로 끝나는 시각(시작 + 12시간). 날짜까지 같이 계산하므로 자정을 넘겨도 맞다.
export const startsAt = (g) => g.startsAt ? new Date(g.startsAt) : dateTime(g.date, g.start);
export const endsAt = (g) => g.endsAt ? new Date(g.endsAt) : new Date(startsAt(g).getTime() + ENDS_AFTER_HOURS * 36e5);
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
// 모집 마감 임박: 모집 중이고 남은 자리가 딱 1명일 때만 빨간 글자로 알린다
export const LAST_SEAT = ['1자리 남음', '#ff3344'];
export const isLastSeat = (count, max) => Number.isFinite(max) && max - count === 1;
export const isIn = (g, uid) => g.members.some((m) => m.userId === uid && m.status === 'JOINED');
// 시작 시점까지 참여를 유지한 회원과 모임장만 지난 모임을 조회한다.
export const isParticipant = (g, uid) => !!uid && (g.hostId === uid || isIn(g, uid));
// 끝난 모임: 모임장이 '모임 끝내기'를 눌렀거나(endedAt, 서버는 status COMPLETED) 시작하고 12시간이 지남
export const hasEnded = (g, now) => g.status === 'COMPLETED' || !!g.endedAt || endsAt(g) <= now;
export const hasStarted = (g, now) => startsAt(g) <= now;
export const isHistory = (g, now) => !!g.inHistory || hasStarted(g, now) || hasEnded(g, now);
export const visibleTo = (g, uid, now = new Date()) => (
  isHistory(g, now) ? isParticipant(g, uid) : g.visibility !== 'PRIVATE' || isParticipant(g, uid)
);

// Re-render at the next start/end boundary rather than waiting for a poll.
export function groupRefreshDelay(groups, now = new Date()) {
  const future = groups.flatMap((g) => [+startsAt(g), +endsAt(g)]).filter((at) => Number.isFinite(at) && at > +now);
  return future.length ? Math.min(60000, Math.max(1, Math.min(...future) - +now + 1)) : 60000;
}

// 모집 완료·진행 중·종료는 저장하지 않고 인원과 시각으로 그때그때 계산한다
export function statusOf(g, now) {
  if (g.cancelledAt) return 'CANCELLED';
  if (hasEnded(g, now)) return 'COMPLETED';
  if (hasStarted(g, now)) return 'IN_PROGRESS';
  if (joined(g).length >= g.max) return 'FULL';
  return 'RECRUITING';
}
export const isOver = (g, now) => ['COMPLETED', 'CANCELLED'].includes(statusOf(g, now));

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
  if (!g) return { msg: '존재하지 않는 번개 모임이에요' };
  if (g.cancelledAt) return { msg: '취소된 번개 모임이에요' };
  if (dateTime(g.date, g.start) <= now) return { msg: '이미 시작했거나 끝난 번개 모임이에요' };
  if (isIn(g, uid)) return { msg: '이미 참여한 번개 모임이에요' };
  if (g.visibility === 'PRIVATE' && normCode(code) !== g.code) return { msg: '초대 전용 번개 모임이에요 · 참여 코드가 필요해요' };
  const count = joined(g).length;
  if (count >= g.max) return { msg: '정원이 가득 찼어요' };
  const at = now.toISOString();
  const left = g.members.some((m) => m.userId === uid);
  const members = left
    ? g.members.map((m) => (m.userId === uid ? { ...m, status: 'JOINED', joinedAt: at, leftAt: null } : m))
    : [...g.members, member(uid, 'MEMBER', at)];
  return {
    groups: replace(groups, { ...g, members }),
    msg: count + 1 >= g.max ? '참여했어요 · 정원이 다 차서 모집 완료됐어요' : '번개 모임에 참여했어요',
  };
}

export function leaveGroup(groups, id, uid, now) {
  const g = groups.find((x) => x.id === id);
  if (!g) return { msg: '존재하지 않는 번개 모임이에요' };
  if (dateTime(g.date, g.start) <= now) return { msg: '시작한 번개 모임은 참여를 취소할 수 없어요' };
  if (!isIn(g, uid)) return { msg: '참여 중인 번개 모임이 아니에요' };
  if (g.hostId === uid) return { msg: '번개 모임을 만든 사람은 참여 취소 대신 번개 모임 취소를 해야 해요' };
  const members = g.members.map((m) => (m.userId === uid ? { ...m, status: 'LEFT', leftAt: now.toISOString() } : m));
  return { groups: replace(groups, { ...g, members }), msg: '참여를 취소했어요' };
}

export function cancelGroup(groups, id, uid, now) {
  const g = groups.find((x) => x.id === id);
  if (!g) return { msg: '존재하지 않는 번개 모임이에요' };
  if (g.hostId !== uid) return { msg: '번개 모임을 만든 사람만 취소할 수 있어요' };
  if (g.cancelledAt) return { msg: '이미 취소된 번개 모임이에요' };
  return { groups: replace(groups, { ...g, cancelledAt: now.toISOString() }), msg: '번개 모임을 취소했어요 · 참여자 기록은 남아요' };
}

// 모임장이 시작 이후 모임을 바로 끝낸다. 끝난 모임은 '지난 번개 모임'으로 옮겨진다.
export function endGroup(groups, id, uid, now) {
  const g = groups.find((x) => x.id === id);
  if (!g) return { msg: '존재하지 않는 번개 모임이에요' };
  if (g.hostId !== uid) return { msg: '번개 모임을 만든 사람만 끝낼 수 있어요' };
  if (g.cancelledAt) return { msg: '취소된 번개 모임이에요' };
  if (!hasStarted(g, now)) return { msg: '시작 시간 이후에 끝낼 수 있어요' };
  if (hasEnded(g, now)) return { msg: '이미 끝난 번개 모임이에요' };
  return { groups: replace(groups, { ...g, endedAt: now.toISOString() }), msg: '번개 모임을 끝냈어요 · 지난 번개 모임에서 다시 볼 수 있어요' };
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
  // titleAuto: 사용자가 제목을 직접 고치기 전까지는 장소·종목·시간으로 제목 초안을 채운다
  return { id: '', place: null, sport, title: '', titleAuto: true, date: ymd(date), start, max: 6, desc: '', visibility: 'PUBLIC' };
}
export function editForm(g) {
  const { id, place, sport, title, date, start, max, desc, visibility } = g;
  return { id, place, sport, title, titleAuto: false, date, start, max, desc: desc || '', visibility };
}

/* ───────── 제목 자동완성 ───────── */
// 시작 시각으로 나눈 때: 새벽(~5시) 아침(~10시) 점심(~13시) 오후(~17시) 저녁
export function partOfDay(time) {
  const h = Math.floor(toMin(time) / 60);
  return h < 6 ? '새벽' : h < 11 ? '아침' : h < 14 ? '점심' : h < 18 ? '오후' : '저녁';
}
// 시설 이름의 괄호 설명은 뺀다: '화산체육관 종합관(배드민턴,농구,탁구)' → '화산체육관 종합관'
export const shortPlace = (name) => String(name || '').replace(/\s*[([].*?[)\]]/g, '').trim();
// 제목에 넣을 장소 이름. 지도에서 고른 지점의 주소("전북특별자치도 전주시 완산구 서신동 756-5")는
// 제목이 길어지니 동·읍·면·길 이름("서신동")만 쓴다. 주소가 아니면 shortPlace 그대로.
export function titlePlace(name) {
  const s = shortPlace(name);
  const tokens = s.split(/\s+/);
  const isAddress = tokens.length >= 3 && /\d/.test(s) && tokens.some((t) => /(시|군|구)$/.test(t));
  if (!isAddress) return s;
  const area = [...tokens].reverse().find((t) => /(동|읍|면|리|가|로|길)$/.test(t) || /^\D+동\d*가$/.test(t));
  return area || tokens.filter((t) => !/\d/.test(t)).pop() || s;
}
// 예: "토요일 저녁 덕진공원 풋살". 아직 고르지 않은 것은 빼고 만든다.
export function suggestTitle(f, sportName = (c) => c) {
  const parts = [];
  if (f.date) parts.push(`${'일월화수목금토'[parseDate(f.date).getDay()]}요일`);
  if (f.start) parts.push(partOfDay(f.start));
  if (f.place?.name) parts.push(titlePlace(f.place.name));
  if (f.sport) parts.push(sportName(f.sport));
  return parts.join(' ').slice(0, TITLE_MAX).trim();
}

export function validateForm(f, groups, uid, now) {
  if (!f.place) return '운동 장소를 골라 주세요.';
  if (f.place.custom && !Number.isFinite(f.place.lat)) return '지도에서 번개 모임 위치를 눌러 주세요.';
  if (f.place.custom && !f.place.name.trim()) return '지도에서 고른 위치의 이름을 적어 주세요. 예: 은파호수 물빛다리 앞';
  if (!f.sport) return '운동 종목을 골라 주세요.';
  if (f.title.trim().length < 2) return '번개 모임 제목을 2자 이상 적어 주세요.';
  if (!f.date || !f.start) return '날짜와 시작 시간을 입력해 주세요.';
  if (dateTime(f.date, f.start) <= now) return '시작 시간은 지금 이후여야 해요.';
  if (f.max < CAPACITY.min || f.max > CAPACITY.max) return `최대 인원은 ${CAPACITY.min}~${CAPACITY.max}명이에요.`;
  if (f.id) {
    const g = groups.find((x) => x.id === f.id);
    if (!g) return '존재하지 않는 번개 모임이에요.';
    if (g.hostId !== uid) return '번개 모임을 만든 사람만 수정할 수 있어요.';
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
    date: f.date, start: f.start, max: f.max, visibility: f.visibility,
  };
  const privateMsg = (code) => `초대 전용 번개 모임이에요 · 참여 코드 ${code} 를 단톡방에 공유하세요`;
  if (f.id) {
    const g = groups.find((x) => x.id === f.id);
    const code = priv ? g.code || genCode(groups, random) : '';
    return {
      groups: replace(groups, { ...g, ...fields, code, updatedAt: at }),
      id: f.id,
      msg: priv ? privateMsg(code) : '번개 모임을 수정했어요',
    };
  }
  const id = `g${now.getTime()}`;
  const code = priv ? genCode(groups, random) : '';
  const group = { id, hostId: uid, ...fields, code, createdAt: at, cancelledAt: null, members: [member(uid, 'HOST', at)] };
  return { groups: [...groups, group], id, msg: priv ? privateMsg(code) : '번개 모임을 만들었어요 · 나도 참여 인원 1명으로 들어가요' };
}

/* ───────── 목록 ───────── */
export const EMPTY_FILTER = { q: '', sport: '', region: '', date: 'all', openOnly: false };
export const DATE_OPTIONS = [['all', '전체 날짜'], ['today', '오늘'], ['tomorrow', '내일'], ['week', '7일 안'], ['weekend', '이번 주말']];
export const SEGMENTS = [['all', '전체 번개 모임'], ['mine', '내가 만든'], ['joined', '참여 중'], ['past', '지난 번개 모임']];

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
  if (seg === 'past') return groups.filter((g) => isHistory(g, now) && statusOf(g, now) !== 'CANCELLED' && isParticipant(g, uid));
  return groups.filter((g) => visibleTo(g, uid, now) && !isHistory(g, now) && !isOver(g, now) && (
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
  return groups.filter((g) => g.visibility === 'PUBLIC' && !isHistory(g, now) && !isOver(g, now)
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

// 지도 클릭 지점을 모임 장소 형태로 바꾼다. 저장 이름·주소가 있으면 그대로 쓰고, 없으면 1km 안 시설의 "○○ 근처"를 추천한다.
export function meetPlace(items, point, name = '') {
  const near = nearestPlace(items, point);
  const suggested = near && near.meters <= 1000 ? `${near.place.name} 근처`.slice(0, MEET_NAME_MAX) : '';
  const initialName = String(name || '').trim().slice(0, MEET_NAME_MAX);
  return {
    place_id: '', custom: true, lat: point.lat, lng: point.lng,
    name: initialName || suggested, municipality: near ? near.place.municipality : '', address: '',
    near: near ? { name: near.place.name, meters: Math.round(near.meters) } : null,
  };
}

/* ───────── 프로필: 내 모임 ───────── */
// 참여 중: 내가 만들었거나 참여 중이고 아직 시작하지 않은 모임, 가까운 순
export function myActiveGroups(groups, uid, now) {
  return groups.filter((g) => isParticipant(g, uid) && !isHistory(g, now) && !isOver(g, now)).sort((a, b) => startsAt(a) - startsAt(b));
}
// 참여했던: '지난 모임'과 같은 기준(시작 시점의 참여자 또는 모임장), 최근 순
export function myPastGroups(groups, uid, now) {
  return segmentGroups(groups, 'past', uid, now).sort((a, b) => startsAt(b) - startsAt(a));
}
