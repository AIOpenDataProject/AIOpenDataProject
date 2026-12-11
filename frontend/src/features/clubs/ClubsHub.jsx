// 운동 모임 화면: 제목·초대 코드 → 밑줄 탭(정기 모임 | 운동 일정 | 내 모임)
// → 검색·지역 → 종목 레일 → [모집 필터 · 정렬] → 카드 목록. 오른쪽 아래 + 버튼으로 만들기.
// 탭마다 검색·지역·종목·모집 필터·정렬 상태를 따로 기억하고, 모두 함께 적용된다.
import { useMemo, useRef, useState } from 'react';
import Modal from '../../components/Modal.jsx';
import SportIcon from '../../components/SportIcon.jsx';
import PickerSelect from '../../components/PickerSelect.jsx';
import AccountDialog from '../../components/AccountDialog.jsx';
import { joined, segmentGroups, statusOf } from '../groups/logic.js';
import ClubCard, { clubDistanceKm } from './ClubCard.jsx';
import SessionCard, { deadlineOf, sessionDistanceKm } from './SessionCard.jsx';
import { FilterToggle, IC, SortMenu, UnderlineTabs } from './HubParts.jsx';
import { JEONBUK_REGIONS, matchesSportFilter, OTHER_SPORT_CODE, PRIMARY_SPORTS } from './sportGroups.js';
import './clubs.css';
import './hub.css';

const SEGS = ['clubs', 'sessions', 'mine'];
const CLUB_SORTS =[['rec', '추천순'], ['popular', '인기순'], ['near', '가까운 순'], ['latest', '최신순']];
const SESSION_SORTS = [...CLUB_SORTS, ['start', '시작일 가까운 순'], ['deadline', '모집 마감 임박순']];
const EMPTY_FILTER = { query: '', region: '', sport: 'ALL', openOnly: false, sort: 'rec' };
const time = (s) => { const t = s ? new Date(s).getTime() : NaN; return Number.isFinite(t) ? t : null; };
// 값이 없는 항목(거리·등록 시각 없음)은 지어내지 않고 맨 뒤로
const byNullable = (va, vb, dir = 1) => (va == null && vb == null ? 0 : va == null ? 1 : vb == null ? -1 : (va - vb) * dir);
const startKey = (g) => `${g.date} ${g.start}`;
const SEARCH = (
  <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><circle cx="11" cy="11" r="7" /><path d="m20 20-4-4" /></svg>
);

export default function ClubsHub({ groupModel, clubModel, here, likes = [], wide }) {
  const { groups, me, now, sportName, openGroup, createGroup, openCode } = groupModel;
  const [seg, setSeg] = useState('clubs'); // clubs | sessions | mine
  // 탭 이동: 누르거나 목록을 옆으로 밀면 바뀌고, 새 내용은 이동한 쪽에서 들어온다
  const [paneFrom, setPaneFrom] = useState(null);
  const goSeg = (next) => {
    if (next === seg) return;
    setPaneFrom(SEGS.indexOf(next) > SEGS.indexOf(seg) ? 'right' : 'left');
    setSeg(next);
  };
  const touch = useRef(null);
  const swipeStart = (e) => {
    const t = e.touches[0];
    // 가로로 스크롤되는 종목 레일·입력칸 안에서 시작한 밀기는 탭 이동으로 보지 않는다
    touch.current = e.target.closest('.hb-rail, input, textarea, .hb-sort-menu') ? null : { x: t.clientX, y: t.clientY };
  };
  const swipeEnd = (e) => {
    const s = touch.current; touch.current = null;
    if (!s) return;
    const t = e.changedTouches[0], dx = t.clientX - s.x, dy = t.clientY - s.y;
    if (Math.abs(dx) < 60 || Math.abs(dx) < Math.abs(dy) * 1.5) return;
    const i = SEGS.indexOf(seg) + (dx < 0 ? 1 : -1);
    if (i >= 0 && i < SEGS.length) goSeg(SEGS[i]);
  };
  const [filters, setFilters] = useState({ clubs: EMPTY_FILTER, sessions: EMPTY_FILTER });
  const [fabSheet, setFabSheet] = useState(false);
  const [accountOpen, setAccountOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const f = filters[seg] || EMPTY_FILTER;
  const patch = (p) => setFilters((all) => ({ ...all, [seg]: { ...all[seg], ...p } }));
  const createSport = f.sport !== 'ALL' && f.sport !== OTHER_SPORT_CODE ? f.sport : '';

  // 관심 종목을 레일 맨 앞에 (기존 종목 그대로, 추가·삭제 없음)
  const railSports = useMemo(() => {
    const ordered = [...likes.filter((c) => PRIMARY_SPORTS.includes(c)), ...PRIMARY_SPORTS.filter((c) => !likes.includes(c))];
    return ['ALL', ...ordered.slice(0, 10), OTHER_SPORT_CODE];
  }, [likes]);

  /* ── 정기 모임 ── */
  const clubs = useMemo(() => {
    const c = filters.clubs;
    const q = c.query.trim().toLowerCase();
    const list = clubModel.clubs.filter((club) => {
      if (!matchesSportFilter(club.sport, c.sport)) return false;
      if (c.region && !club.regionName.includes(c.region)) return false;
      if (c.openOnly && !(club.recruitingSessions > 0)) return false; // 참여 모집 중인 일정이 있는 모임만
      if (q && !`${club.title} ${club.desc} ${club.regionName} ${club.homePlaceName} ${sportName(club.sport)}`.toLowerCase().includes(q)) return false;
      return true;
    });
    const dist = (x) => clubDistanceKm(x, here);
    const sorters = {
      // 추천순(기존): 관심 종목 → 일정 모집 중 → 거리
      rec: (a, b) => (likes.includes(b.sport) - likes.includes(a.sport))
        || ((b.recruitingSessions > 0) - (a.recruitingSessions > 0))
        || byNullable(dist(a), dist(b)),
      popular: (a, b) => b.memberCount - a.memberCount,
      near: (a, b) => byNullable(dist(a), dist(b)),
      latest: (a, b) => byNullable(time(a.createdAt), time(b.createdAt), -1),
    };
    return [...list].sort(sorters[c.sort] || sorters.rec);
  }, [clubModel.clubs, filters.clubs, here, likes, sportName]);

  /* ── 운동 일정 ── */
  const upcoming = useMemo(() => segmentGroups(groups, 'all', me, now), [groups, me, now]);
  const sessions = useMemo(() => {
    const s = filters.sessions;
    const q = s.query.trim().toLowerCase();
    const list = upcoming.filter((g) => {
      if (!matchesSportFilter(g.sport, s.sport)) return false;
      if (s.region && !(g.place.municipality || '').includes(s.region)) return false;
      if (s.openOnly && statusOf(g, now) !== 'RECRUITING') return false; // 지금 참여 신청이 가능한 일정만
      if (q && !`${g.title} ${g.place.name} ${g.place.municipality || ''} ${sportName(g.sport)}`.toLowerCase().includes(q)) return false;
      return true;
    });
    const dist = (g) => sessionDistanceKm(g, here);
    const byStart = (a, b) => startKey(a).localeCompare(startKey(b));
    const sorters = {
      rec: (a, b) => (likes.includes(b.sport) - likes.includes(a.sport)) || byStart(a, b),
      popular: (a, b) => joined(b).length - joined(a).length || byStart(a, b),
      near: (a, b) => byNullable(dist(a), dist(b)) || byStart(a, b),
      latest: (a, b) => byNullable(time(a.createdAt), time(b.createdAt), -1),
      start: byStart,
    };
    if (s.sort === 'deadline') {
      // 실제 마감 시각이 있고 아직 모집 중인 일정만 정렬 대상. 나머지는 따로 모아 아래에 둔다
      const nowT = now.getTime();
      const ranked = list.filter((g) => statusOf(g, now) === 'RECRUITING' && deadlineOf(g) && deadlineOf(g) > nowT)
        .sort((a, b) => deadlineOf(a) - deadlineOf(b));
      const rest = list.filter((g) => !ranked.includes(g)).sort(byStart);
      return { ranked, rest };
    }
    return { ranked: [...list].sort(sorters[s.sort] || sorters.rec), rest: [] };
  }, [upcoming, filters.sessions, here, likes, now, sportName]);

  /* ── 내 모임 ── */
  const myClubs = useMemo(() => clubModel.clubs.filter((c) => ['HOST', 'JOINED', 'PENDING'].includes(c.myStatus)), [clubModel.clubs]);
  const mySessions = useMemo(() => {
    const seen = new Set();
    return [...segmentGroups(groups, 'mine', me, now), ...segmentGroups(groups, 'joined', me, now)]
      .filter((g) => (seen.has(g.id) ? false : seen.add(g.id))).sort((a, b) => startKey(a).localeCompare(startKey(b)));
  }, [groups, me, now]);
  const pastSessions = useMemo(() => segmentGroups(groups, 'past', me, now), [groups, me, now]);

  const resetFilters = () => patch(EMPTY_FILTER);
  const sessionCount = sessions.ranked.length + sessions.rest.length;

  return (
    <>
      <section className="tab-screen cl-hub hb">
        <div className={`cl-hub-head hb-head${scrolled ? ' scrolled' : ''}`}>
          <div className="hb-title-row">
            <h1>운동 모임</h1>
            <div className="hb-actions">
              <button type="button" className="hb-ghost" onClick={openCode}>초대 코드</button>
              {!groupModel.local && groupModel.user && (
                <button type="button" className="hb-ghost" onClick={() => setAccountOpen(true)}>{groupModel.hostName}</button>
              )}
            </div>
          </div>
          <UnderlineTabs
            label="모임 분류"
            value={seg}
            onChange={goSeg}
            options={[
              { value: 'clubs', label: '정기 모임' },
              { value: 'sessions', label: '번개 모임' },
              { value: 'mine', label: '내 모임', badge: myClubs.length + mySessions.length || null },
            ]}
          />
        </div>

        <div className="tab-body no-scrollbar cl-hub-body hb-body" onScroll={(e) => setScrolled(e.currentTarget.scrollTop > 12)}
          onTouchStart={swipeStart} onTouchEnd={swipeEnd}>
          <div className={`hb-pane${paneFrom ? ` from-${paneFrom}` : ''}`} key={seg}>
            {seg !== 'mine' && <>
              {/* 검색 + 지역 */}
              <div className="hb-search-row">
                <label className="hb-search">
                  {SEARCH}
                  <input type="search" value={f.query} onChange={(e) => patch({ query: e.target.value })}
                    placeholder={seg === 'clubs' ? '정기 모임, 동네, 운동 검색' : '번개 모임, 장소 검색'} aria-label="검색" />
                </label>
                <PickerSelect className="hb-region" label="지역" value={f.region}
                  options={[['', '전북 전체'], ...JEONBUK_REGIONS.map((r) => [r.name, r.name])]} onChange={(v) => patch({ region: v })} />
              </div>

              {/* 종목 레일 (기존 종목 아이콘 그대로) */}
              <div className="hb-rail no-scrollbar" role="group" aria-label="운동 종목">
                {railSports.map((code) => {
                  const active = f.sport === code;
                  const label = code === 'ALL' ? '전체' : code === OTHER_SPORT_CODE ? '기타' : sportName(code);
                  return (
                    <button key={code} type="button" className={`hb-rail-item${active ? ' on' : ''}`} aria-pressed={active} onClick={() => patch({ sport: code })}>
                      <span className="hb-rail-circle">
                        {code === 'ALL' ? IC.grid : code === OTHER_SPORT_CODE ? IC.more : <SportIcon code={code} size={24} />}
                      </span>
                      <span className="hb-rail-label">{label}</span>
                    </button>
                  );
                })}
              </div>

              {/* 모집 필터(왼쪽) · 정렬(오른쪽) */}
              <div className="hb-controls">
                <FilterToggle on={f.openOnly} label={seg === 'clubs' ? '모집 중인 정기 일정' : '모집 중인 번개 모임만'} onToggle={() => patch({ openOnly: !f.openOnly })} />
                <SortMenu value={f.sort} options={seg === 'clubs' ? CLUB_SORTS : SESSION_SORTS} onChange={(v) => patch({ sort: v })} />
              </div>
            </>}

            {seg === 'clubs' && (clubs.length ? (
              <div className="hb-list">
                {clubs.map((club) => <ClubCard key={club.id} club={club} here={here} sportName={sportName} onOpen={() => clubModel.setOpenClubId(club.id)} />)}
              </div>
            ) : (
              <div className="hb-empty">
                <strong>조건에 맞는 정기 모임이 없어요</strong>
                <p>검색어나 필터를 바꿔 보세요.</p>
                <button type="button" className="hb-link" onClick={resetFilters}>필터 초기화</button>
              </div>
            ))}

            {seg === 'sessions' && (sessionCount ? (
              <div className="hb-list">
                {sessions.ranked.map((g) => <SessionCard key={g.id} g={g} now={now} here={here} onOpen={() => openGroup(g.id)} />)}
                {f.sort === 'deadline' && sessions.rest.length > 0 && (
                  <p className="hb-divider">{sessions.ranked.length ? '마감 시간 정보가 없거나 모집이 끝난 번개 모임' : '마감 시간 정보가 있는 번개 모임이 없어요 · 시작일 순으로 보여요'}</p>
                )}
                {sessions.rest.map((g) => <SessionCard key={g.id} g={g} now={now} here={here} onOpen={() => openGroup(g.id)} />)}
              </div>
            ) : (
              <div className="hb-empty">
                <strong>조건에 맞는 번개 모임이 없어요</strong>
                <p>검색어나 필터를 바꿔 보세요.</p>
                <button type="button" className="hb-link" onClick={resetFilters}>필터 초기화</button>
              </div>
            ))}

            {seg === 'mine' && (myClubs.length || mySessions.length || pastSessions.length ? (
              <div className="hb-mine">
                {myClubs.length > 0 && <section>
                  <h2>가입한 정기 모임 <em>{myClubs.length}</em></h2>
                  <div className="hb-list">{myClubs.map((c) => <ClubCard key={c.id} club={c} here={here} sportName={sportName} onOpen={() => clubModel.setOpenClubId(c.id)} />)}</div>
                </section>}
                {mySessions.length > 0 && <section>
                  <h2>참여 중인 번개 모임 <em>{mySessions.length}</em></h2>
                  <div className="hb-list">{mySessions.map((g) => <SessionCard key={g.id} g={g} now={now} here={here} onOpen={() => openGroup(g.id)} />)}</div>
                </section>}
                {pastSessions.length > 0 && <section>
                  <h2>지난 번개 모임 <em>{pastSessions.length}</em></h2>
                  <div className="hb-list">{pastSessions.slice(0, 5).map((g) => <SessionCard key={g.id} g={g} now={now} here={here} past onOpen={() => openGroup(g.id)} />)}</div>
                </section>}
              </div>
            ) : (
              <div className="hb-empty">
                <strong>아직 참여한 운동 모임이 없어요.</strong>
                <p>함께 운동할 정기 모임이나 번개 모임을 찾아보세요.</p>
                <button type="button" className="hb-link" onClick={() => setSeg('clubs')}>정기 모임 둘러보기</button>
              </div>
            ))}
          </div>
        </div>

        <button type="button" className={`hb-fab${wide ? ' wide' : ''}`} aria-label="모임 만들기" onClick={() => setFabSheet(true)}>
          <span aria-hidden="true">+</span>{wide && <b>모임 만들기</b>}
        </button>
      </section>

      {fabSheet && (
        <Modal title="어떤 모임을 만들까요?" onClose={() => setFabSheet(false)} className="cl-choose-modal">
          <div className="cl-choose-list">
            <button type="button" className="cl-choose-card primary" onClick={() => {
              setFabSheet(false);
              clubModel.openCreateClub({ sport: createSport || 'RUNNING', regionName: f.region || undefined });
            }}>
              <span className="cl-choose-ico">🏅</span>
              <div>
                <strong>정기 모임 만들기 <em>추천</em></strong>
                <p>동네 이웃과 꾸준히 함께 운동해요</p>
              </div>
              <span className="cl-choose-arrow">›</span>
            </button>
            <button type="button" className="cl-choose-card" onClick={() => { setFabSheet(false); createGroup(null, createSport); }}>
              <span className="cl-choose-ico">⚡</span>
              <div>
                <strong>번개 모임 만들기</strong>
                <p>오늘·이번 주 1회성 운동 멤버를 빠르게 모집해요</p>
              </div>
              <span className="cl-choose-arrow">›</span>
            </button>
          </div>
        </Modal>
      )}

      {accountOpen && groupModel.user && !groupModel.local && (
        <AccountDialog user={groupModel.user} onSave={groupModel.updateInterests} onLogout={groupModel.logout} onClose={() => setAccountOpen(false)} />
      )}
    </>
  );
}
