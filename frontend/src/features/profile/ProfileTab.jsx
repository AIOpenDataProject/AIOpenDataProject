// 프로필 탭 (예전 '저장' 탭 자리). 안쪽 탭: 저장한 장소 / 참여 중 / 참여했던.
// - 저장한 장소: 예전 저장 탭 목록(SavedList)
// - 참여 중: 내가 만들었거나 참여 중이고 아직 끝나지 않은 모임
// - 참여했던: 끝날 때까지 참여했거나 내가 만든 지난 모임 (모임 탭의 '지난 모임'과 같은 기준)
// 모임 기록은 서버 GROUP_MEMBER(참여·나간 시각)에서 오고, 둘러보기는 이 브라우저 탭의 체험 기록만 보인다.
import { useState } from 'react';
import AccountDialog from '../../components/AccountDialog.jsx';
import { SavedList } from '../../components/SavedTab.jsx';
import GroupCard from '../groups/GroupCard.jsx';
import { myActiveGroups, myPastGroups } from '../groups/logic.js';
import './profile.css';

<<<<<<< Updated upstream
const INNER = [['saved', '저장한 장소'], ['active', '참여 중'], ['past', '참여했던']];

export default function ProfileTab({ model, saved, byKey, ctx, onOpen, onToggle, onGoMap, onGoGroups, onSettings }) {
  const [inner, setInner] = useState('saved');
=======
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
}) {
  const [schedTab, setSchedTab] = useState('past'); // past | active
>>>>>>> Stashed changes
  const [accountOpen, setAccountOpen] = useState(false);
  const { groups, me, now, sportName, openGroup, user, local } = model;
  const active = myActiveGroups(groups, me, now);
  const past = myPastGroups(groups, me, now);
  const counts = { saved: saved.length, active: active.length, past: past.length };
  const name = user?.nickname || '손님';
<<<<<<< Updated upstream
  const list = inner === 'active' ? active : past;
  return <>
    <section className="tab-screen saved profile">
      <div className="tab-head pf-head">
        <span className="pf-avatar" style={{ background: user?.color || '#0f6e7e' }}>{name[0]}</span>
        <div className="pf-who">
          <h1>{name}{local ? '' : '님'}</h1>
          <p>{local ? '로그인 없이 둘러보는 중이에요' : '내 저장 장소와 모임 기록'}</p>
=======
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
          </div>
>>>>>>> Stashed changes
        </div>
        <div className="pf-actions">
          {local ? <button type="button" className="btn-ghost" onClick={model.logout}>로그인</button>
            : <button type="button" className="btn-ghost" onClick={() => setAccountOpen(true)}>내 계정</button>}
          {/* 설정 화면은 지민 담당(⑧). 여기서는 버튼 자리만 두고 onSettings 로 연결한다. */}
          <button type="button" className="btn-ghost" onClick={onSettings}>설정</button>
        </div>
      </div>
      <div className="tab-body no-scrollbar">
        <div className="gm-seg pf-seg" role="tablist">
          {INNER.map(([id, label]) => (
            <button type="button" key={id} role="tab" className={inner === id ? 'on' : ''} aria-selected={inner === id} onClick={() => setInner(id)}>
              {label} <span className="pf-count">{counts[id]}</span>
            </button>
          ))}
        </div>
        {local && inner !== 'saved' && <p className="gm-note pf-guest">둘러보기 체험 기록이에요. 이 브라우저 탭을 닫으면 사라져요. 로그인하면 기록이 남아요.</p>}
        {inner === 'saved' ? (
          <SavedList saved={saved} byKey={byKey} ctx={ctx} onOpen={onOpen} onToggle={onToggle} onGoMap={onGoMap} />
        ) : <>
          {model.loading && <p className="gm-note" role="status">모임을 불러오고 있어요.</p>}
          <div className="gm-list">{list.map((g) => <GroupCard key={g.id} g={g} now={now} sportName={sportName} onOpen={() => openGroup(g.id)} />)}</div>
          {!list.length && !model.loading && <div className="empty">
            {inner === 'active' ? <>참여 중인 모임이 없어요.<br />모임 탭에서 함께할 모임을 찾아보세요.</>
              : <>아직 참여했던 모임이 없어요.<br />참여한 모임이 끝나면 여기에 기록돼요.</>}<br />
            <button type="button" className="btn-primary" style={{ marginTop: 18, padding: '0 22px' }} onClick={onGoGroups}>모임 둘러보기</button>
          </div>}
          {inner === 'past' && !!list.length && <p className="gm-note">모임이 끝날 때까지 참여했거나 내가 만든 모임이에요. 중간에 참여를 취소한 모임과 취소된 모임은 빠져요.</p>}
        </>}
      </div>
    </section>
    {accountOpen && user && !local && <AccountDialog user={user} onSave={model.updateInterests} onLogout={model.logout} onClose={() => setAccountOpen(false)} />}
  </>;
}
