import { useState } from 'react';
import { directionsUrl, summary } from '../lib/logic.js';
import { dayWord, joined, statusOf, STATUS } from '../features/groups/logic.js';
import Icon, { ICON } from './Icon.jsx';
import { RowMeta } from './Row.jsx';

// 지도에서 마커를 눌렀을 때 뜨는 카드
// groups: 이 장소의 예정된 공개 모임. onCreateGroup 이 있으면 버튼 줄에 모임 아이콘이 생기고,
// 누르면 카드 위쪽에 모임 패널(목록 또는 '예정된 모임 없음' + 모임 만들기)이 열린다.
export default function Preview({ it, mode, base, saved, bottom, onSave, onOpen, onClose, groups = [], now, onCreateGroup, onOpenGroup }) {
  const [groupsOpen, setGroupsOpen] = useState(false);
  const canGroup = !!onCreateGroup && it.kind !== 'ROUTE';
  return (
    <div className="preview" style={{ bottom }}>
      {canGroup && groupsOpen && (
        <div className="pv-groups" role="region" aria-label="이 장소의 운동 모임">
          <div className="pv-groups-head">
            <b>이 장소의 운동 모임</b>
            <button type="button" className="pv-groups-close" aria-label="모임 목록 닫기" onClick={() => setGroupsOpen(false)}>
              <Icon path={ICON.close} size={16} />
            </button>
          </div>
          {groups.length ? (
            <ul className="pv-group-list no-scrollbar">
              {groups.map((g) => {
                const [label, color] = STATUS[statusOf(g, now)];
                return (
                  <li key={g.id}>
                    <button type="button" onClick={() => onOpenGroup(g.id)}>
                      <span className="pv-g-when">{dayWord(g.date, now)} {g.start}</span>
                      <span className="pv-g-title">{g.title}</span>
                      <span className="pv-g-meta">{joined(g).length}/{g.max}명 · <b style={{ color }}>{label}</b></span>
                    </button>
                  </li>
                );
              })}
            </ul>
          ) : <p className="pv-groups-empty">예정된 모임 없음</p>}
          <button type="button" className="pv-groups-create" onClick={onCreateGroup}>+ 여기서 모임 만들기</button>
        </div>
      )}
      <div className="preview-head">
        <div className="row-main">
          <RowMeta it={it} mode={mode} />
          <div className="row-name" style={{ fontSize: 16 }}>{it.name}</div>
          <div className="row-summary">{summary(it)}</div>
        </div>
        <div className="score"><b>{it.score.total}</b><span>적합도</span></div>
        <button type="button" className="preview-close" aria-label="스팟 정보 닫기" onClick={onClose}>
          <Icon path={ICON.close} size={20} />
        </button>
      </div>
      <div className="preview-actions">
        <button className={`save-sq${saved ? ' on' : ''}`} aria-label="저장" onClick={onSave}>
          <Icon path={ICON.save} stroke={saved ? '#fff' : '#0f2a22'} fill={saved ? '#fff' : 'none'} />
        </button>
        {canGroup && (
          <button
            type="button" className={`save-sq group-sq${groupsOpen ? ' on' : ''}`} aria-expanded={groupsOpen}
            aria-label={`이 장소의 운동 모임 ${groups.length}개`} onClick={() => setGroupsOpen((v) => !v)}
          >
            <Icon path={ICON.group} stroke={groupsOpen ? '#fff' : '#0f2a22'} />
            {groups.length > 0 && <span className="group-badge mono">{groups.length}</span>}
          </button>
        )}
        <a className="btn-ghost btn-with-icon nav-btn" href={directionsUrl(it, base)} target="_blank" rel="noopener noreferrer">
          <Icon path={ICON.nav} size={17} />길찾기
        </a>
        <button className="btn-primary" onClick={onOpen}>상세 보기</button>
      </div>
    </div>
  );
}
