// 프로필 탭 (벤토 그리드): 내가 들어가 있는 정기 모임 -> 내가 참여했던/예정 일정 -> 저장한 장소.
import { useState } from 'react';
import AccountDialog from '../../components/AccountDialog.jsx';
import { SavedList } from '../../components/SavedTab.jsx';
import SportIcon from '../../components/SportIcon.jsx';
import GroupCard from '../groups/GroupCard.jsx';
import { myActiveGroups, myPastGroups } from '../groups/logic.js';
import './profile.css';

export default function ProfileTab({
  model,
  clubModel,
  saved,
  byKey,
  ctx,
  onOpen,
  onToggle,
  onGoMap,
  onGoGroups,
  onOpenClub,
  onSettings,
}) {
  const [schedTab, setSchedTab] = useState('past'); // past | active
  const [accountOpen, setAccountOpen] = useState(false);
  const { groups, me, now, sportName, openGroup, user, local } = model;
  const active = myActiveGroups(groups, me, now);
  const past = myPastGroups(groups, me, now);
  const myClubs = (clubModel?.clubs || []).filter((c) => ['HOST', 'JOINED', 'PENDING'].includes(c.myStatus));
  const name = user?.nickname || '손님';
  const schedList = schedTab === 'active' ? active : past;

  return (
    <>
      <section className="tab-screen saved profile pf-bento-page">
        <div className="tab-head pf-head">
          <span className="pf-avatar" style={{ background: user?.color || '#0f6e7e' }}>{name[0]}</span>
          <div className="pf-who">
            <h1>{name}{local ? '' : '님'}</h1>
            <p>{local ? '둘러보기 체험 모드' : '내 운동 모임과 활동 기록'}</p>
          </div>
          <div className="pf-actions">
            {local ? (
              <button type="button" className="btn-ghost" onClick={model.logout}>로그인</button>
            ) : (
              <button type="button" className="btn-ghost" onClick={() => setAccountOpen(true)}>내 계정</button>
            )}
            <button type="button" className="btn-ghost" onClick={onSettings}>설정</button>
          </div>
        </div>

        <div className="tab-body no-scrollbar pf-bento-body">
          {/* 벤토 1: 내가 들어가 있는 정기 모임 (Hero Full Card) */}
          <section className="pf-bento-card pf-bento-hero" aria-label="내가 들어가 있는 모임">
            <div className="pf-bento-head">
              <div>
                <span className="pf-bento-eyebrow">MY CLUBS</span>
                <h2>내가 들어가 있는 모임 <em>{myClubs.length}</em></h2>
              </div>
              <button type="button" className="pf-bento-more" onClick={onGoGroups}>
                더보기 ›
              </button>
            </div>
            {myClubs.length > 0 ? (
              <div className="pf-club-grid">
                {myClubs.map((club) => (
                  <button
                    key={club.id}
                    type="button"
                    className="pf-club-tile"
                    onClick={() => onOpenClub?.(club.id)}
                  >
                    <span className={`pf-club-thumb${club.coverImage ? ' has-img' : ''}`}>
                      {club.coverImage ? (
                        <img src={club.coverImage} alt={club.title} />
                      ) : (
                        <SportIcon code={club.sport} size={24} color="#0f6e7e" />
                      )}
                    </span>
                    <div className="pf-club-info">
                      <strong>{club.title}</strong>
                      <small>
                        {club.regionName} · {club.memberCount}명
                        {club.myStatus === 'PENDING' ? ' · 승인대기' : club.myStatus === 'HOST' ? ' · 모임장' : ''}
                      </small>
                    </div>
                  </button>
                ))}
              </div>
            ) : (
              <div className="pf-bento-empty">
                <p>아직 가입한 정기 모임이 없어요.</p>
                <button type="button" className="btn-primary pf-sm-cta" onClick={onGoGroups}>
                  정기 모임 둘러보기
                </button>
              </div>
            )}
          </section>

          {/* 벤토 2: 요약 2열 타일 (참여했던 일정 / 참여 예정 일정) */}
          <div className="pf-bento-row2">
            <button
              type="button"
              className={`pf-stat-tile${schedTab === 'past' ? ' on' : ''}`}
              onClick={() => setSchedTab('past')}
            >
              <span className="pf-stat-label">참여했던 일정</span>
              <strong className="pf-stat-num">{past.length}<small>건</small></strong>
              <span className="pf-stat-sub">완료된 운동 기록</span>
            </button>
            <button
              type="button"
              className={`pf-stat-tile${schedTab === 'active' ? ' on' : ''}`}
              onClick={() => setSchedTab('active')}
            >
              <span className="pf-stat-label">참여 예정 일정</span>
              <strong className="pf-stat-num">{active.length}<small>건</small></strong>
              <span className="pf-stat-sub">다가오는 번개·정기</span>
            </button>
          </div>

          {/* 벤토 3: 선택한 일정 목록 */}
          <section className="pf-bento-card" aria-label="내 일정 기록">
            <div className="pf-bento-head">
              <h2>{schedTab === 'past' ? '내가 참여했던 일정' : '참여 예정 일정'} <em>{schedList.length}</em></h2>
              <button type="button" className="pf-bento-more" onClick={onGoGroups}>
                일정 찾기 ›
              </button>
            </div>
            {schedList.length > 0 ? (
              <div className="gm-list">
                {schedList.map((g) => (
                  <GroupCard key={g.id} g={g} now={now} sportName={sportName} onOpen={() => openGroup(g.id)} />
                ))}
              </div>
            ) : (
              <p className="pf-bento-muted">
                {schedTab === 'past'
                  ? '아직 완료된 운동 일정 기록이 없어요. 모임에 참여하면 여기에 차곡차곡 쌓여요.'
                  : '예정된 일정이 없어요. 모임 탭에서 다가오는 일정에 참여해 보세요.'}
              </p>
            )}
          </section>

          {/* 벤토 4: 저장한 장소 */}
          <section className="pf-bento-card" aria-label="저장한 장소">
            <div className="pf-bento-head">
              <div>
                <span className="pf-bento-eyebrow">SAVED PLACES</span>
                <h2>저장한 장소 <em>{saved.length}</em></h2>
              </div>
              <button type="button" className="pf-bento-more" onClick={onGoMap}>
                지도에서 보기 ›
              </button>
            </div>
            <SavedList saved={saved} byKey={byKey} ctx={ctx} onOpen={onOpen} onToggle={onToggle} onGoMap={onGoMap} />
          </section>
        </div>
      </section>
      {accountOpen && user && !local && (
        <AccountDialog user={user} onSave={model.updateInterests} onLogout={model.logout} onClose={() => setAccountOpen(false)} />
      )}
    </>
  );
}
