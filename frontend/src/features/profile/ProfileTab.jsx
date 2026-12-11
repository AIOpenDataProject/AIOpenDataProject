// 프로필 탭 '마이페이지': 큰 아바타 + 3칸 탭(운동 일정 · 가입한 모임 · 저장한 장소).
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
import { joined, myActiveGroups, myPastGroups, parseDate, STATUS, statusOf } from '../groups/logic.js';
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
  gear: (s) => line(<><circle cx="12" cy="12" r="3" /><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z" /></>, s),
};

const TABS = [
  { id: 'sched', label: '운동 일정' },
  { id: 'clubs', label: '가입한 모임' },
  { id: 'saved', label: '저장한 장소' },
];
const TAB_KEY = 'flo.profile.tab';
const readTab = () => {
  try { const v = sessionStorage.getItem(TAB_KEY); return TABS.some((t) => t.id === v) ? v : 'sched'; } catch { return 'sched'; }
};
const DAYS = ['일', '월', '화', '수', '목', '금', '토'];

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

function Empty({ icon, title, text, action, onAction }) {
  return (
    <div className="pf-empty">
      <span className="pf-empty-ico">{icon}</span>
      <strong>{title}</strong>
      <p>{text}</p>
      {action && <button type="button" className="pf-btn" onClick={onAction}>{action}</button>}
    </div>
  );
}

function EventCard({ g, past, now, sportName, onOpen }) {
  const d = parseDate(g.date);
  const st = statusOf(g, now);
  const [label, color] = past ? (st === 'CANCELLED' ? STATUS.CANCELLED : ['참여 완료', '#7c8691']) : STATUS[st];
  const tag = g.demo ? '체험용 일정' : g.visibility === 'PRIVATE' ? '초대 전용' : '';
  return (
    <button type="button" className="pf-ev" data-group-id={g.id} onClick={onOpen}>
      <span className="pf-ev-head">
        <span className="pf-ev-ico"><SportIcon code={g.sport} size={24} /></span>
        <span className="pf-ev-name"><small>{sportName(g.sport)}</small><strong>{g.title}</strong></span>
        <span className="pf-ev-status" style={{ color }}>{label}</span>
      </span>
      <span className="pf-ev-meta">
        <span>{IC.calendar(16)}{d.getMonth() + 1}월 {d.getDate()}일 {DAYS[d.getDay()]}요일 · {g.start}</span>
        <span>{IC.pin(16)}{g.place?.name || '장소 미정'}</span>
        <span>{IC.users(16)}{joined(g).length}/{g.max}명{tag && <em>{tag}</em>}</span>
      </span>
    </button>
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
  const [schedTab, setSchedTab] = useState('past'); // past | active
  const [editingSaved, setEditingSaved] = useState(false);
  const [accountOpen, setAccountOpen] = useState(false);
  const removeSaved = onDeleteSaved || onToggle;
  useEffect(() => { if (tab !== 'saved' || !saved.length) setEditingSaved(false); }, [tab, saved.length]);
  const touch = useRef(null);
  const body = useRef(null);
  const tabsEl = useRef(null);
  const [ind, setInd] = useState(null);
  const { groups, me, now, sportName, openGroup, user, local } = model;
  const active = myActiveGroups(groups, me, now);
  const past = myPastGroups(groups, me, now);
  const myClubs = (clubModel?.clubs || []).filter((c) => ['HOST', 'JOINED', 'PENDING'].includes(c.myStatus));
  const name = user?.nickname || '손님';
  const schedList = schedTab === 'active' ? active : past;
  const counts = { sched: past.length + active.length, clubs: myClubs.length, saved: saved.length };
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
                  <b>{counts[t.id]}</b>
                  <span className="pf-tab-label">{t.label}</span>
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
                <div className="pf-segment" role="tablist" aria-label="일정 구분" style={{ '--i': schedTab === 'past' ? 0 : 1 }}>
                  <span className="pf-segment-thumb" aria-hidden="true" />
                  <button type="button" role="tab" aria-selected={schedTab === 'past'} className={schedTab === 'past' ? 'on' : ''} onClick={() => setSchedTab('past')}>참여 완료 <b>{past.length}</b></button>
                  <button type="button" role="tab" aria-selected={schedTab === 'active'} className={schedTab === 'active' ? 'on' : ''} onClick={() => setSchedTab('active')}>참여 예정 <b>{active.length}</b></button>
                </div>
                <button type="button" className="pf-link" onClick={onGoGroups}>일정 찾기{IC.chevron(16)}</button>
              </div>
              {schedList.length > 0 ? (
                <div className="pf-months" key={schedTab}>
                  {byMonth(schedList).map((m) => (
                    <section key={m.label} className="pf-month" aria-label={m.label}>
                      <h3>{m.label}</h3>
                      {m.items.map((g) => <EventCard key={g.id} g={g} past={schedTab === 'past'} now={now} sportName={sportName} onOpen={() => openGroup(g.id)} />)}
                    </section>
                  ))}
                </div>
              ) : (
                <Empty icon={IC.calendar(28)} title={schedTab === 'past' ? '완료한 운동이 없어요' : '예정된 운동이 없어요'}
                  text={schedTab === 'past' ? '모임에 참여하면 운동 기록이 여기에 쌓여요.' : '다가오는 모임 일정에 참여해 보세요.'}
                  action="일정 찾기" onAction={onGoGroups} />
              )}
            </>}
            {tab === 'clubs' && (myClubs.length > 0 ? <>
              <div className="pf-list">
                {myClubs.map((c) => (
                  <button key={c.id} type="button" className="pf-item" onClick={() => onOpenClub?.(c.id)}>
                    <span className={`pf-ev-ico${c.coverImage ? ' has-img' : ''}`}>
                      {c.coverImage ? <img src={c.coverImage} alt="" /> : <SportIcon code={c.sport} size={24} />}
                    </span>
                    <span className="pf-ev-name">
                      <strong>{c.title}</strong>
                      <small>{c.regionName} · 멤버 {c.memberCount}명{c.myStatus === 'PENDING' ? ' · 승인 대기' : c.myStatus === 'HOST' ? ' · 모임장' : ''}</small>
                    </span>
                    <span className="pf-chev">{IC.chevron(18)}</span>
                  </button>
                ))}
              </div>
              <button type="button" className="pf-link center" onClick={onGoGroups}>정기 모임 둘러보기{IC.chevron(16)}</button>
            </> : (
              <Empty icon={IC.users(28)} title="가입한 모임이 없어요" text="동네 정기 모임에 가입하고 함께 운동해 보세요."
                action="정기 모임 둘러보기" onAction={onGoGroups} />
            ))}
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
              <Empty icon={IC.bookmark(28)} title="저장한 장소가 없어요" text="지도에서 마음에 드는 운동 장소를 저장해 보세요."
                action="지도에서 찾기" onAction={onGoMap} />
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
