// 정기 모임 상세 화면 (모바일 1단 퍼스트 + 4단 퀵액션 + 성장 미션 + 일정/멤버/승인제 + FLO 날씨·거리·시설·편의시설 연동)
import { useState } from 'react';
import Icon, { ICON } from '../../components/Icon.jsx';
import Modal from '../../components/Modal.jsx';
import SportIcon from '../../components/SportIcon.jsx';
import { keyOf } from '../../lib/logic.js';
import GroupMiniMap from '../groups/GroupMiniMap.jsx';
import ClubForm from './ClubForm.jsx';
import ClubSessionForm from './ClubSessionForm.jsx';
import ClubShareSheet from './ClubShareSheet.jsx';
import { dateBlockParts, formatDistanceKm, haversineKm } from './sportGroups.js';

export default function ClubDetail({
  club,
  here,
  weather,
  items,
  sportName,
  clubModel,
  toast,
  onClose,
  onOpenPlace,
  onShowMap,
  onShowPoint,
}) {
  const [tab, setTab] = useState('home'); // home | sessions | members
  const [shareOpen, setShareOpen] = useState(false);
  const [sessionFormOpen, setSessionFormOpen] = useState(false);
  const [editOpen, setEditOpen] = useState(false);
  const [joinOpen, setJoinOpen] = useState(false);

  // 가입 신청 시트 상태
  const [joinAnswer, setJoinAnswer] = useState('');
  const [joinAge, setJoinAge] = useState('');
  const [joinGender, setJoinGender] = useState('F');
  const [joinBio, setJoinBio] = useState('');
  const [joinWarn, setJoinWarn] = useState('');

  const isHost = club.myStatus === 'HOST';
  const canManageClub = isHost && club.hostId === clubModel.me;
  const isJoined = isHost || club.myStatus === 'JOINED';
  const isPending = club.myStatus === 'PENDING';
  const memberLimitSuffix = club.maxMembers == null ? '' : `/${club.maxMembers}`;
  const memberCountLabel = `${club.memberCount}${memberLimitSuffix}명`;
  const sessions = club.sessions || [];
  const pendingCount = (club.pendingMembers || []).length;

  const linkedItem =
    (club.homePlaceId && items.find((it) => it.place_id === club.homePlaceId)) ||
    (club.homePlaceName && items.find((it) => it.name === club.homePlaceName));
  const spot = club.homeSpot || (linkedItem ? { lat: linkedItem.lat, lng: linkedItem.lng, name: linkedItem.name } : null);
  const distKm = here && spot ? haversineKm(here.lat, here.lng, spot.lat, spot.lng) : null;
  const distText = formatDistanceKm(distKm);

  const genderBadge = club.genderLimit === 'F' ? '여성' : club.genderLimit === 'M' ? '남성' : '';
  const needJoinSheet = club.joinMode === 'APPROVAL' || club.strictCondition;

  const handleDeleteClub = async () => {
    if (!canManageClub || clubModel.busy) return;

    const confirmed = window.confirm(
      `‘${club.title}’ 모임을 삭제할까요?\n연결된 일정, 멤버 정보, 초대 코드도 함께 삭제돼요.`,
    );
    if (!confirmed) return;

    try {
      await clubModel.deleteClub(club.id);
      toast?.('모임을 삭제했어요.');
    } catch (err) {
      toast?.(err.message);
    }
  };

  const handleRemoveMember = async (userId, name) => {
    if (!canManageClub || clubModel.busy) return;
    if (!window.confirm(`‘${name}’ 님을 모임에서 추방할까요?`)) return;

    try {
      await clubModel.removeMember(club.id, userId);
      toast?.('멤버를 추방했어요.');
    } catch (err) {
      toast?.(err.message);
    }
  };

  const handleJoinClick = async () => {
    if (needJoinSheet) {
      setJoinWarn('');
      setJoinOpen(true);
      return;
    }
    await clubModel.joinClub(club.id, {});
  };

  const submitJoinSheet = async () => {
    setJoinWarn('');
    try {
      await clubModel.joinClub(club.id, {
        answer: joinAnswer,
        age: joinAge ? Number(joinAge) : null,
        gender: club.strictCondition && club.genderLimit !== 'ALL' ? joinGender : null,
        bio: joinBio,
      });
      setJoinOpen(false);
    } catch (err) {
      setJoinWarn(err.message);
    }
  };

  const renderSessionCard = (s) => {
    const parts = dateBlockParts(s.date);
    const masked = s.membersOnly && !isJoined;
    const isFull = s.status === 'FULL' || s.memberCount >= s.max;
    return (
      <div key={s.id} className="cl-sess-card">
        <div className="cl-date-box">
          <small>{parts.month}</small>
          <b>{parts.day}</b>
          <span>{parts.weekday}</span>
        </div>
        <div className="cl-sess-body">
          <div className="cl-sess-badges">
            <span className={`cl-badge ${s.sessionType === 'LIGHTNING' ? 'light' : 'reg'}`}>
              {s.sessionType === 'LIGHTNING' ? '번개' : '정기'}
            </span>
            <span className={`cl-badge ${isFull ? 'full' : 'open'}`}>
              {isFull ? '마감' : '모집중'}
            </span>
          </div>
          <strong className="cl-sess-title">
            {masked ? '🔒 모임에만 공개된 일정이에요.' : s.title}
          </strong>
          <p className="cl-sess-meta">
            <span>🕒 {s.start}</span>
            <span>👥 {s.memberCount}/{s.max}명</span>
            {!masked && (s.meet?.name || club.homePlaceName) && (
              <span>📍 {s.meet?.name || club.homePlaceName}</span>
            )}
          </p>
        </div>
        {isJoined && (
          <button
            type="button"
            className={`cl-sess-btn${s.joinedByMe ? ' joined' : ''}`}
            disabled={!s.joinedByMe && isFull}
            onClick={() => clubModel.toggleJoinSession(club.id, s.id)}
          >
            {s.joinedByMe ? '참여중' : isFull ? '마감' : '참여'}
          </button>
        )}
      </div>
    );
  };

  return (
    <div className="overlay detail cl-detail" role="dialog" aria-label="정기 모임 상세">
      <div className="topbar">
        <button type="button" className="icon-btn" aria-label="뒤로" onClick={onClose}>
          <Icon path={ICON.back} size={21} />
        </button>
        <div className="topbar-title">정기 모임</div>
        <button type="button" className="cl-top-share" onClick={() => setShareOpen(true)}>
          공유
        </button>
      </div>

      <div className="detail-body no-scrollbar cl-detail-body">
        {/* 상단 프로필 헤더 */}
        <div className="cl-hero">
          <span className={`cl-hero-thumb${club.coverImage ? ' has-img' : ''}`}>
            {club.coverImage ? (
              <img src={club.coverImage} alt={`${club.title} 대표 사진`} />
            ) : (
              <SportIcon code={club.sport} size={34} color="#14532d" />
            )}
          </span>
          <div className="cl-hero-info">
            <div className="cl-hero-badges">
              <span className="cl-pill-static">{club.regionName}</span>
              <span className="cl-pill-static">{sportName(club.sport)}</span>
              <span className="cl-pill-static">
                {club.ageLabel || '누구나'}
                {genderBadge ? ` · ${genderBadge}` : ''}
              </span>
              {club.joinMode === 'APPROVAL' && <span className="cl-pill-teal">승인제</span>}
            </div>
            <h1>{club.title}</h1>
            <p className="cl-hero-sub">
              멤버 <b>{club.memberCount}</b>{memberLimitSuffix}명
              {club.scheduleText && ` · ${club.scheduleText}`}
              {distText && ` · ${distText}`}
            </p>
          </div>
        </div>

        {/* 당근식 4단 퀵액션 바 */}
        <div className="cl-quickbar">
          <button type="button" onClick={() => (isJoined ? setSessionFormOpen(true) : setTab('sessions'))}>
            <span className="cl-q-ico">📅</span>
            <span>{isJoined ? '일정 열기' : '일정 보기'}</span>
          </button>
          <button
            type="button"
            onClick={() => {
              if (linkedItem) onOpenPlace(keyOf(linkedItem));
              else if (spot) { onClose(); onShowPoint(spot); }
              else toast?.('등록된 자주 가는 장소가 없어요');
            }}
          >
            <span className="cl-q-ico">📍</span>
            <span>장소·편의</span>
          </button>
          <button type="button" onClick={() => setShareOpen(true)}>
            <span className="cl-q-ico">🔗</span>
            <span>초대·공유</span>
          </button>
          <button type="button" onClick={() => (isHost ? setEditOpen(true) : setTab('members'))}>
            <span className="cl-q-ico">{isHost ? '⚙️' : '👥'}</span>
            <span>{isHost ? '모임 관리' : '멤버'}</span>
          </button>
        </div>

        {/* 모임장 성장 미션 카드 (생성 직후 일정 없을 때) */}
        {isHost && sessions.length === 0 && (
          <button type="button" className="cl-mission" onClick={() => setSessionFormOpen(true)}>
            <span className="cl-mission-ico">✨</span>
            <div>
              <small>모임 시작 미션</small>
              <strong>첫 정기 일정을 등록해 보세요</strong>
            </div>
            <span className="cl-mission-arrow">›</span>
          </button>
        )}

        {/* 모임 내 3단 탭 */}
        <div className="cl-tabs" role="tablist">
          <button type="button" role="tab" aria-selected={tab === 'home'} className={tab === 'home' ? 'on' : ''} onClick={() => setTab('home')}>
            홈
          </button>
          <button type="button" role="tab" aria-selected={tab === 'sessions'} className={tab === 'sessions' ? 'on' : ''} onClick={() => setTab('sessions')}>
            일정 <em>{sessions.length}</em>
          </button>
          <button type="button" role="tab" aria-selected={tab === 'members'} className={tab === 'members' ? 'on' : ''} onClick={() => setTab('members')}>
            멤버 <em>{club.memberCount}</em>
            {isHost && pendingCount > 0 && <b className="cl-dot-badge">{pendingCount}</b>}
          </button>
        </div>

        {tab === 'home' && (
          <div className="cl-tab-panel">
            <section className="cl-box">
              <h2>모임 소개</h2>
              <p className="cl-text">{club.desc || '등록된 모임 소개가 아직 없어요.'}</p>
              <div className="cl-cond-summary">
                <span>🎯 대상: {club.ageLabel || '누구나'}{genderBadge ? ` (${genderBadge})` : ''}{club.strictCondition ? ' · 조건 제한' : ' · 추천 기준'}</span>
                <span>🚪 가입: {club.joinMode === 'APPROVAL' ? '모임장 승인 후 가입' : '바로 가입'}</span>
              </div>
            </section>

            {/* FLO 차별화: 자주 모이는 장소 + 실시간 날씨 + 거리 + 주차장/화장실 편의시설 연결 */}
            <section className="cl-box">
              <div className="cl-box-head">
                <h2>자주 모이는 장소</h2>
                {weather && (
                  <span className="cl-weather-pill">
                    {weather.temp != null ? `${Math.round(weather.temp)}°` : ''} {weather.condition || weather.label || '실시간 날씨'}
                  </span>
                )}
              </div>
              <p className="cl-place-name">
                {club.homePlaceName || `${club.regionName} 일대 (반경 ${club.radiusKm || 5}km)`}
                {distText && <em> · 내 위치에서 {distText}</em>}
              </p>
              {spot && <GroupMiniMap lat={spot.lat} lng={spot.lng} label={club.homePlaceName || club.regionName} />}
              <div className="cl-place-actions">
                {linkedItem && (
                  <button type="button" className="btn-ghost" onClick={() => onOpenPlace(keyOf(linkedItem))}>
                    시설 상세 · 주차장/화장실
                  </button>
                )}
                {spot && (
                  <button
                    type="button"
                    className="btn-ghost"
                    onClick={() => {
                      onClose();
                      if (linkedItem) onShowMap(keyOf(linkedItem));
                      else onShowPoint(spot);
                    }}
                  >
                    큰 지도에서 보기
                  </button>
                )}
              </div>
            </section>

            <section className="cl-box">
              <div className="cl-box-head">
                <h2>다가오는 일정 ({sessions.length})</h2>
                <button type="button" className="cl-more-link" onClick={() => setTab('sessions')}>
                  전체보기 ›
                </button>
              </div>
              {sessions.length ? (
                <div className="cl-sess-list">{sessions.slice(0, 3).map(renderSessionCard)}</div>
              ) : (
                <p className="cl-empty-note">예정된 일정이 아직 없어요. {isJoined ? '첫 정기 일정을 열어 보세요!' : ''}</p>
              )}
            </section>
          </div>
        )}

        {tab === 'sessions' && (
          <div className="cl-tab-panel">
            {isJoined && (
              <button type="button" className="btn-primary cl-full-btn" onClick={() => setSessionFormOpen(true)}>
                + 정기 · 번개 일정 만들기 (반복 등록 지원)
              </button>
            )}
            <div className="cl-sess-list">
              {sessions.length ? (
                sessions.map(renderSessionCard)
              ) : (
                <div className="cl-box">
                  <p className="cl-empty-note">등록된 일정이 없어요.</p>
                </div>
              )}
            </div>
          </div>
        )}

        {tab === 'members' && (
          <div className="cl-tab-panel">
            {isHost && pendingCount > 0 && (
              <section className="cl-box cl-pending-box">
                <h2>가입 승인 대기 ({pendingCount}명)</h2>
                <div className="cl-pending-list">
                  {club.pendingMembers.map((m) => {
                    const u = clubModel.profileOf(m.userId);
                    return (
                      <div key={m.userId} className="cl-pending-item">
                        <div className="cl-pending-top">
                          <i className="cl-avatar" style={{ background: u.color }}>{u.name[0]}</i>
                          <div>
                            <strong>{u.name}</strong>
                            <small>
                              {m.age ? `${m.age}세` : ''}
                              {m.gender ? ` · ${m.gender === 'F' ? '여성' : '남성'}` : ''}
                            </small>
                          </div>
                        </div>
                        {m.answer && <p className="cl-pending-answer">"{m.answer}"</p>}
                        <div className="cl-pending-btns">
                          <button
                            type="button"
                            className="btn-ghost"
                            disabled={clubModel.busy}
                            onClick={() => clubModel.reviewApplicant(club.id, m.userId, 'REJECT')}
                          >
                            거절
                          </button>
                          <button
                            type="button"
                            className="btn-primary"
                            disabled={clubModel.busy}
                            onClick={() => clubModel.reviewApplicant(club.id, m.userId, 'APPROVE')}
                          >
                            승인하기
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>
            )}

            <section className="cl-box">
              <h2>모임 멤버 ({club.memberCount}명)</h2>
              <div className="cl-member-list">
                {(club.members || []).map((m) => {
                  const u = clubModel.profileOf(m.userId);
                  return (
                    <div key={m.userId} className="cl-member-row">
                      <i className="cl-avatar" style={{ background: u.color }}>{u.name[0]}</i>
                      <div>
                        <strong>
                          {u.name}
                          {m.role === 'HOST' && <em className="cl-role host">👑 모임장</em>}
                          {m.role === 'MANAGER' && <em className="cl-role mgr">운영진</em>}
                        </strong>
                        {m.bio && <small>{m.bio}</small>}
                      </div>
                      {canManageClub && m.userId !== club.hostId && m.role !== 'HOST' && (
                        <button
                          type="button"
                          className="cl-member-kick"
                          aria-label={`${u.name} 님 추방`}
                          disabled={clubModel.busy}
                          onClick={() => handleRemoveMember(m.userId, u.name)}
                        >
                          추방
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            </section>
          </div>
        )}
      </div>

      {/* 하단 고정 액션 바 */}
      <div className="bottom-bar gm-bottom">
        {isHost ? (
          <div className="gm-row">
            <button type="button" className="btn-ghost" onClick={() => setEditOpen(true)}>
              조건 · 모임 관리
            </button>
            <button type="button" className="btn-primary" onClick={() => setSessionFormOpen(true)}>
              + 일정 열기
            </button>
          </div>
        ) : isJoined ? (
          <div className="gm-row">
            <button type="button" className="btn-ghost" disabled={clubModel.busy} onClick={() => clubModel.leaveClub(club.id)}>
              모임 탈퇴
            </button>
            <button type="button" className="btn-primary" onClick={() => setSessionFormOpen(true)}>
              + 번개 일정 열기
            </button>
          </div>
        ) : isPending ? (
          <button type="button" className="btn-ghost" disabled={clubModel.busy} onClick={() => clubModel.leaveClub(club.id)}>
            승인 대기 중 (신청 취소)
          </button>
        ) : (
          <button type="button" className="btn-primary" disabled={clubModel.busy} onClick={handleJoinClick}>
            {club.joinMode === 'APPROVAL'
              ? `가입 신청하기 (승인제 · ${memberCountLabel})`
              : `모임 가입하기 · ${memberCountLabel}`}
          </button>
        )}
      </div>

      {/* 가입 신청 모달 (승인제 / 조건 제한) */}
      {joinOpen && (
        <Modal
          title={club.joinMode === 'APPROVAL' ? '모임 가입 신청' : '가입 조건 확인'}
          onClose={() => setJoinOpen(false)}
          className="cl-modal"
          foot={
            <div className="modal-foot">
              <button type="button" className="btn-primary" disabled={clubModel.busy} onClick={submitJoinSheet}>
                {club.joinMode === 'APPROVAL' ? '가입 신청 보내기' : '조건 확인 후 바로 가입'}
              </button>
            </div>
          }
        >
          <div className="cl-form">
            {club.strictCondition && (
              <div className="cl-tip-box">
                <strong>이 모임은 조건 제한이 있어요</strong>
                <p>
                  대상: {club.ageLabel || '누구나'}
                  {genderBadge ? ` · ${genderBadge} 전용` : ''}
                </p>
              </div>
            )}
            {club.strictCondition && (club.ageMin != null || club.ageMax != null) && (
              <label className="cl-field">
                <span>나이 (만 나이)</span>
                <input
                  className="cl-input"
                  type="number"
                  min={10}
                  max={99}
                  value={joinAge}
                  placeholder="예: 27"
                  onChange={(e) => setJoinAge(e.target.value)}
                />
              </label>
            )}
            {club.strictCondition && club.genderLimit !== 'ALL' && (
              <div className="cl-field">
                <span>성별</span>
                <div className="cl-seg-two">
                  <button type="button" className={joinGender === 'F' ? 'on' : ''} onClick={() => setJoinGender('F')}>여성</button>
                  <button type="button" className={joinGender === 'M' ? 'on' : ''} onClick={() => setJoinGender('M')}>남성</button>
                </div>
              </div>
            )}
            {club.joinMode === 'APPROVAL' && (
              <label className="cl-field">
                <span>모임장 질문: {club.joinQuestion || '간단한 자기소개를 남겨 주세요.'}</span>
                <textarea
                  className="cl-input"
                  rows={3}
                  maxLength={300}
                  value={joinAnswer}
                  placeholder="답변을 입력하면 모임장이 확인 후 승인해 드려요."
                  onChange={(e) => setJoinAnswer(e.target.value)}
                />
              </label>
            )}
            <label className="cl-field">
              <span>한줄 자기소개 (선택)</span>
              <input
                className="cl-input"
                value={joinBio}
                maxLength={80}
                placeholder="예: 주 2회 퇴근 후 운동하고 싶어요!"
                onChange={(e) => setJoinBio(e.target.value)}
              />
            </label>
            {joinWarn && <p className="gm-warn" role="alert">{joinWarn}</p>}
          </div>
        </Modal>
      )}

      {shareOpen && (
        <ClubShareSheet club={club} sportName={sportName} toast={toast} onClose={() => setShareOpen(false)} />
      )}

      {sessionFormOpen && (
        <ClubSessionForm
          club={club}
          busy={clubModel.busy}
          onSave={(form) => clubModel.createClubSessions(club.id, form)}
          onClose={() => setSessionFormOpen(false)}
        />
      )}

      {editOpen && (
        <ClubForm
          initial={club}
          sportName={sportName}
          busy={clubModel.busy}
          onUpdate={clubModel.updateClub}
          onDelete={canManageClub ? handleDeleteClub : undefined}
          onDone={() => {
            setEditOpen(false);
            toast?.('모임 정보를 저장했어요.');
          }}
          onClose={() => setEditOpen(false)}
        />
      )}
    </div>
  );
}
