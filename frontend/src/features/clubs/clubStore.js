// 정기 모임 API 클라이언트 + 로컬 체험 저장소(Oracle 미연결/둘러보기 모드 지원) + 상태 훅.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { api } from '../../lib/api.js';
import useBackClose from '../../lib/useBackClose.js';
import { SPORT_LABELS_FALLBACK } from './sportGroups.js';
import { rememberApplied } from '../profile/myStatus.js';

const STORAGE_KEY = 'flo.clubs.local.v1';

// 참여 코드 창(CodeSheet)이 번개 모임에서 못 찾은 코드를 정기 모임에서 찾을 때 쓰는 연결점.
// 지금 화면에 떠 있는 정기 모임 훅이 자기 lookup 함수를 여기에 걸어 둔다.
let clubCodeLookup = null;
export function lookupClubCode(code) {
  if (!clubCodeLookup) return Promise.resolve(null);
  return clubCodeLookup(code);
}

function futureYmd(daysAhead) {
  const d = new Date(Date.now() + daysAhead * 86400000);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function seedClubs() {
  return [
    {
      id: 'CLUB_SEED_RUN',
      coverImage: '/photos/clubs/club-seed-run.jpg',
      hostId: 'seed_u1',
      sport: 'RUNNING',
      title: '전주 덕진공원 저녁 러닝 크루',
      desc: '퇴근 후 덕진공원 호수 둘레길을 각자 페이스에 맞춰 5km씩 함께 뛰는 정기 러닝 모임입니다. 초보자도 부담 없이 걸으며 시작할 수 있어요!',
      regionName: '전주시 덕진구',
      radiusKm: 5,
      homePlaceId: '',
      homePlaceName: '덕진공원 연화정 앞',
      homeSpot: { lat: 35.8476, lng: 127.1219, name: '덕진공원 연화정 앞' },
      scheduleText: '매주 화·목 오후 7:30',
      ageLabel: '20~30대',
      ageMin: 20,
      ageMax: 39,
      genderLimit: 'ALL',
      strictCondition: false,
      joinMode: 'DIRECT',
      joinQuestion: '',
      maxMembers: 40,
      memberCount: 18,
      recruitingSessions: 2,
      status: 'ACTIVE',
      visibility: 'PUBLIC',
      code: '',
      myStatus: null,
      members: [
        { userId: 'seed_u1', role: 'HOST', status: 'JOINED', bio: '덕진구 5년차 러너입니다', joinedAt: '2026-11-01T10:00:00' },
        { userId: 'seed_u2', role: 'MEMBER', status: 'JOINED', bio: '하프 마라톤 준비 중이에요', joinedAt: '2026-11-03T18:00:00' },
        { userId: 'seed_u3', role: 'MEMBER', status: 'JOINED', bio: '초보인데 꾸준히 나와볼게요!', joinedAt: '2026-11-08T20:00:00' },
      ],
      pendingMembers: [],
      sessions: [
        {
          id: 'CS_RUN_1',
          clubId: 'CLUB_SEED_RUN',
          hostId: 'seed_u1',
          placeId: '',
          meet: { lat: 35.8476, lng: 127.1219, name: '덕진공원 연화정 앞' },
          sport: 'RUNNING',
          title: '화요 정기 5km 가볍게 러닝',
          desc: '스트레칭 10분 후 6분 30초 페이스 조와 7분 30초 페이스 조로 나눠 뛰어요.',
          sessionType: 'REGULAR',
          membersOnly: false,
          masked: false,
          date: futureYmd(2),
          start: '19:30',
          max: 15,
          memberCount: 9,
          joinedByMe: false,
          status: 'RECRUITING',
        },
        {
          id: 'CS_RUN_2',
          clubId: 'CLUB_SEED_RUN',
          hostId: 'seed_u2',
          placeId: '',
          meet: { lat: 35.8476, lng: 127.1219, name: '덕진공원 연화정 앞' },
          sport: 'RUNNING',
          title: '주말 아침 전주천 7km 번개런',
          desc: '러닝 후 근처 카페에서 가볍게 커피 한 잔 해요.',
          sessionType: 'LIGHTNING',
          membersOnly: false,
          masked: false,
          date: futureYmd(5),
          start: '08:00',
          max: 10,
          memberCount: 6,
          joinedByMe: false,
          status: 'RECRUITING',
        },
      ],
      createdAt: '2026-11-01T10:00:00',
    },
    {
      id: 'CLUB_SEED_MINTON',
      coverImage: '/photos/clubs/club-seed-minton.jpg',
      hostId: 'seed_u4',
      sport: 'BADMINTON',
      title: '군산 초보 배드민턴(수송·나운)',
      desc: '클럽 가입비·월회비가 부담스러운 분들을 위한 자유 배드민턴 모임입니다. 매주 수요일 정기모임과 수시 코트 번개를 운영해요.',
      regionName: '군산시',
      radiusKm: 5,
      homePlaceId: '',
      homePlaceName: '군산 실내배드민턴장',
      homeSpot: { lat: 35.9635, lng: 126.7165, name: '군산 실내배드민턴장' },
      scheduleText: '매주 수요일 오후 7:00',
      ageLabel: '누구나',
      ageMin: null,
      ageMax: null,
      genderLimit: 'ALL',
      strictCondition: false,
      joinMode: 'APPROVAL',
      joinQuestion: '배드민턴 구력과 주로 참여 가능한 요일을 알려주세요!',
      maxMembers: 50,
      memberCount: 32,
      recruitingSessions: 1,
      status: 'ACTIVE',
      visibility: 'PUBLIC',
      code: '',
      myStatus: null,
      members: [
        { userId: 'seed_u4', role: 'HOST', status: 'JOINED', bio: '수송동 배드민턴 모임장', joinedAt: '2026-10-20T09:00:00' },
        { userId: 'seed_u5', role: 'MANAGER', status: 'JOINED', bio: '코트 예약 담당 운영진', joinedAt: '2026-10-22T14:00:00' },
      ],
      pendingMembers: [],
      sessions: [
        {
          id: 'CS_MIN_1',
          clubId: 'CLUB_SEED_MINTON',
          hostId: 'seed_u4',
          placeId: '',
          meet: { lat: 35.9635, lng: 126.7165, name: '군산 실내배드민턴장' },
          sport: 'BADMINTON',
          title: '수요 정기 배드민턴 (코트 3면)',
          desc: '셔틀콕 공동구매 분담금 6천원, 실내 운동화 필수입니다.',
          sessionType: 'REGULAR',
          membersOnly: true,
          masked: false,
          date: futureYmd(3),
          start: '19:00',
          max: 12,
          memberCount: 11,
          joinedByMe: false,
          status: 'RECRUITING',
        },
      ],
      createdAt: '2026-10-20T09:00:00',
    },
    {
      id: 'CLUB_SEED_FUTSAL',
      coverImage: '/photos/clubs/club-seed-futsal.jpg',
      hostId: 'seed_u6',
      sport: 'FUTSAL',
      title: '익산 주말 매너 풋살단',
      desc: '승부욕보다 매너와 안전을 우선으로 하는 20~30대 정기 풋살 모임입니다. 매주 토요일 오전 6:6 자체전을 진행합니다.',
      regionName: '익산시',
      radiusKm: 10,
      homePlaceId: '',
      homePlaceName: '익산 중앙체육공원 풋살장',
      homeSpot: { lat: 35.9562, lng: 126.9733, name: '익산 중앙체육공원 풋살장' },
      scheduleText: '매주 토요일 오전 9:00',
      ageLabel: '20~30대',
      ageMin: 20,
      ageMax: 39,
      genderLimit: 'ALL',
      strictCondition: true,
      joinMode: 'APPROVAL',
      joinQuestion: '선호 포지션과 최근 풋살 경험을 간단히 적어 주세요.',
      maxMembers: 24,
      memberCount: 16,
      recruitingSessions: 1,
      status: 'ACTIVE',
      visibility: 'PUBLIC',
      code: '',
      myStatus: null,
      members: [
        { userId: 'seed_u6', role: 'HOST', status: 'JOINED', bio: '매너 풋살 지향합니다', joinedAt: '2026-10-25T11:00:00' },
      ],
      pendingMembers: [],
      sessions: [
        {
          id: 'CS_FUT_1',
          clubId: 'CLUB_SEED_FUTSAL',
          hostId: 'seed_u6',
          placeId: '',
          meet: { lat: 35.9562, lng: 126.9733, name: '익산 중앙체육공원 풋살장' },
          sport: 'FUTSAL',
          title: '토요 정기 6:6 자체전 (2시간)',
          desc: '조끼·공 구비되어 있습니다. 풋살화와 물만 챙겨 오세요.',
          sessionType: 'REGULAR',
          membersOnly: false,
          masked: false,
          date: futureYmd(4),
          start: '09:00',
          max: 12,
          memberCount: 10,
          joinedByMe: false,
          status: 'RECRUITING',
        },
      ],
      createdAt: '2026-10-25T11:00:00',
    },
    {
      id: 'CLUB_SEED_TENNIS',
      coverImage: '/photos/clubs/club-seed-tennis.jpg',
      hostId: 'seed_u7',
      sport: 'TENNIS',
      title: '완주·혁신도시 모닝 테니스',
      desc: '출근 전 또는 주말 오전에 랠리와 복식 게임을 즐기는 테니스 모임입니다. 테린이(구력 6개월 이상) 대환영!',
      regionName: '완주군',
      radiusKm: 10,
      homePlaceId: '',
      homePlaceName: '전북혁신도시 기지제 인근 코트',
      homeSpot: { lat: 35.8339, lng: 127.0642, name: '전북혁신도시 기지제 인근 코트' },
      scheduleText: '매주 일요일 오전 8:00',
      ageLabel: '누구나',
      ageMin: null,
      ageMax: null,
      genderLimit: 'ALL',
      strictCondition: false,
      joinMode: 'DIRECT',
      joinQuestion: '',
      maxMembers: 20,
      memberCount: 11,
      recruitingSessions: 1,
      status: 'ACTIVE',
      visibility: 'PUBLIC',
      code: '',
      myStatus: null,
      members: [
        { userId: 'seed_u7', role: 'HOST', status: 'JOINED', bio: '혁신도시 거주 3년차', joinedAt: '2026-11-05T08:00:00' },
      ],
      pendingMembers: [],
      sessions: [
        {
          id: 'CS_TEN_1',
          clubId: 'CLUB_SEED_TENNIS',
          hostId: 'seed_u7',
          placeId: '',
          meet: { lat: 35.8339, lng: 127.0642, name: '전북혁신도시 기지제 인근 코트' },
          sport: 'TENNIS',
          title: '일요 모닝 랠리 & 복식 게임',
          desc: '신구 1캔씩 준비합니다. 주차장 넓어요.',
          sessionType: 'REGULAR',
          membersOnly: false,
          masked: false,
          date: futureYmd(6),
          start: '08:00',
          max: 8,
          memberCount: 5,
          joinedByMe: false,
          status: 'RECRUITING',
        },
      ],
      createdAt: '2026-11-05T08:00:00',
    },
  ];
}

const SEED_PROFILES = {
  seed_u1: { id: 'seed_u1', nickname: '덕진러너', color: '#009b95' },
  seed_u2: { id: 'seed_u2', nickname: '전주페이스', color: '#2b7a78' },
  seed_u3: { id: 'seed_u3', nickname: '달려라지민', color: '#1c658c' },
  seed_u4: { id: 'seed_u4', nickname: '수송스매시', color: '#007a75' },
  seed_u5: { id: 'seed_u5', nickname: '군산민턴지기', color: '#398ab9' },
  seed_u6: { id: 'seed_u6', nickname: '익산캡틴', color: '#009b95' },
  seed_u7: { id: 'seed_u7', nickname: '혁신테니스', color: '#2b7a78' },
};

const HAS_KOREAN = /[가-힣]/;

// 정기 일정 참여/취소 API 오류(특히 409)를 사용자용 한국어 문구로 바꾼다.
export function sessionActionError(err, leaving) {
  const msg = String(err?.message || '');
  if (err?.status === 409) {
    if (leaving) {
      if (msg.includes('모임장') || /host/i.test(msg)) return '내가 연 일정은 참여 취소할 수 없어요.';
      if (msg.includes('취소') || /cancel/i.test(msg)) return '이미 취소된 일정이에요.';
      if (msg.includes('시작') || /start/i.test(msg)) return '이미 시작한 일정은 참여를 취소할 수 없어요.';
      if (msg.includes('참여 중') || /not.*join/i.test(msg)) return '이미 참여가 취소된 일정이에요.';
      return '지금은 일정 참여를 취소할 수 없어요. 새로고침 후 다시 확인해 주세요.';
    }
    if (msg.includes('정원') || msg.includes('가득') || /full/i.test(msg)) return '정원이 가득 찼어요.';
    if (msg.includes('이미 참여') || /already/i.test(msg)) return '이미 참여 중인 일정이에요.';
    if (msg.includes('취소') || /cancel/i.test(msg)) return '취소된 일정에는 참여할 수 없어요.';
    if (msg.includes('시작') || /start/i.test(msg)) return '이미 시작한 일정에는 참여할 수 없어요.';
    return '지금은 이 일정에 참여할 수 없어요. 새로고침 후 다시 확인해 주세요.';
  }
  return HAS_KOREAN.test(msg) ? msg : '일정 참여 상태를 변경하지 못했어요.';
}

async function reqJson(url, opts = {}) {
  const headers = { ...(opts.headers || {}) };
  if (opts.body && !headers['Content-Type']) headers['Content-Type'] = 'application/json';
  const res = await fetch(url, { credentials: 'same-origin', ...opts, headers });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(data?.error?.message || data?.detail || '요청을 처리하지 못했어요.');
    err.status = res.status;
    throw err;
  }
  return data;
}

export async function requestAiClubDraft(payload) {
  try {
    const data = await reqJson('/api/clubs/ai-draft', { method: 'POST', body: JSON.stringify(payload) });
    return data;
  } catch {
    // 오프라인/서버 미응답 시 클라이언트 폴백 초안
    const sport = payload.sportName || '운동';
    const region = payload.regionName || '전북';
    const title = payload.title || `${region} ${sport} 정기 모임`;
    const draft = [
      `안녕하세요! ${region}에서 함께하는 '${title}'입니다.`,
      '',
      `🏃 주요 활동`,
      `- 초보자부터 경험자까지 편하게 ${sport}을 즐기며 꾸준히 운동해요.`,
      payload.keywords ? `- ${payload.keywords}` : '',
      '',
      `📍 일정 및 장소`,
      `- ${payload.scheduleText || '정기 일정과 모임 내 번개 일정을 수시로 열어 참여해요.'}`,
      payload.homePlaceName ? `- 자주 모이는 곳: ${payload.homePlaceName}` : `- 활동 지역: ${region} 인근`,
      '',
      `🤝 참여 안내`,
      `- ${payload.ageLabel || '누구나'} 환영합니다. 부담 없이 함께해요!`,
    ]
      .filter((line, i, arr) => line !== '' || (i > 0 && arr[i - 1] !== ''))
      .join('\n')
      .slice(0, 500);
    return { draft, source: 'smart' };
  }
}

function readLocalClubs() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      // 예전에 저장된 시연용 모임에는 대표 사진이 없으니 기본 사진을 채운다
      const covers = new Map(seedClubs().map((c) => [c.id, c.coverImage]));
      return JSON.parse(raw).map((c) => (!c.coverImage && covers.get(c.id) ? { ...c, coverImage: covers.get(c.id) } : c));
    }
  } catch { /* ignore */ }
  const initial = seedClubs();
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(initial)); } catch { /* ignore */ }
  return initial;
}

function writeLocalClubs(list) {
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(list)); } catch { /* ignore */ }
}

export default function useClubManager({ currentUser, local = false, toast, refreshGroups }) {
  const me = currentUser?.id || '';
  const [clubs, setClubs] = useState([]);
  const [profiles, setProfiles] = useState(SEED_PROFILES);
  const [loading, setLoading] = useState(false);
  const [usingLocal, setUsingLocal] = useState(local);
  const [openClubId, setOpenClubId] = useState(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [createPreset, setCreatePreset] = useState(null);
  const [busy, setBusy] = useState(false);
  // 서버 상세(GET /api/clubs/{id}) 캐시: 목록 API는 일정(sessions)을 빼고 주므로 상세에서 받아 합친다
  const [details, setDetails] = useState({});
  // 초대 코드로 찾은 모임의 코드 (초대 전용 모임 상세 조회·가입 때 함께 보낸다)
  const clubCodes = useRef({});
  const loadedRef = useRef(false);

  const profileOf = useCallback(
    (uid) => {
      if (currentUser && uid === currentUser.id) {
        return { name: currentUser.nickname || '나', color: '#009b95' };
      }
      const p = profiles[uid];
      return p ? { name: p.nickname || p.name || '회원', color: p.color || '#009b95' } : { name: '이웃 회원', color: '#5b6470' };
    },
    [currentUser, profiles],
  );

  const mergeProfiles = useCallback((list) => {
    if (!list) return;
    setProfiles((prev) => {
      const next = { ...prev };
      for (const p of list) next[p.id] = p;
      return next;
    });
  }, []);

  const rememberDetail = useCallback((club, list) => {
    if (!club) return;
    setDetails((prev) => ({ ...prev, [club.id]: club }));
    mergeProfiles(list);
  }, [mergeProfiles]);

  // 서버 모드에서 모임 상세(일정 포함)를 받아 온다
  const loadDetail = useCallback(async (clubId) => {
    const code = clubCodes.current[clubId] || '';
    const data = await reqJson(`/api/clubs/${encodeURIComponent(clubId)}${code ? `?code=${encodeURIComponent(code)}` : ''}`);
    rememberDetail(data.club, data.profiles);
    return data.club;
  }, [rememberDetail]);

  const refresh = useCallback(async () => {
    setLoading(true);
    try {
      if (local || !currentUser) {
        setUsingLocal(true);
        setClubs(readLocalClubs());
        return;
      }
      const data = await reqJson('/api/clubs');
      setUsingLocal(false);
      setClubs(data.clubs || []);
      mergeProfiles(data.profiles);
    } catch (err) {
      // Oracle DB 미연결(503) 시에도 정기 모임 체험 데이터로 매끄럽게 동작
      if (err.status === 503 || err.status === 401 || !err.status) {
        setUsingLocal(true);
        setClubs(readLocalClubs());
      } else {
        toast?.(err.message);
      }
    } finally {
      setLoading(false);
    }
  }, [currentUser, local, mergeProfiles, toast]);

  useEffect(() => {
    refresh();
  }, [refresh]);

  // 모임 상세를 열 때와 목록을 새로 받은 뒤(가입·일정 등록 등)에 열린 모임의 상세를 다시 받는다
  useEffect(() => {
    if (usingLocal || !openClubId) return;
    loadDetail(openClubId).catch((err) => {
      // 탈퇴·삭제 등으로 더 볼 수 없게 된 모임은 캐시를 지운다
      if (err.status === 403 || err.status === 404) {
        setDetails(({ [openClubId]: _gone, ...rest }) => rest);
      } else toast?.(err.message);
    });
  }, [clubs, loadDetail, openClubId, toast, usingLocal]);

  // 참여 코드로 정기 모임 찾기: 찾으면 그 모임 상세를 열고 모임을 돌려준다
  const lookupByCode = useCallback(async (code) => {
    if (usingLocal) {
      const found = readLocalClubs().find((c) => c.code && c.code === code && c.status !== 'CLOSED');
      if (!found) return null;
      setClubs(readLocalClubs());
      setOpenClubId(found.id);
      return found;
    }
    const data = await reqJson('/api/clubs/lookup', { method: 'POST', body: JSON.stringify({ code }) });
    clubCodes.current[data.club.id] = code;
    rememberDetail(data.club, data.profiles);
    setOpenClubId(data.club.id);
    return data.club;
  }, [rememberDetail, usingLocal]);

  useEffect(() => {
    clubCodeLookup = lookupByCode;
    return () => { if (clubCodeLookup === lookupByCode) clubCodeLookup = null; };
  }, [lookupByCode]);

  // 공유 딥링크 (?club=CLUB_ID) 자동 열기
  useEffect(() => {
    if (loadedRef.current || !clubs.length) return;
    loadedRef.current = true;
    const params = new URLSearchParams(window.location.search);
    const cid = params.get('club');
    if (cid && clubs.some((c) => c.id === cid)) {
      setOpenClubId(cid);
    } else if (cid && !usingLocal) {
      // 목록에 없는 모임(초대 전용 등)은 상세를 직접 받아 본다. 초대 전용이면 서버가 코드를 요구한다.
      loadDetail(cid).then(() => setOpenClubId(cid)).catch((err) => toast?.(err.message));
    }
  }, [clubs, loadDetail, toast, usingLocal]);

  const mutateLocal = useCallback((updater) => {
    const next = updater(readLocalClubs());
    writeLocalClubs(next);
    setClubs(next);
    return next;
  }, []);

  const createClub = useCallback(
    async (form) => {
      setBusy(true);
      try {
        if (!usingLocal) {
          const res = await reqJson('/api/clubs', { method: 'POST', body: JSON.stringify(form) });
          await refresh();
          return res.club;
        }
        const id = 'C' + Math.random().toString(36).slice(2, 10).toUpperCase();
        const code = form.visibility === 'PRIVATE' ? String(Math.floor(100000 + Math.random() * 900000)) : '';
        const created = {
          id,
          hostId: me || 'guest',
          sport: form.sport,
          title: form.title.trim(),
          desc: (form.desc || '').trim(),
          coverImage: form.coverImage || '',
          regionName: form.regionName,
          radiusKm: form.radiusKm || 5,
          homePlaceId: form.homePlaceId || '',
          homePlaceName: form.homePlaceName || '',
          homeSpot:
            Number.isFinite(form.homeLat) && Number.isFinite(form.homeLng)
              ? { lat: form.homeLat, lng: form.homeLng, name: form.homePlaceName || form.regionName }
              : null,
          scheduleText: form.scheduleText || '',
          ageLabel: form.ageLabel || '누구나',
          ageMin: form.ageMin ?? null,
          ageMax: form.ageMax ?? null,
          genderLimit: form.genderLimit || 'ALL',
          strictCondition: !!form.strictCondition,
          joinMode: form.joinMode || 'DIRECT',
          joinQuestion: form.joinQuestion || '',
          maxMembers: form.maxMembers === undefined ? 30 : form.maxMembers,
          memberCount: 1,
          recruitingSessions: 0,
          status: 'ACTIVE',
          visibility: form.visibility || 'PUBLIC',
          code,
          myStatus: 'HOST',
          members: [{ userId: me || 'guest', role: 'HOST', status: 'JOINED', bio: '정기 모임을 만들었어요', joinedAt: new Date().toISOString() }],
          pendingMembers: [],
          sessions: [],
          createdAt: new Date().toISOString(),
        };
        mutateLocal((list) => [created, ...list]);
        return created;
      } finally {
        setBusy(false);
      }
    },
    [me, mutateLocal, refresh, usingLocal],
  );

  const updateClub = useCallback(
    async (clubId, patch) => {
      setBusy(true);
      try {
        if (!usingLocal) {
          const res = await reqJson(`/api/clubs/${clubId}`, { method: 'PUT', body: JSON.stringify(patch) });
          await refresh();
          return res.club;
        }
        let updated = null;
        mutateLocal((list) =>
          list.map((c) => {
            if (c.id !== clubId) return c;
            if (patch.maxMembers != null && patch.maxMembers < c.memberCount) {
              throw new Error('현재 멤버 수보다 정원을 줄일 수 없습니다.');
            }
            const code = patch.visibility === 'PRIVATE' ? c.code || String(Math.floor(100000 + Math.random() * 900000)) : '';
            updated = {
              ...c,
              ...patch,
              homeSpot:
                Number.isFinite(patch.homeLat) && Number.isFinite(patch.homeLng)
                  ? { lat: patch.homeLat, lng: patch.homeLng, name: patch.homePlaceName || c.homePlaceName || c.regionName }
                  : c.homeSpot,
              code,
            };
            return updated;
          }),
        );
        return updated;
      } finally {
        setBusy(false);
      }
    },
    [mutateLocal, refresh, usingLocal],
  );

  const joinClub = useCallback(
    async (clubId, body = {}) => {
      setBusy(true);
      try {
        if (!usingLocal) {
          const code = body.code || clubCodes.current[clubId] || '';
          const res = await reqJson(`/api/clubs/${clubId}/join`, { method: 'POST', body: JSON.stringify({ ...body, code }) });
          if (res.joinedStatus === 'PENDING') rememberApplied(me, clubId);
          await refresh();
          toast?.(res.joinedStatus === 'PENDING' ? '가입 신청을 보냈어요' : '정기 모임에 가입했어요!');
          return res.club;
        }
        let nextStatus = 'JOINED';
        mutateLocal((list) =>
          list.map((c) => {
            if (c.id !== clubId) return c;
            if (c.strictCondition) {
              if (c.genderLimit === 'F' && body.gender !== 'F') throw new Error('이 정기 모임은 여성 이웃만 가입할 수 있어요.');
              if (c.genderLimit === 'M' && body.gender !== 'M') throw new Error('이 정기 모임은 남성 이웃만 가입할 수 있어요.');
              if (c.ageMin != null && (!body.age || body.age < c.ageMin)) throw new Error(`이 정기 모임은 ${c.ageLabel} 조건에 맞는 이웃만 가입할 수 있어요.`);
              if (c.ageMax != null && (!body.age || body.age > c.ageMax)) throw new Error(`이 정기 모임은 ${c.ageLabel} 조건에 맞는 이웃만 가입할 수 있어요.`);
            }
            if (c.maxMembers != null && c.memberCount >= c.maxMembers) throw new Error('정기 모임 정원이 가득 찼어요.');
            nextStatus = c.joinMode === 'APPROVAL' ? 'PENDING' : 'JOINED';
            if (nextStatus === 'PENDING' && c.joinQuestion && !(body.answer || '').trim()) {
              throw new Error('가입 질문에 답변을 입력해 주세요.');
            }
            const uid = me || 'guest';
            const entry = {
              userId: uid,
              role: 'MEMBER',
              status: nextStatus,
              answer: (body.answer || '').trim(),
              age: body.age ?? null,
              gender: body.gender || null,
              bio: (body.bio || '').trim(),
              joinedAt: new Date().toISOString(),
            };
            if (nextStatus === 'PENDING') {
              return { ...c, myStatus: 'PENDING', pendingMembers: [...c.pendingMembers.filter((m) => m.userId !== uid), entry] };
            }
            return {
              ...c,
              myStatus: 'JOINED',
              memberCount: c.memberCount + 1,
              members: [...c.members.filter((m) => m.userId !== uid), entry],
            };
          }),
        );
        toast?.(nextStatus === 'PENDING' ? '가입 신청을 보냈어요' : '정기 모임에 가입했어요!');
      } catch (err) {
        toast?.(err.message);
        throw err;
      } finally {
        setBusy(false);
      }
    },
    [me, mutateLocal, refresh, toast, usingLocal],
  );

  const reviewApplicant = useCallback(
    async (clubId, targetUserId, decision) => {
      setBusy(true);
      try {
        if (!usingLocal) {
          await reqJson(`/api/clubs/${clubId}/members/${targetUserId}/review`, {
            method: 'POST',
            body: JSON.stringify({ decision }),
          });
          await refresh();
        } else {
          mutateLocal((list) =>
            list.map((c) => {
              if (c.id !== clubId) return c;
              const target = c.pendingMembers.find((m) => m.userId === targetUserId);
              if (!target) return c;
              const rest = c.pendingMembers.filter((m) => m.userId !== targetUserId);
              if (decision === 'APPROVE') {
                if (c.maxMembers != null && c.memberCount >= c.maxMembers) {
                  throw new Error('정원이 가득 차서 더 이상 승인할 수 없습니다.');
                }
                return {
                  ...c,
                  pendingMembers: rest,
                  memberCount: c.memberCount + 1,
                  members: [...c.members, { ...target, status: 'JOINED', joinedAt: new Date().toISOString() }],
                };
              }
              return { ...c, pendingMembers: rest };
            }),
          );
        }
        toast?.(decision === 'APPROVE' ? '가입을 승인했어요!' : '가입 신청을 거절했어요.');
      } catch (err) {
        toast?.(err.message);
      } finally {
        setBusy(false);
      }
    },
    [mutateLocal, refresh, toast, usingLocal],
  );

  const removeMember = useCallback(
    async (clubId, targetUserId) => {
      const removeFromClubs = (list) => list.map((club) => {
        if (club.id !== clubId) return club;
        const members = club.members.filter((member) => member.userId !== targetUserId);
        return { ...club, members, memberCount: members.length };
      });

      setBusy(true);
      try {
        if (usingLocal) {
          mutateLocal((list) => {
            const club = list.find((item) => item.id === clubId);
            if (!club) throw new Error('존재하지 않는 정기 모임입니다.');
            if (club.hostId !== me) throw new Error('모임장만 멤버를 추방할 수 있어요.');
            if (targetUserId === me) throw new Error('모임장은 자신을 추방할 수 없어요.');
            if (!club.members.some((member) => member.userId === targetUserId && member.role !== 'HOST')) {
              throw new Error('가입된 멤버를 찾을 수 없어요.');
            }
            return removeFromClubs(list);
          });
        } else {
          await reqJson(`/api/clubs/${encodeURIComponent(clubId)}/members/${encodeURIComponent(targetUserId)}`, {
            method: 'DELETE',
          });
          setClubs(removeFromClubs);
        }
      } finally {
        setBusy(false);
      }
    },
    [me, mutateLocal, usingLocal],
  );

  // message: 승인 대기 중 '신청 취소'처럼 다른 안내가 필요할 때
  const leaveClub = useCallback(
    async (clubId, { message = '정기 모임에서 나왔어요.' } = {}) => {
      setBusy(true);
      try {
        if (!usingLocal) {
          await reqJson(`/api/clubs/${clubId}/leave`, { method: 'POST' });
          await refresh();
        } else {
          const uid = me || 'guest';
          mutateLocal((list) =>
            list.map((c) => {
              if (c.id !== clubId) return c;
              const wasJoined = c.myStatus === 'JOINED';
              return {
                ...c,
                myStatus: null,
                memberCount: wasJoined ? Math.max(1, c.memberCount - 1) : c.memberCount,
                members: c.members.filter((m) => m.userId !== uid),
                pendingMembers: c.pendingMembers.filter((m) => m.userId !== uid),
              };
            }),
          );
        }
        toast?.(message);
      } catch (err) {
        toast?.(err.message);
      } finally {
        setBusy(false);
      }
    },
    [me, mutateLocal, refresh, toast, usingLocal],
  );

  const deleteClub = useCallback(
    async (clubId) => {
      setBusy(true);
      try {
        if (usingLocal) {
          mutateLocal((list) => {
            const club = list.find((item) => item.id === clubId);
            if (!club) throw new Error('존재하지 않는 정기 모임입니다.');
            if (club.hostId !== (me || 'guest')) {
              throw new Error('정기 모임을 만든 사람만 삭제할 수 있어요.');
            }
            return list.filter((item) => item.id !== clubId);
          });
        } else {
          await reqJson(`/api/clubs/${encodeURIComponent(clubId)}`, { method: 'DELETE' });
          setClubs((list) => list.filter((club) => club.id !== clubId));
          refreshGroups?.().catch(() => {});
        }
        setOpenClubId((openId) => (openId === clubId ? null : openId));
      } finally {
        setBusy(false);
      }
    },
    [me, mutateLocal, refreshGroups, usingLocal],
  );

  const createClubSessions = useCallback(
    async (clubId, form) => {
      setBusy(true);
      try {
        const sessionKind = form.sessionType === 'LIGHTNING' ? '번개 일정' : '정기 일정';
        if (!usingLocal) {
          const res = await reqJson(`/api/clubs/${clubId}/sessions`, { method: 'POST', body: JSON.stringify(form) });
          rememberDetail(res.club, res.profiles);
          await refresh();
          refreshGroups?.().catch(() => {});
          toast?.(`${sessionKind}을 등록했어요`);
          return res;
        }
        mutateLocal((list) =>
          list.map((c) => {
            if (c.id !== clubId) return c;
            const hasCoords = Number.isFinite(form.meetLat) && Number.isFinite(form.meetLng);
            const added = [{
              id: 'CS_' + Math.random().toString(36).slice(2, 9).toUpperCase(),
              clubId,
              hostId: me || 'guest',
              hostedByMe: true,
              placeId: form.placeId || (hasCoords ? '' : c.homePlaceId) || '',
              meet: hasCoords
                ? { lat: form.meetLat, lng: form.meetLng, name: form.meetName || c.homePlaceName || c.regionName }
                : c.homeSpot,
              sport: c.sport,
              title: form.title.trim(),
              desc: (form.desc || '').trim(),
              sessionType: form.sessionType || 'REGULAR',
              membersOnly: !!form.membersOnly,
              masked: false,
              date: form.date,
              start: form.start,
              max: form.max || 12,
              memberCount: 1,
              joinedByMe: true,
              status: 'RECRUITING',
            }];
            const nextSessions = [...(c.sessions || []), ...added].sort((a, b) => (a.date + a.start).localeCompare(b.date + b.start));
            return {
              ...c,
              sessions: nextSessions,
              recruitingSessions: nextSessions.filter((s) => s.status === 'RECRUITING').length,
            };
          }),
        );
        toast?.(`${sessionKind}을 등록했어요`);
      } catch (err) {
        toast?.(err.message);
        throw err;
      } finally {
        setBusy(false);
      }
    },
    [me, mutateLocal, refresh, rememberDetail, toast, usingLocal],
  );

  const toggleJoinSession = useCallback(
    async (clubId, sessionId) => {
      const uid = me || 'guest';
      if (!usingLocal) {
        // 정기 일정은 서버에 EXERCISE_GROUP 으로 저장되므로 같은 참여/취소 API를 쓴다
        const club = clubs.find((c) => c.id === clubId);
        const session = (details[clubId]?.sessions || club?.sessions || []).find((s) => s.id === sessionId);
        if (!session) return;
        if (session.hostedByMe || (me && session.hostId === me)) {
          toast?.('내가 연 일정은 참여 취소할 수 없어요.');
          return;
        }
        const sessionKind = session.sessionType === 'LIGHTNING' ? '번개 일정' : '정기 일정';
        setBusy(true);
        try {
          await api.activity[session.joinedByMe ? 'leave' : 'join'](sessionId);
          await loadDetail(clubId);
          refreshGroups?.().catch(() => {});
          toast?.(session.joinedByMe ? `${sessionKind} 참여를 취소했어요.` : `${sessionKind}에 참여했어요!`);
        } catch (err) {
          toast?.(sessionActionError(err, session.joinedByMe));
        } finally {
          setBusy(false);
        }
        return;
      }
      let message = '';
      mutateLocal((list) =>
        list.map((c) => {
          if (c.id !== clubId) return c;
          const nextSessions = (c.sessions || []).map((s) => {
            if (s.id !== sessionId) return s;
            if (s.hostedByMe || s.hostId === uid) {
              message = '내가 연 일정은 참여 취소할 수 없어요.';
              return s;
            }
            const sessionKind = s.sessionType === 'LIGHTNING' ? '번개 일정' : '정기 일정';
            if (s.joinedByMe) {
              message = `${sessionKind} 참여를 취소했어요.`;
              return { ...s, joinedByMe: false, memberCount: Math.max(1, s.memberCount - 1), status: 'RECRUITING' };
            }
            if (s.memberCount >= s.max) {
              message = '정원이 가득 찼어요.';
              return s;
            }
            const nextCount = s.memberCount + 1;
            message = `${sessionKind}에 참여했어요!`;
            return { ...s, joinedByMe: true, memberCount: nextCount, status: nextCount >= s.max ? 'FULL' : 'RECRUITING' };
          });
          return {
            ...c,
            sessions: nextSessions,
            recruitingSessions: nextSessions.filter((s) => s.status === 'RECRUITING').length,
          };
        }),
      );
      if (message) toast?.(message);
    },
    [clubs, details, loadDetail, me, mutateLocal, refreshGroups, toast, usingLocal],
  );

  // 목록 모임에 상세에서 받은 일정을 합친다 (로컬 모드는 details 가 비어 그대로)
  const withSessions = useCallback(
    (c) => (details[c.id] ? { ...c, sessions: details[c.id].sessions || [] } : c),
    [details],
  );

  // 모든 정기 모임의 예정 일정 평탄화 (정기 모임 일정 모음)
  const allClubSessions = useMemo(
    () =>
      clubs.map(withSessions).flatMap((c) =>
        (c.sessions || []).map((s) => ({
          ...s,
          clubTitle: c.title,
          clubRegion: c.regionName,
          clubSport: c.sport,
          clubHomePlaceName: c.homePlaceName,
          clubMyStatus: c.myStatus,
        })),
      ),
    [clubs, withSessions],
  );

  // 목록에 있으면 목록 정보(가입 상태 등 최신)에 상세 일정을 합치고, 목록에 없는 초대 전용 모임은 상세를 그대로 쓴다
  const openClub = useMemo(() => {
    const base = clubs.find((c) => c.id === openClubId);
    if (base) return withSessions(base);
    return (!usingLocal && openClubId && details[openClubId]) || null;
  }, [clubs, details, openClubId, usingLocal, withSessions]);

  const closeOpenClub = useCallback(() => setOpenClubId(null), []);
  const closeCreateClub = useCallback(() => {
    setCreateOpen(false);
    setCreatePreset(null);
  }, []);
  useBackClose(Boolean(openClub), closeOpenClub);
  useBackClose(createOpen, closeCreateClub);

  return {
    me,
    clubs,
    allClubSessions,
    loading,
    busy,
    usingLocal,
    openClub,
    openClubId,
    setOpenClubId,
    createOpen,
    createPreset,
    openCreateClub: (preset = null) => {
      setCreatePreset(preset);
      setCreateOpen(true);
    },
    closeCreateClub,
    refresh,
    createClub,
    updateClub,
    joinClub,
    reviewApplicant,
    removeMember,
    leaveClub,
    deleteClub,
    createClubSessions,
    toggleJoinSession,
    profileOf,
    sportLabel: (code) => SPORT_LABELS_FALLBACK[code] || code,
  };
}
