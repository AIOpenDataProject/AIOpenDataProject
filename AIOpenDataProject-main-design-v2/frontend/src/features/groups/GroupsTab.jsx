import { useState } from 'react';
import Icon from '../../components/Icon.jsx';
import GroupCard from './GroupCard.jsx';
import { DATE_OPTIONS, EMPTY_FILTER, filterGroups, SEGMENTS, segmentGroups } from './logic.js';
import { DEMO_USERS } from './seed.js';

const GROUP_ICON = '<circle cx="9" cy="8" r="3.4"/><path d="M2.8 20a6.2 6.2 0 0112.4 0"/><path d="M15.5 4.9a3.4 3.4 0 010 6.2M17.6 14.4a6.2 6.2 0 013.6 5.6"/>';

// 목록의 필터만 소유한다. 모임·사용자·상세 창은 App의 공용 모델을 사용한다.
export default function GroupsTab({ model }) {
  const { groups, me, now, sportName, changeUser, openGroup, createGroup, openCode } = model;
  const [seg, setSeg] = useState('all');
  const [filter, setFilter] = useState(EMPTY_FILTER);
  const base = segmentGroups(groups, seg, me, now);
  const list = filterGroups(base, filter, sportName, now);
  const sports = [...new Set(base.map((g) => g.sport))];
  const regions = [...new Set(base.map((g) => g.place.municipality))];
  const patch = (p) => setFilter((f) => ({ ...f, ...p }));
  return (
    <section className="tab-screen gm">
      <div className="tab-head gm-head">
        <h1>운동 모임</h1>
        <button type="button" className="btn-primary gm-new" onClick={() => createGroup(null, filter.sport)}>+ 모임 만들기</button>
      </div>
      <div className="tab-body no-scrollbar">
        <label className="gm-demo">시연 계정
          <select aria-label="시연 계정" value={me} onChange={(e) => changeUser(e.target.value)}>
            {DEMO_USERS.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}
          </select>
        </label>
        <p className="gm-note">이 기기에 저장되는 시연 모임이에요. 계정을 바꿔 모임장과 참여자로 이용해 볼 수 있어요.</p>
        <div className="gm-seg">
          {SEGMENTS.map(([id, label]) => <button type="button" key={id} className={seg === id ? 'on' : ''} aria-pressed={seg === id} onClick={() => setSeg(id)}>{label}</button>)}
        </div>
        <div className="gm-search">
          <input type="search" value={filter.q} placeholder="모임 제목, 장소로 검색" aria-label="모임 검색" onChange={(e) => patch({ q: e.target.value })} />
          <button type="button" className="btn-ghost" onClick={openCode}>코드</button>
        </div>
        <div className="gm-filters">
          <select aria-label="운동 종목 선택" value={filter.sport} onChange={(e) => patch({ sport: e.target.value })}>
            <option value="">전체 종목</option>{sports.map((c) => <option key={c} value={c}>{sportName(c)}</option>)}
          </select>
          <select aria-label="지역 선택" value={filter.region} onChange={(e) => patch({ region: e.target.value })}>
            <option value="">전체 지역</option>{regions.map((r) => <option key={r} value={r}>{r}</option>)}
          </select>
          <select aria-label="날짜 선택" value={filter.date} onChange={(e) => patch({ date: e.target.value })}>
            {DATE_OPTIONS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
          </select>
          <button type="button" className={`chip${filter.openOnly ? ' on' : ''}`} aria-pressed={filter.openOnly} onClick={() => patch({ openOnly: !filter.openOnly })}>모집 중만</button>
        </div>
        <p className="gm-note" aria-live="polite">모임 {list.length}개</p>
        <div className="gm-list">{list.map((g) => <GroupCard key={g.id} g={g} now={now} sportName={sportName} onOpen={() => openGroup(g.id)} />)}</div>
        {!list.length && <div className="empty">
          <div className="empty-icon"><Icon path={GROUP_ICON} size={24} stroke="#0b4f5b" /></div>
          조건에 맞는 모임이 없어요.<br />필터를 바꾸거나 직접 모임을 만들어 보세요.<br />
          <button type="button" className="btn-ghost gm-reset" onClick={() => setFilter(EMPTY_FILTER)}>필터 초기화</button>
        </div>}
        <p className="gm-note">초대 전용 모임은 모임장과 참여자에게만 보여요. 받은 참여 코드로 들어갈 수 있어요. 모임 참여는 시설 예약이 아니에요.</p>
      </div>
    </section>
  );
}
