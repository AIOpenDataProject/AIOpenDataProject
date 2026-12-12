import { useState } from 'react';
import Icon, { ICON } from '../../components/Icon.jsx';
import SportIcon from '../../components/SportIcon.jsx';
import { keyOf } from '../../lib/logic.js';
import ShareSheet from '../../components/ShareSheet.jsx';
import GroupComments from './GroupComments.jsx';
import GroupMiniMap from './GroupMiniMap.jsx';
import { dateLabel, fmtM, isIn, joined, statusOf, STATUS } from './logic.js';

const CONFIRM = {
  cancel: ['번개 모임을 취소할까요? 참여자에게는 취소됨으로 보여요.', '번개 모임 취소'],
  leave: ['이 번개 모임 참여를 취소할까요?', '참여 취소'],
  regen: ['참여 코드를 새로 만들까요? 지금 코드로는 더 이상 참여할 수 없어요.', '새 코드 만들기'],
  end: ["번개 모임을 끝낼까요? '지난 번개 모임'으로 옮겨지고 다시 열 수 없어요.", '번개 모임 끝내기'],
};

function copy(text, okMsg, toast) {
  const fail = () => toast('문구를 길게 눌러 복사해 주세요');
  if (!navigator.clipboard) return fail();
  return navigator.clipboard.writeText(text).then(() => toast(okMsg), fail);
}

// 아래 고정 버튼: 내 처지(모임장/참여자/손님)와 모임 상태에 따라 달라진다
function guestAction(g, st, mine, codeOk, ask, actions) {
  if (st === 'CANCELLED') return { label: '취소된 번개 모임이에요' };
  if (st === 'COMPLETED') return { label: '종료된 번개 모임이에요' };
  if (st === 'IN_PROGRESS') return { label: '진행 중인 번개 모임이에요' };
  if (mine) return { label: '참여 취소', run: () => ask('leave'), ghost: true };
  if (st === 'FULL') return { label: `모집 완료 (정원 ${g.max}명)` };
  if (g.visibility === 'PRIVATE' && !codeOk) return { label: '참여 코드 입력하기', run: actions.code };
  return { label: `참여하기 · ${joined(g).length}/${g.max}명`, run: actions.join };
}

export default function GroupDetail({ g, me, now, items, sportName, codeOk, actions, toast, profile, busy, activity, onClose, onOpenPlace, onShowMap, onShowPoint }) {
  const [confirm, setConfirm] = useState('');
  const [shareOpen, setShareOpen] = useState(false);
  const st = statusOf(g, now);
  const [label, fg] = STATUS[st];
  const count = joined(g).length;
  const isHost = g.hostId === me;
  const mine = isIn(g, me);
  const priv = g.visibility === 'PRIVATE';
  const locked = ['IN_PROGRESS', 'COMPLETED', 'CANCELLED'].includes(st);
  const when = `${dateLabel(g.date)} ${g.start} 시작`;
  const invite = `[FLO] ${g.title}\n${when} · ${g.place.name}\n참여 코드: ${g.code}\n운동 모임 > 코드에서 입력해 주세요.`;
  const members = [...joined(g)].sort((a, b) => (b.role === 'HOST') - (a.role === 'HOST'));
  // 추천 목록에 있는 장소만 상세·지도로 이어 준다 (같은 장소의 다른 종목이어도 괜찮음)
  const item = items.find((it) => it.place_id === g.place.place_id && it.sport_code === g.sport)
    || items.find((it) => it.place_id === g.place.place_id);
  // 작은 지도 좌표: 지도에서 고른 위치는 그 좌표, 시설은 시설 좌표
  const spot = Number.isFinite(g.place.lat) ? g.place : item;
  const action = guestAction(g, st, mine, codeOk, setConfirm, actions);
  // 공유: 끝나거나 취소된 모임은 빼고, 초대 전용은 코드를 가진 모임장만
  const canShare = !['CANCELLED', 'COMPLETED'].includes(st) && (!priv || isHost);
  const shareUrl = `${window.location.origin}${window.location.pathname}?group=${encodeURIComponent(g.id)}`;
  const shareSub = [sportName(g.sport), g.place.municipality].filter(Boolean).join(' · ');
  const joinWay = priv ? '참여 코드 입력 후 참여' : '바로 참여';
  const shareText = [
    `[FLO 번개 모임] ${g.title}`,
    `${when} · ${g.place.name}`,
    `${sportName(g.sport)} · 참여 ${count}/${g.max}명 · ${joinWay}`,
    priv ? `참여 코드: ${g.code}` : '',
    `바로 보기: ${shareUrl}`,
  ].filter(Boolean).join('\n');
  const confirmYes = () => {
    actions[confirm]();
    setConfirm('');
  };

  return (
    <div className="overlay detail gm-detail" role="dialog" aria-label="번개 모임 상세">
      <div className="topbar">
        <button className="icon-btn" aria-label="뒤로" onClick={onClose}><Icon path={ICON.back} size={21} /></button>
        <div className="topbar-title">번개 모임</div>
        {canShare && (
          <button type="button" className="cl-top-share" onClick={() => setShareOpen(true)}>공유</button>
        )}
      </div>
      <div className="detail-body no-scrollbar">
        <div className="gm-hero">
          <span className="gm-thumb"><SportIcon code={g.sport} size={34} /></span>
          <div>
            <p style={{ color: fg }}>{label}{priv && ' · 초대 전용'}{g.demo && ' · 예시'}</p>
            <h1>{g.title}</h1>
            <p>{sportName(g.sport)} · {profile(g.hostId).name}님이 만든 번개 모임</p>
          </div>
        </div>

        {priv && isHost && st !== 'CANCELLED' && st !== 'COMPLETED' && (
          <div className="gm-box gm-code">
            <p className="gm-code-label">참여 코드 · 모임장에게만 보여요</p>
            <div className="gm-code-row">
              <b className="mono">{g.code}</b>
              <button className="btn-ghost" onClick={() => copy(g.code, '참여 코드를 복사했어요', toast)}>코드 복사</button>
            </div>
            <p className="gm-invite">{invite}</p>
            <div className="gm-row">
              <button className="gm-kakao" onClick={() => copy(invite, '초대 문구를 복사했어요 · 단톡방에 붙여 넣으세요', toast)}>카톡에 보낼 초대 문구 복사</button>
              <button className="btn-ghost" disabled={locked || busy} onClick={() => setConfirm('regen')}>코드 바꾸기</button>
            </div>
          </div>
        )}
        {priv && mine && !isHost && st !== 'COMPLETED' && <p className="gm-box gm-text">초대 전용 번개 모임이에요. 다른 사람을 부르려면 모임장에게 참여 코드를 받아 주세요.</p>}
        {priv && !mine && codeOk && <p className="gm-ok">참여 코드가 확인됐어요. 아래에서 참여할 수 있어요.</p>}

        <div className="gm-box">
          <div className="gm-kv"><span>일시</span><b>{when}</b></div>
          <div className="gm-kv">
            <span>인원</span>
            <span className="gm-bar"><i style={{ width: `${Math.min(100, Math.round((count / g.max) * 100))}%`, background: count >= g.max ? '#ff3344' : 'var(--green)' }} /></span>
            <b>{count}/{g.max}명</b>
          </div>
          <p className="gm-note">최대 인원에는 번개 모임을 만든 사람도 포함돼요. 시작 시각부터 '지난 번개 모임'에 기록이 남고, 모임장과 시작 시점의 참여자만 볼 수 있어요.</p>
        </div>

        <div className="gm-box">
          <h2>운동 장소</h2>
          <p className="gm-place">{g.place.name}</p>
          {spot && <GroupMiniMap lat={spot.lat} lng={spot.lng} label={g.place.name} />}
          {g.place.custom ? (
            <>
              <p className="gm-note">지도에서 고른 위치{g.place.municipality && ` · ${g.place.municipality}`}{g.place.near && ` · ${g.place.near.name}에서 ${fmtM(g.place.near.meters)}`}</p>
              <div className="gm-row">
                <button className="btn-ghost" onClick={() => { onClose(); onShowPoint(g.place); }}>큰 지도에서 보기</button>
              </div>
            </>
          ) : <p className="gm-note">{g.place.address || '주소 정보 없음'} · {g.place.municipality}</p>}
          {!g.place.custom && item && (
            <div className="gm-row">
              <button className="btn-ghost" onClick={() => onOpenPlace(keyOf(item))}>시설 상세</button>
              <button className="btn-ghost" onClick={() => { onClose(); onShowMap(keyOf(item)); }}>큰 지도에서 보기</button>
            </div>
          )}
          <p className="gm-note">번개 모임 참여는 시설 예약이 아니에요. 시설 이용 방법은 각자 확인해 주세요.</p>
        </div>

        <div className="gm-box">
          <h2>번개 모임 소개</h2>
          <p className="gm-text">{g.desc || '설명이 없어요.'}</p>
        </div>

        <div className="gm-box">
          <h2>{st === 'COMPLETED' ? '함께한 사람' : '참여자'} {count}명</h2>
          <div className="gm-members">
            {members.map((m) => {
              const u = profile(m.userId);
              return (
                <span key={m.userId}>
                  <i style={{ background: u.color }}>{u.name[0]}</i>
                  {u.name}{m.userId === me && ' (나)'}
                  {m.role === 'HOST' && <em>모임장</em>}
                </span>
              );
            })}
          </div>
        </div>
        {activity && <GroupComments groupId={g.id} activity={activity} code={codeOk || ''} canComment={!!me} participant={isHost || mine} cancelled={st === 'CANCELLED'} toast={toast} />}
      </div>

      <div className="bottom-bar gm-bottom">
        {confirm ? (
          <>
            <p>{CONFIRM[confirm][0]}</p>
            <div className="gm-row">
              <button className="btn-ghost" onClick={() => setConfirm('')}>아니요</button>
              <button className="btn-primary gm-danger" disabled={busy} onClick={confirmYes}>{CONFIRM[confirm][1]}</button>
            </div>
          </>
        ) : st === 'COMPLETED' ? (
          <button className="btn-primary" disabled>종료된 번개 모임이에요</button>
        ) : isHost && st === 'IN_PROGRESS' ? (
          <div className="gm-row">
            <button className="btn-primary" disabled={busy} onClick={() => setConfirm('end')}>번개 모임 끝내기</button>
          </div>
        ) : isHost ? (
          <div className="gm-row">
            <button className="btn-ghost" disabled={locked || busy} onClick={() => setConfirm('cancel')}>번개 모임 취소</button>
            <button className="btn-primary" disabled={locked || busy} onClick={actions.edit}>번개 모임 수정</button>
          </div>
        ) : action.run ? (
          <button className={action.ghost ? 'btn-ghost' : 'btn-primary'} disabled={busy} onClick={action.run}>{action.label}</button>
        ) : (
          <button className="btn-primary" disabled>{action.label}</button>
        )}
      </div>
      {shareOpen && (
        <ShareSheet
          kind="번개 모임"
          preview={{
            sport: g.sport, title: g.title, sub: shareSub,
            facts: [
              { icon: 'calendar', text: when },
              { icon: 'pin', text: g.place.name },
              { icon: 'members', text: `참여 ${count}/${g.max}명` },
              { icon: priv ? 'lock' : 'join', label: '참여 방식', text: joinWay },
            ],
          }}
          code={priv ? g.code : ''}
          codeLabel="참여 코드"
          url={shareUrl}
          inviteText={shareText}
          shareTitle={`[FLO] ${g.title}`}
          hint={priv ? '링크로 들어온 사람은 참여 코드를 입력해야 볼 수 있어요.' : '공유 링크로 이 모임 화면에 바로 방문할 수 있어요.'}
          toast={toast}
          onClose={() => setShareOpen(false)}
        />
      )}
    </div>
  );
}
