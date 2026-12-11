// 프로필 탭 '마이페이지': 큰 아바타 + 3칸 탭(운동 일정 · 나의 모임 · 저장한 장소).
// 운동 일정은 참여 예정/참여 완료, 나의 모임은 가입한 모임/가입 신청으로 실제 상태에 따라 나눈다(분류는 myStatus.js).
// 탭 밑줄은 고른 탭 글자 아래로 미끄러지고, 휴대폰에서는 좌우로 밀어서 탭을 바꾼다. 고른 탭은 이 브라우저 탭 동안 기억한다.
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import AccountDialog from '../../components/AccountDialog.jsx';
import EditableList, { EditToggleButton } from '../../components/EditableList.jsx';
import Icon, { ICON } from '../../components/Icon.jsx';
import { ListSkeleton } from '../../components/ListState.jsx';
import Row from '../../components/Row.jsx';
import SportIcon from '../../components/SportIcon.jsx';
import { sportInfo } from '../../lib/sports.js';
import { requestSettings } from '../settings/openSettings.js';
import Odometer from '../../components/Odometer.jsx';
import { joined, parseDate, statusOf } from '../groups/logic.js';
import { joinModeLabel } from '../clubs/ClubCard.jsx';
import {
  appliedAtOf, canLeaveSchedule, completedSchedules, joinedClubs, markApprovalsSeen, pendingClubs, syncApplications, upcomingSchedules,
} from './myStatus.js';
import './profile.css';

const line = (children, size = 20) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{children}</svg>
);
const IC = {
  calendar: (s) => line(<><rect x="3.5" y="5" width="17" height="15.5" rx="2.5" /><path d="M3.5 10h17M8 3v4M16 3v4" /></>, s),
  pin: (s) => line(<><path d="M12 21s-7-6.2-7-11.5A7 7 0 0 1 19 9.5C19 14.8 12 21 12 21z" /><circle cx="12" cy="9.5" r="2.5" /></>, s),
  users: (s) => line(<><circle cx="9" cy="8" r="3.4" /><path d="M2.8 20a6.2 6.2 0 0 1 12.4 0M15.5 4.9a3.4 3.4 0 0 1 0 6.2M17.6 14.4a6.2 6.2 0 0 1 3.6 5.6" /></>, s),
  bookmark: (s) => line(<path d="M6.5 3.5h11a1 1 0 0 1 1 1V21L12 16.5 5.5 21V4.5a1 1 0 0 1 1-1z" />, s),
  person: (s) => line(<><circle cx="12" cy="8" r="4" /><path d="M4 21a8 8 0 0 1 16 0" /></>, s),
  chevron: (s) => line(<path d="m9 6 6 6-6 6" />, s),
  clock: (s) => line(<><circle cx="12" cy="12" r="8.5" /><path d="M12 7.5V12l3 2" /></>, s),
  check: (s) => line(<path d="m5 12.5 4.5 4.5L19 7.5" />, s),
  gear: (s) => line(<><circle cx="12" cy="12" r="3" /><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z" /></>, s),
};

const TABS = [
  { id: 'sched', label: '운동 일정' },
  { id: 'clubs', label: '나의 모임' },
  { id: 'saved', label: '저장한 장소' },
];
const TAB_KEY = 'flo.profile.tab';
const readTab = () => {
  try { const v = sessionStorage.getItem(TAB_KEY); return TABS.some((t) => t.id === v) ? v : 'sched'; } catch { return 'sched'; }
};
const NO_CLUBS = [];
const DAYS = ['일', '월', '화', '수', '목', '금', '토'];

// 'HH:MM' → '오후 7:30'
function clock(t) {
  const [h, m] = String(t || '').split(':').map(Number);
  if (!Number.isFinite(h)) return t || '';
  return `${h < 12 ? '오전' : '오후'} ${h % 12 || 12}:${String(m || 0).padStart(2, '0')}`;
}
const ymdDot = (iso) => { const d = new Date(iso); return Number.isNaN(+d) ? '' : `${d.getFullYear()}.${d.getMonth() + 1}.${d.getDate()}`; };

// 일정을 'YYYY년 M월' 묶음으로
function byMonth(list) {
  const out = [];
  for (const g of list) {
    const d = parseDate(g.date);
    const label = `${d.getFullYear()}년 ${d.getMonth() + 1}월`;
    if (!out.length || out[out.length - 1].label !== label) out.push({ label, items: [] });
    out[out.length - 1].items.push(g);
  }
  return out;
}

// 데이터가 없을 때만 보이는 짧은 안내 (큰 카드·그림 없이)
function Empty({ text, action, onAction }) {
  return (
    <div className="pf-empty">
      <p>{text}</p>
      {action && <button type="button" className="pf-link" onClick={onAction}>{action}{IC.chevron(16)}</button>}
    </div>
  );
}

// 하위 탭: 흰 손잡이가 고른 칸으로 미끄러진다
function SubTabs({ label, items, value, onChange }) {
  const i = Math.max(0, items.findIndex((t) => t.id === value));
  return (
    <div className="pf-segment" role="tablist" aria-label={label} style={{ '--i': i, '--n': items.length }}>
      <span className="pf-segment-thumb" aria-hidden="true" />
      {items.map((t) => (
        <button key={t.id} type="button" role="tab" aria-selected={value === t.id} className={value === t.id ? 'on' : ''} onClick={() => onChange(t.id)}>
          {t.label} <b>{t.count}</b>{t.dot && <i className="pf-dot" aria-label="새 소식" />}
        </button>
      ))}
    </div>
  );
}

// 끝에서 한 번 더 묻는 확인 줄 (카드 안에서)
function ConfirmRow({ text, yes, busy, onYes, onNo }) {
  return (
    <div className="pf-confirm" role="alertdialog" aria-label={text}>
      <span>{text}</span>
      <button type="button" className="pf-mini" onClick={onNo} disabled={busy}>아니요</button>
      <button type="button" className="pf-mini danger" onClick={onYes} disabled={busy}>{yes}</button>
    </div>
  );
}

// 참여 예정: 왼쪽 작은 달력으로 날짜·요일을, 오른쪽에 시작 시간을 크게. 청록으로 '앞으로 할 일정'을 표시.
function UpcomingCard({ g, me, now, sportName, onOpen, onLeave }) {
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  const d = parseDate(g.date);
  const live = statusOf(g, now) === 'IN_PROGRESS';
  const host = g.hostId === me;
  const leavable = canLeaveSchedule(g, me, now);
  const leave = async () => { setBusy(true); try { await onLeave(); } finally { setBusy(false); setAsking(false); } };
  return (
    <article className="pf-up" data-group-id={g.id}>
      <button type="button" className="pf-up-main" onClick={onOpen}>
        <span className="pf-cal" aria-label={`${d.getMonth() + 1}월 ${d.getDate()}일 ${DAYS[d.getDay()]}요일`}>
          <small>{d.getMonth() + 1}월</small>
          <b>{d.getDate()}</b>
          <span>{DAYS[d.getDay()]}요일</span>
        </span>
        <span className="pf-up-body">
          <span className="pf-up-top">
            <span className="pf-up-sport"><SportIcon code={g.sport} size={16} />{sportName(g.sport)}</span>
            <span className={`pf-up-st${live ? ' live' : ''}`}>{live ? '진행 중' : '참여 예정'}</span>
          </span>
          <strong className="pf-up-title">{g.title}</strong>
          <span className="pf-up-time">{IC.clock(15)}{clock(g.start)} 시작</span>
          <span className="pf-up-meta">{IC.pin(14)}<span>{g.place?.name || '장소 미정'}</span></span>
          <span className="pf-up-meta">{IC.users(14)}<span>{joined(g).length}/{g.max}명 참여{host ? ' · 내가 만든 일정' : ''}</span></span>
        </span>
      </button>
      {asking ? (
        <ConfirmRow text="이 일정 참여를 취소할까요?" yes="참여 취소" busy={busy} onYes={leave} onNo={() => setAsking(false)} />
      ) : (
        <div className="pf-up-foot">
          <button type="button" className="pf-mini link" onClick={onOpen}>일정 상세 보기</button>
          {leavable && <button type="button" className="pf-mini" onClick={() => setAsking(true)}>참여 취소</button>}
        </div>
      )}
    </article>
  );
}

// 참여 완료: 날짜를 크게 강조하지 않는 차분한 기록 카드. 취소 버튼 없음.
function DoneCard({ g, sportName, onOpen }) {
  const d = parseDate(g.date);
  return (
    <button type="button" className="pf-ev pf-done" data-group-id={g.id} onClick={onOpen}>
      <span className="pf-ev-head">
        <span className="pf-ev-ico"><SportIcon code={g.sport} size={24} /></span>
        <span className="pf-ev-name"><small>{sportName(g.sport)}</small><strong>{g.title}</strong></span>
        <span className="pf-done-st">{IC.check(13)}참여 완료</span>
      </span>
      <span className="pf-ev-meta">
        <span>{IC.calendar(16)}{d.getMonth() + 1}월 {d.getDate()}일 {DAYS[d.getDay()]}요일 · {clock(g.start)}</span>
        <span>{IC.pin(16)}{g.place?.name || '장소 미정'}</span>
        <span>{IC.users(16)}{joined(g).length}명 참여</span>
      </span>
      <span className="pf-done-foot">일정 기록 보기{IC.chevron(15)}</span>
    </button>
  );
}

function ClubThumb({ c }) {
  return (
    <span className={`pf-ev-ico${c.coverImage ? ' has-img' : ''}`}>
      {c.coverImage ? <img src={c.coverImage} alt="" /> : <SportIcon code={c.sport} size={24} />}
    </span>
  );
}

// 가입한 모임: 기존 모임 카드 + 아래 가입 상태 줄
function JoinedClubCard({ c, sportName, fresh, onOpen }) {
  return (
    <article className="pf-club">
      <button type="button" className="pf-club-main" onClick={onOpen}>
        <ClubThumb c={c} />
        <span className="pf-ev-name">
          <strong>{c.title}</strong>
          <small>{sportName(c.sport)} · 멤버 {c.memberCount}명</small>
          {c.scheduleText && <small>{c.scheduleText}</small>}
        </span>
        <span className="pf-chev">{IC.chevron(18)}</span>
      </button>
      <div className="pf-club-foot">
        <span className="pf-club-st">{c.myStatus === 'HOST' ? '모임장' : '가입 완료'}{fresh && <em className="pf-new">새로 승인됨</em>}</span>
        <button type="button" className="pf-mini link" onClick={onOpen}>모임 상세 보기</button>
      </div>
    </article>
  );
}

// 가입 신청(승인 대기): 시계 아이콘 + 차분한 글자, 신청 취소는 한 번 더 묻는다
function PendingClubCard({ c, me, sportName, busy, onOpen, onCancel }) {
  const [asking, setAsking] = useState(false);
  const at = appliedAtOf(c, me);
  return (
    <article className="pf-club pending">
      <button type="button" className="pf-club-main" onClick={onOpen}>
        <ClubThumb c={c} />
        <span className="pf-ev-name">
          <strong>{c.title}</strong>
          <small>{sportName(c.sport)} · {joinModeLabel(c)}</small>
          <span className="pf-wait">{IC.clock(14)}승인 대기{at && <span className="pf-wait-at"> · {ymdDot(at)} 신청</span>}</span>
        </span>
        <span className="pf-chev">{IC.chevron(18)}</span>
      </button>
      <p className="pf-club-note">모임 운영자의 가입 승인을 기다리고 있어요.</p>
      {asking ? (
        <ConfirmRow text="가입 신청을 취소할까요?" yes="신청 취소" busy={busy} onYes={() => onCancel().finally(() => setAsking(false))} onNo={() => setAsking(false)} />
      ) : (
        <div className="pf-club-foot">
          <button type="button" className="pf-mini link" onClick={onOpen}>모임 상세 보기</button>
          <button type="button" className="pf-mini" onClick={() => setAsking(true)}>신청 취소</button>
        </div>
      )}
    </article>
  );
}

// 현재 추천 목록에 아직 없는 저장 키('PLACE_ID:SPORT')에서 알 수 있는 정보만 꺼낸다.
function parseSavedKey(key) {
  const sep = String(key).lastIndexOf(':');
  if (sep <= 0) return { placeId: String(key), sportCode: '', isRoute: false };
  const placeId = key.slice(0, sep);
  const sportCode = key.slice(sep + 1);
  return { placeId, sportCode, isRoute: /^ROUTE_/.test(placeId) };
}

function missingSavedTitle(savedKey, sportName) {
  const { sportCode, isRoute } = parseSavedKey(savedKey);
  const label = sportCode ? sportName(sportCode) : '';
  return isRoute ? '저장한 자전거 코스' : label ? `저장한 ${label} 장소` : '저장한 장소';
}

function MissingSavedRow({ savedKey, sportName, error, onUnsave }) {
  const { sportCode } = parseSavedKey(savedKey);
  const label = sportCode ? sportName(sportCode) : '';
  const info = sportCode ? sportInfo(sportCode) : null;
  const title = missingSavedTitle(savedKey, sportName);
  const note = error
    ? '장소 정보를 불러오지 못했어요. 다시 시도해 주세요.'
    : '정보를 불러오는 중이거나 현재 목록에 없는 장소예요.';
  return (
    <div className="row pf-saved-missing">
      <div className="row-main">
        {sportCode && (
          <div className="row-meta">
            <SportIcon code={sportCode} size={14} />
            <span className="act" style={{ color: info.color }}>{label}</span>
          </div>
        )}
        <div className="row-name">{title}</div>
        <div className="row-summary">{note}</div>
      </div>
      <button type="button" className="unsave" aria-label="저장 해제" onClick={onUnsave}>
        <Icon path={ICON.save} size={17} fill="#142b30" />
      </button>
    </div>
  );
}

export default function ProfileTab({
  model, clubModel, saved, byKey, ctx, loading, error, onReload, onOpen, onToggle, onDeleteSaved, onReorderSaved, onGoMap, onGoGroups, onOpenClub,
}) {
  const [tab, setTab] = useState(readTab);
  const [dir, setDir] = useState(0); // 탭이 바뀐 방향(애니메이션): 1 오른쪽, -1 왼쪽
  const [schedTab, setSchedTab] = useState('upcoming'); // upcoming | done
  const [clubTab, setClubTab] = useState('joined'); // joined | pending
  const [editingSaved, setEditingSaved] = useState(false);
  const [accountOpen, setAccountOpen] = useState(false);
  const removeSaved = onDeleteSaved || onToggle;
  useEffect(() => { if (tab !== 'saved' || !saved.length) setEditingSaved(false); }, [tab, saved.length]);
  const touch = useRef(null);
  const body = useRef(null);
  const tabsEl = useRef(null);
  const [ind, setInd] = useState(null);
  const { groups, me, now, sportName, openGroup, user, local } = model;
  const upcoming = upcomingSchedules(groups, me, now);
  const done = completedSchedules(groups, me, now);
  const allClubs = clubModel?.clubs || NO_CLUBS;
  const myClubs = joinedClubs(allClubs);
  const waiting = pendingClubs(allClubs);
  // 승인 대기였다가 가입 완료로 바뀐 모임(이 브라우저에서 실제로 본 것만). 점 표시와 '새로 승인됨'에 쓴다.
  const [approved, setApproved] = useState([]);
  const [fresh, setFresh] = useState([]);
  useEffect(() => { setApproved(syncApplications(me, allClubs)); }, [me, allClubs]);
  useEffect(() => {
    if (tab !== 'clubs' || clubTab !== 'joined' || !approved.length) return;
    markApprovalsSeen(me, approved);
    setFresh((f) => [...new Set([...f, ...approved])]);
    setApproved([]);
  }, [tab, clubTab, approved, me]);
  const name = user?.nickname || '손님';
  const counts = { sched: upcoming.length + done.length, clubs: myClubs.length, saved: saved.length };
  const toast = ctx?.toast || (() => {});
  const leaveSchedule = async (g) => {
    try {
      await model.activity.leave(g.id);
      await model.refresh?.().catch(() => {});
      toast('참여를 취소했어요');
    } catch (e) { toast(e.message || '참여를 취소하지 못했어요'); }
  };
  const cancelApplication = (c) => clubModel.leaveClub(c.id, { message: '가입 신청을 취소했어요.' }).catch(() => {});
  const idx = TABS.findIndex((t) => t.id === tab);

  // 탭 밑줄을 고른 탭 글자 위치·너비에 맞춘다
  useLayoutEffect(() => {
    const el = tabsEl.current;
    if (!el) return undefined;
    const place = () => {
      const label = el.querySelector('button.on .pf-tab-label');
      if (label) setInd({ left: label.offsetLeft, width: label.offsetWidth });
    };
    place();
    const ro = new ResizeObserver(place);
    ro.observe(el);
    return () => ro.disconnect();
  }, [tab]);

  const go = (id) => {
    const next = TABS.findIndex((t) => t.id === id);
    if (next === idx || next < 0) return;
    setDir(next > idx ? 1 : -1);
    setTab(id);
    if (body.current) body.current.scrollTop = 0;
    try { sessionStorage.setItem(TAB_KEY, id); } catch { /* 저장 못 해도 이번 화면은 그대로 */ }
  };
  const onKey = (e) => {
    if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
    const next = TABS[(idx + (e.key === 'ArrowRight' ? 1 : TABS.length - 1)) % TABS.length];
    go(next.id);
    e.currentTarget.querySelector(`[data-tab="${next.id}"]`)?.focus();
  };
  const onTouchStart = (e) => { if (editingSaved) return; const t = e.touches[0]; touch.current = { x: t.clientX, y: t.clientY }; };
  const onTouchEnd = (e) => {
    const start = touch.current;
    touch.current = null;
    if (!start) return;
    const t = e.changedTouches[0];
    const dx = t.clientX - start.x;
    const dy = t.clientY - start.y;
    if (Math.abs(dx) < 50 || Math.abs(dx) < Math.abs(dy) * 1.5) return; // 세로 스크롤은 무시
    const next = TABS[idx + (dx < 0 ? 1 : -1)];
    if (next) go(next.id);
  };

  return (
    <>
      <section className="tab-screen profile pf-v3">
        <header className="pf-top">
          <div className="pf-wrap">
            <div className="pf-titlebar">
              <h1>마이페이지</h1>
              {/* 휴대폰에서는 이 화면이 상단 바를 가리므로 설정 입구는 여기 하나 (앱 공용 신호로 설정 화면을 연다) */}
              <button type="button" className="pf-icon-btn" aria-label="설정" onClick={requestSettings}>{IC.gear(22)}</button>
            </div>
            <div className="pf-me">
              {local
                ? <span className="pf-avatar guest">{IC.person(38)}</span>
                : <span className="pf-avatar" style={{ background: user?.color || '#009b95' }}>{name[0]}</span>}
              <div className="pf-who">
                <strong>{name}{local ? '' : '님'}</strong>
                <span>{local ? '체험 모드 이용 중' : user?.loginId ? `@${user.loginId}` : '내 운동 기록'}</span>
              </div>
              {local
                ? <button type="button" className="pf-btn small" onClick={model.logout}>로그인</button>
                : <button type="button" className="pf-btn small" onClick={() => setAccountOpen(true)}>내 계정</button>}
            </div>
            <div className="pf-tabs" role="tablist" aria-label="내 활동" ref={tabsEl} onKeyDown={onKey}>
              {TABS.map((t) => (
                <button key={t.id} type="button" role="tab" id={`pf-tab-${t.id}`} data-tab={t.id} aria-selected={tab === t.id}
                  aria-controls="pf-panel" tabIndex={tab === t.id ? 0 : -1} className={tab === t.id ? 'on' : ''} onClick={() => go(t.id)}>
                  <b><Odometer value={counts[t.id]} /></b>
                  <span className="pf-tab-label">{t.label}{t.id === 'clubs' && approved.length > 0 && <i className="pf-dot" aria-label="새로 승인된 모임" />}</span>
                  {t.id === 'clubs' && waiting.length > 0 && <small className="pf-tab-sub">승인 대기 {waiting.length}</small>}
                </button>
              ))}
              <span className="pf-tabs-ind" aria-hidden="true" style={ind ? { width: ind.width, transform: `translateX(${ind.left}px)` } : { opacity: 0 }} />
            </div>
          </div>
        </header>
        <div className="pf-body no-scrollbar" ref={body} onTouchStart={onTouchStart} onTouchEnd={onTouchEnd}>
          <div key={tab} id="pf-panel" role="tabpanel" aria-labelledby={`pf-tab-${tab}`}
            className={`pf-wrap pf-pane${dir > 0 ? ' from-right' : dir < 0 ? ' from-left' : ''}`}>
            {tab === 'sched' && <>
              <div className="pf-toolbar">
                <SubTabs label="일정 구분" value={schedTab} onChange={setSchedTab}
                  items={[{ id: 'upcoming', label: '참여 예정', count: upcoming.length }, { id: 'done', label: '참여 완료', count: done.length }]} />
                <button type="button" className="pf-link" onClick={onGoGroups}>일정 찾기{IC.chevron(16)}</button>
              </div>
              {schedTab === 'upcoming' ? (upcoming.length > 0 ? (
                <div className="pf-list pf-fade" key="upcoming">
                  {upcoming.map((g) => (
                    <UpcomingCard key={g.id} g={g} me={me} now={now} sportName={sportName} onOpen={() => openGroup(g.id)} onLeave={() => leaveSchedule(g)} />
                  ))}
                </div>
              ) : <Empty text="아직 예정된 운동 일정이 없어요." action="일정 찾기" onAction={onGoGroups} />) : (done.length > 0 ? (
                <div className="pf-months pf-fade" key="done">
                  {byMonth(done).map((m) => (
                    <section key={m.label} className="pf-month" aria-label={m.label}>
                      <h3>{m.label}</h3>
                      {m.items.map((g) => <DoneCard key={g.id} g={g} sportName={sportName} onOpen={() => openGroup(g.id)} />)}
                    </section>
                  ))}
                </div>
              ) : <Empty text="아직 참여한 운동 기록이 없어요." />)}
            </>}
            {tab === 'clubs' && <>
              <div className="pf-toolbar">
                <SubTabs label="모임 구분" value={clubTab} onChange={setClubTab}
                  items={[{ id: 'joined', label: '가입한 모임', count: myClubs.length, dot: approved.length > 0 }, { id: 'pending', label: '가입 신청', count: waiting.length }]} />
                <button type="button" className="pf-link" onClick={onGoGroups}>모임 찾기{IC.chevron(16)}</button>
              </div>
              {clubTab === 'joined' ? (myClubs.length > 0 ? (
                <div className="pf-list pf-fade" key="joined">
                  {myClubs.map((c) => <JoinedClubCard key={c.id} c={c} sportName={sportName} fresh={fresh.includes(c.id)} onOpen={() => onOpenClub?.(c.id)} />)}
                </div>
              ) : <Empty text="아직 가입한 모임이 없어요." action="모임 찾기" onAction={onGoGroups} />) : (waiting.length > 0 ? (
                <div className="pf-list pf-fade" key="pending">
                  {waiting.map((c) => (
                    <PendingClubCard key={c.id} c={c} me={me} sportName={sportName} busy={clubModel.busy}
                      onOpen={() => onOpenClub?.(c.id)} onCancel={() => cancelApplication(c)} />
                  ))}
                </div>
              ) : <Empty text="승인 대기 중인 모임이 없어요." />)}
            </>}
            {tab === 'saved' && (loading ? (
              <div className="pf-saved">
                <ListSkeleton rows={saved.length ? Math.min(saved.length, 5) : 3} label="저장한 장소를 불러오는 중이에요…" />
              </div>
            ) : error ? <>
              <div className="pf-saved-err" role="alert">
                <strong>저장한 장소 정보를 불러오지 못했어요</strong>
                <p>{error}</p>
                {onReload && <button type="button" className="pf-btn small" onClick={onReload}>다시 시도</button>}
              </div>
              {saved.length > 0 && <>
                <div className="pf-saved-head">
                  <span className="pf-saved-count">{saved.length}곳</span>
                  <EditToggleButton editing={editingSaved} onToggle={() => setEditingSaved((v) => !v)} />
                </div>
                <EditableList
                  className="pf-saved ed-card-list"
                  ariaLabel="저장한 장소 목록"
                  items={saved}
                  getKey={(k) => k}
                  getLabel={(k) => byKey.get(k)?.name || missingSavedTitle(k, sportName)}
                  editing={editingSaved}
                  onReorder={onReorderSaved}
                  onDelete={removeSaved}
                  renderItem={(k) => {
                    const it = byKey.get(k);
                    return it
                      ? <Row it={it} mode={ctx.mode} weather={ctx.weather} onOpen={() => onOpen(k)} onUnsave={() => removeSaved(k)} />
                      : <MissingSavedRow savedKey={k} sportName={sportName} error={error} onUnsave={() => removeSaved(k)} />;
                  }}
                />
              </>}
            </> : saved.length > 0 ? <>
              <div className="pf-saved-head">
                <span className="pf-saved-count">{saved.length}곳</span>
                <EditToggleButton editing={editingSaved} onToggle={() => setEditingSaved((v) => !v)} />
              </div>
              <EditableList
                className="pf-saved ed-card-list"
                ariaLabel="저장한 장소 목록"
                items={saved}
                getKey={(k) => k}
                getLabel={(k) => byKey.get(k)?.name || missingSavedTitle(k, sportName)}
                editing={editingSaved}
                onReorder={onReorderSaved}
                onDelete={removeSaved}
                renderItem={(k) => {
                  const it = byKey.get(k);
                  return it
                    ? <Row it={it} mode={ctx.mode} weather={ctx.weather} onOpen={() => onOpen(k)} onUnsave={() => removeSaved(k)} />
                    : <MissingSavedRow savedKey={k} sportName={sportName} onUnsave={() => removeSaved(k)} />;
                }}
              />
              <button type="button" className="pf-link center" onClick={onGoMap}>지도에서 찾기{IC.chevron(16)}</button>
            </> : (
              <Empty text="아직 저장한 장소가 없어요." action="지도에서 찾기" onAction={onGoMap} />
            ))}
          </div>
        </div>
      </section>
      {accountOpen && user && !local && (
        <AccountDialog user={user} onSave={model.updateInterests} onLogout={model.logout} onClose={() => setAccountOpen(false)} />
      )}
    </>
  );
}
