// 당근 실화면 기반 모바일 우선 모임 허브:
// 상단 3단 세그먼트(모임[정기] | 일정[정기+즉석] | 내 모임) + 원형 종목 레일(기타 묶음) + 우측 하단 + FAB.
import { useMemo, useRef, useState } from 'react';
import Modal from '../../components/Modal.jsx';
import SportIcon from '../../components/SportIcon.jsx';
import AccountDialog from '../../components/AccountDialog.jsx';
import { joined, segmentGroups, statusOf, STATUS } from '../groups/logic.js';
import ClubCard from './ClubCard.jsx';
import {
  dateBlockParts,
  formatDistanceKm,
  haversineKm,
  JEONBUK_REGIONS,
  matchesSportFilter,
  OTHER_SPORT_CODE,
  PRIMARY_SPORTS,
} from './sportGroups.js';
import './clubs.css';

export default function ClubsHub({ groupModel, clubModel, here, likes = [], wide }) {
  const { groups, me, now, sportName, openGroup, createGroup, openCode } = groupModel;
  const [seg, setSeg] = useState('clubs'); // clubs | sessions | mine
  const [sportFilter, setSportFilter] = useState('ALL');
  const [regionFilter, setRegionFilter] = useState('');
  const [sortBy, setSortBy] = useState('rec'); // rec | popular | recruiting
  const [sessionKind, setSessionKind] = useState('all'); // all | regular | instant
  const [query, setQuery] = useState('');
  const [fabSheet, setFabSheet] = useState(false);
  const [accountOpen, setAccountOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const [fabDim, setFabDim] = useState(false);
  const scrollTimer = useRef(null);

  const onBodyScroll = (e) => {
    const top = e.currentTarget.scrollTop;
    setScrolled(top > 12);
    setFabDim(true);
    clearTimeout(scrollTimer.current);
    scrollTimer.current = setTimeout(() => setFabDim(false), 320);
  };

  // 관심 종목을 원형 레일 맨 앞에 배치
  const railSports = useMemo(() => {
    const ordered = [
      ...likes.filter((c) => PRIMARY_SPORTS.includes(c)),
      ...PRIMARY_SPORTS.filter((c) => !likes.includes(c)),
    ];
    return ['ALL', ...ordered.slice(0, 10), OTHER_SPORT_CODE];
  }, [likes]);

  const filteredClubs = useMemo(() => {
    const q = query.trim().toLowerCase();
    let list = clubModel.clubs.filter((c) => {
      if (!matchesSportFilter(c.sport, sportFilter)) return false;
      if (regionFilter && !c.regionName.includes(regionFilter)) return false;
      if (sortBy === 'recruiting' && !(c.recruitingSessions > 0)) return false;
      if (q) {
        const hay = `${c.title} ${c.desc} ${c.regionName} ${c.homePlaceName} ${sportName(c.sport)}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
    if (sortBy === 'popular') {
      list = [...list].sort((a, b) => b.memberCount - a.memberCount);
    } else {
      // 추천순: 관심 종목 우선 -> 일정 모집 중 우선 -> 거리순
      list = [...list].sort((a, b) => {
        const la = likes.includes(a.sport) ? 1 : 0;
        const lb = likes.includes(b.sport) ? 1 : 0;
        if (la !== lb) return lb - la;
        const ra = a.recruitingSessions > 0 ? 1 : 0;
        const rb = b.recruitingSessions > 0 ? 1 : 0;
        if (ra !== rb) return rb - ra;
        const da = here && a.homeSpot ? haversineKm(here.lat, here.lng, a.homeSpot.lat, a.homeSpot.lng) : 999;
        const db = here && b.homeSpot ? haversineKm(here.lat, here.lng, b.homeSpot.lat, b.homeSpot.lng) : 999;
        return (da ?? 999) - (db ?? 999);
      });
    }
    return list;
  }, [clubModel.clubs, here, likes, query, regionFilter, sortBy, sportFilter, sportName]);

  // 일정 탭: 정기 모임 소속 일정 + 기존 즉석 모임 통합 피드
  const instantActive = useMemo(() => segmentGroups(groups, 'all', me, now), [groups, me, now]);
  const myInstant = useMemo(() => segmentGroups(groups, 'mine', me, now), [groups, me, now]);
  const pastInstant = useMemo(() => segmentGroups(groups, 'past', me, now), [groups, me, now]);

  const unifiedSessions = useMemo(() => {
    const q = query.trim().toLowerCase();
    const clubItems = clubModel.allClubSessions.map((s) => ({
      kind: 'club',
      id: s.id,
      clubId: s.clubId,
      sourceLabel: `${s.clubTitle} · ${s.clubRegion}`,
      badge: s.sessionType === 'LIGHTNING' ? '모임 번개' : '정기 일정',
      title: s.membersOnly && s.clubMyStatus !== 'HOST' && s.clubMyStatus !== 'JOINED' ? '🔒 모임에만 공개된 일정이에요.' : s.title,
      sport: s.clubSport,
      date: s.date,
      start: s.start,
      count: s.memberCount,
      max: s.max,
      placeName: s.meet?.name || s.clubHomePlaceName || s.clubRegion,
      lat: s.meet?.lat ?? null,
      lng: s.meet?.lng ?? null,
      region: s.clubRegion,
      statusLabel: s.status === 'FULL' ? '마감' : '모집중',
      statusColor: s.status === 'FULL' ? '#f26b4a' : '#0f6e7e',
    }));

    const instantItems = instantActive.map((g) => {
      const st = statusOf(g, now);
      const [label, color] = STATUS[st];
      return {
        kind: 'instant',
        id: g.id,
        sourceLabel: `즉석 모임 · ${g.place.municipality || '전북'}`,
        badge: '즉석 모임',
        title: g.title,
        sport: g.sport,
        date: g.date,
        start: g.start,
        count: joined(g).length,
        max: g.max,
        placeName: g.place.name,
        lat: Number.isFinite(g.place.lat) ? g.place.lat : null,
        lng: Number.isFinite(g.place.lng) ? g.place.lng : null,
        region: g.place.municipality || '',
        statusLabel: label,
        statusColor: color,
      };
    });

    return [...clubItems, ...instantItems]
      .filter((item) => {
        if (sessionKind === 'regular' && item.kind !== 'club') return false;
        if (sessionKind === 'instant' && item.kind !== 'instant') return false;
        if (!matchesSportFilter(item.sport, sportFilter)) return false;
        if (regionFilter && !item.region.includes(regionFilter)) return false;
        if (q && !`${item.title} ${item.sourceLabel} ${item.placeName} ${sportName(item.sport)}`.toLowerCase().includes(q)) return false;
        return true;
      })
      .sort((a, b) => (a.date + a.start).localeCompare(b.date + b.start));
  }, [clubModel.allClubSessions, instantActive, now, query, regionFilter, sessionKind, sportFilter, sportName]);

  const myClubs = useMemo(
    () => clubModel.clubs.filter((c) => ['HOST', 'JOINED', 'PENDING'].includes(c.myStatus)),
    [clubModel.clubs],
  );

  return (
    <>
      <section className="tab-screen cl-hub">
        <div className={`cl-hub-head${scrolled ? ' scrolled' : ''}`}>
          <div className="cl-hub-title-row">
            <h1>운동 모임</h1>
            <div className="cl-hub-actions">
              <button type="button" className="cl-ghost-sm" onClick={openCode}>
                초대 코드
              </button>
              {!groupModel.local && groupModel.user && (
                <button type="button" className="cl-ghost-sm" onClick={() => setAccountOpen(true)}>
                  {groupModel.hostName}
                </button>
              )}
            </div>
          </div>

          {/* 당근식 3단 필 세그먼트 */}
          <div className="cl-seg3" role="tablist" aria-label="모임 분류">
            <button type="button" role="tab" aria-selected={seg === 'clubs'} className={seg === 'clubs' ? 'on' : ''} onClick={() => setSeg('clubs')}>
              정기 모임
            </button>
            <button type="button" role="tab" aria-selected={seg === 'sessions'} className={seg === 'sessions' ? 'on' : ''} onClick={() => setSeg('sessions')}>
              일정 · 즉석
            </button>
            <button type="button" role="tab" aria-selected={seg === 'mine'} className={seg === 'mine' ? 'on' : ''} onClick={() => setSeg('mine')}>
              내 모임
              {myClubs.length > 0 && <span className="cl-seg-cnt">{myClubs.length}</span>}
            </button>
          </div>
        </div>

        <div className="tab-body no-scrollbar cl-hub-body" onScroll={onBodyScroll}>
          {/* 검색 + 지역 선택 */}
          <div className="cl-search-row">
            <input
              type="search"
              className="cl-search-input"
              value={query}
              placeholder={seg === 'clubs' ? '정기 모임, 동네, 운동 검색' : '일정 제목, 장소 검색'}
              aria-label="모임 검색"
              onChange={(e) => setQuery(e.target.value)}
            />
            <select
              className="cl-region-select"
              aria-label="지역 필터"
              value={regionFilter}
              onChange={(e) => setRegionFilter(e.target.value)}
            >
              <option value="">전북 전체</option>
              {JEONBUK_REGIONS.map((r) => (
                <option key={r.name} value={r.name}>
                  {r.name}
                </option>
              ))}
            </select>
          </div>

          {/* 원형 운동 종목 레일 (인기 종목 + 기타 묶음) */}
          {seg !== 'mine' && (
            <div className="cl-sport-rail no-scrollbar" role="group" aria-label="운동 종목 필터">
              {railSports.map((code) => {
                const active = sportFilter === code;
                const liked = likes.includes(code);
                const label = code === 'ALL' ? '전체' : code === OTHER_SPORT_CODE ? '기타' : sportName(code);
                return (
                  <button
                    key={code}
                    type="button"
                    className={`cl-rail-item${active ? ' on' : ''}${liked ? ' liked' : ''}`}
                    onClick={() => setSportFilter(code)}
                  >
                    <span className="cl-rail-circle">
                      {code === 'ALL' ? (
                        <span className="cl-rail-all">ALL</span>
                      ) : code === OTHER_SPORT_CODE ? (
                        <span className="cl-rail-all">···</span>
                      ) : (
                        <SportIcon code={code} size={22} color={active ? '#fff' : '#0f6e7e'} />
                      )}
                    </span>
                    <strong>{label}</strong>
                  </button>
                );
              })}
            </div>
          )}

          {/* 탭 1: 정기 모임 (주력) */}
          {seg === 'clubs' && (
            <>
              <div className="cl-subfilter-row">
                <button type="button" className={`cl-pill${sortBy === 'rec' ? ' on' : ''}`} onClick={() => setSortBy('rec')}>
                  추천순
                </button>
                <button type="button" className={`cl-pill${sortBy === 'popular' ? ' on' : ''}`} onClick={() => setSortBy('popular')}>
                  인기순
                </button>
                <button type="button" className={`cl-pill${sortBy === 'recruiting' ? ' on' : ''}`} onClick={() => setSortBy('recruiting')}>
                  일정 모집 중
                </button>
              </div>

              <div className="cl-list">
                {filteredClubs.map((club) => (
                  <ClubCard
                    key={club.id}
                    club={club}
                    here={here}
                    sportName={sportName}
                    onOpen={() => clubModel.setOpenClubId(club.id)}
                  />
                ))}
              </div>

              {!filteredClubs.length && (
                <div className="cl-empty">
                  <strong>조건에 맞는 정기 모임이 아직 없어요</strong>
                  <p>필터를 바꾸거나 첫 정기 모임을 직접 만들어 보세요.</p>
                  <div className="cl-empty-btns">
                    <button type="button" className="btn-ghost" onClick={() => { setSportFilter('ALL'); setRegionFilter(''); setQuery(''); setSortBy('rec'); }}>
                      필터 초기화
                    </button>
                    <button type="button" className="btn-primary" onClick={() => clubModel.openCreateClub({ sport: sportFilter !== 'ALL' && sportFilter !== OTHER_SPORT_CODE ? sportFilter : 'RUNNING' })}>
                      + 정기 모임 만들기
                    </button>
                  </div>
                </div>
              )}
            </>
          )}

          {/* 탭 2: 일정 · 즉석 모임 통합 피드 */}
          {seg === 'sessions' && (
            <>
              <div className="cl-subfilter-row">
                <button type="button" className={`cl-pill${sessionKind === 'all' ? ' on' : ''}`} onClick={() => setSessionKind('all')}>
                  전체 ({unifiedSessions.length})
                </button>
                <button type="button" className={`cl-pill${sessionKind === 'regular' ? ' on' : ''}`} onClick={() => setSessionKind('regular')}>
                  정기 모임 일정
                </button>
                <button type="button" className={`cl-pill${sessionKind === 'instant' ? ' on' : ''}`} onClick={() => setSessionKind('instant')}>
                  즉석 모임
                </button>
              </div>

              <div className="cl-sess-feed">
                {unifiedSessions.map((item) => {
                  const parts = dateBlockParts(item.date);
                  const dText = here && item.lat != null ? formatDistanceKm(haversineKm(here.lat, here.lng, item.lat, item.lng)) : '';
                  return (
                    <button
                      key={`${item.kind}-${item.id}`}
                      type="button"
                      className="cl-feed-card"
                      onClick={() => (item.kind === 'club' ? clubModel.setOpenClubId(item.clubId) : openGroup(item.id))}
                    >
                      <span className="cl-feed-source">
                        <span className={`cl-badge ${item.kind === 'instant' ? 'light' : 'reg'}`}>{item.badge}</span>
                        <span>{item.sourceLabel}</span>
                        {dText && <b className="cl-feed-dist">{dText}</b>}
                      </span>
                      <div className="cl-feed-main">
                        <div className="cl-date-box">
                          <small>{parts.month}</small>
                          <b>{parts.day}</b>
                          <span>{parts.weekday}</span>
                        </div>
                        <div className="cl-sess-body">
                          <strong className="cl-sess-title">{item.title}</strong>
                          <p className="cl-sess-meta">
                            <b style={{ color: item.statusColor }}>{item.statusLabel}</b>
                            <span>🕒 {item.start}</span>
                            <span>👥 {item.count}/{item.max}명</span>
                          </p>
                          <p className="cl-sess-place">📍 {item.placeName}</p>
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>

              {!unifiedSessions.length && (
                <div className="cl-empty">
                  <strong>예정된 일정이나 즉석 모임이 없어요</strong>
                  <p>지금 바로 즉석 모임을 열어 이웃과 함께 운동해 보세요.</p>
                  <button type="button" className="btn-primary" onClick={() => createGroup(null, sportFilter !== 'ALL' && sportFilter !== OTHER_SPORT_CODE ? sportFilter : '')}>
                    + 즉석 모임 만들기
                  </button>
                </div>
              )}
            </>
          )}

          {/* 탭 3: 내 모임 (가입한 정기 모임 + 내 즉석 모임 + 지난 모임) */}
          {seg === 'mine' && (
            <div className="cl-mine-wrap">
              <div className="cl-mine-sec">
                <h2>가입한 정기 모임 ({myClubs.length})</h2>
                {myClubs.length ? (
                  <div className="cl-list">
                    {myClubs.map((c) => (
                      <ClubCard key={c.id} club={c} here={here} sportName={sportName} onOpen={() => clubModel.setOpenClubId(c.id)} />
                    ))}
                  </div>
                ) : (
                  <p className="cl-empty-note">아직 가입한 정기 모임이 없어요. 관심 있는 정기 모임에 가입하거나 직접 만들어 보세요.</p>
                )}
              </div>

              <div className="cl-mine-sec">
                <h2>참여 중인 즉석 모임 ({myInstant.length})</h2>
                {myInstant.length ? (
                  <div className="cl-sess-feed">
                    {myInstant.map((g) => {
                      const parts = dateBlockParts(g.date);
                      return (
                        <button key={g.id} type="button" className="cl-feed-card" onClick={() => openGroup(g.id)}>
                          <div className="cl-feed-main">
                            <div className="cl-date-box">
                              <small>{parts.month}</small>
                              <b>{parts.day}</b>
                              <span>{parts.weekday}</span>
                            </div>
                            <div className="cl-sess-body">
                              <strong className="cl-sess-title">{g.title}</strong>
                              <p className="cl-sess-meta">
                                <span>🕒 {g.start}</span>
                                <span>👥 {joined(g).length}/{g.max}명</span>
                              </p>
                              <p className="cl-sess-place">📍 {g.place.name}</p>
                            </div>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                ) : (
                  <p className="cl-empty-note">참여 중인 즉석 모임이 없어요.</p>
                )}
              </div>

              {pastInstant.length > 0 && (
                <div className="cl-mine-sec">
                  <h2>지난 모임 기록 ({pastInstant.length})</h2>
                  <div className="cl-sess-feed">
                    {pastInstant.slice(0, 5).map((g) => {
                      const parts = dateBlockParts(g.date);
                      return (
                        <button key={g.id} type="button" className="cl-feed-card cl-past" onClick={() => openGroup(g.id)}>
                          <div className="cl-feed-main">
                            <div className="cl-date-box">
                              <small>{parts.month}</small>
                              <b>{parts.day}</b>
                              <span>{parts.weekday}</span>
                            </div>
                            <div className="cl-sess-body">
                              <strong className="cl-sess-title">{g.title}</strong>
                              <p className="cl-sess-place">📍 {g.place.name} · 종료됨</p>
                            </div>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        {/* 우측 하단 + FAB (스크롤 시 살짝 축소되어 카드 가림 최소화) */}
        <button
          type="button"
          className={`cl-fab${wide ? ' wide' : ''}${fabDim && !wide ? ' dim' : ''}`}
          aria-label="모임 만들기"
          onClick={() => setFabSheet(true)}
        >
          <span aria-hidden="true">+</span>
          {wide && <b>모임 만들기</b>}
        </button>
      </section>

      {/* + FAB 클릭 시 유형 선택 바텀시트 */}
      {fabSheet && (
        <Modal title="어떤 모임을 만들까요?" onClose={() => setFabSheet(false)} className="cl-choose-modal">
          <div className="cl-choose-list">
            <button
              type="button"
              className="cl-choose-card primary"
              onClick={() => {
                setFabSheet(false);
                clubModel.openCreateClub({
                  sport: sportFilter !== 'ALL' && sportFilter !== OTHER_SPORT_CODE ? sportFilter : 'RUNNING',
                  regionName: regionFilter || undefined,
                });
              }}
            >
              <span className="cl-choose-ico">🏅</span>
              <div>
                <strong>정기 모임 만들기 <em>추천</em></strong>
                <p>동네 이웃과 매주·격주로 꾸준히 운동하고 반복 일정을 열어요</p>
              </div>
              <span className="cl-choose-arrow">›</span>
            </button>

            <button
              type="button"
              className="cl-choose-card"
              onClick={() => {
                setFabSheet(false);
                createGroup(null, sportFilter !== 'ALL' && sportFilter !== OTHER_SPORT_CODE ? sportFilter : '');
              }}
            >
              <span className="cl-choose-ico">⚡</span>
              <div>
                <strong>즉석 모임 만들기</strong>
                <p>오늘·이번 주 1회성 번개 운동 멤버를 빠르게 모집해요</p>
              </div>
              <span className="cl-choose-arrow">›</span>
            </button>
          </div>
        </Modal>
      )}

      {accountOpen && groupModel.user && !groupModel.local && (
        <AccountDialog
          user={groupModel.user}
          onSave={groupModel.updateInterests}
          onLogout={groupModel.logout}
          onClose={() => setAccountOpen(false)}
        />
      )}
    </>
  );
}
