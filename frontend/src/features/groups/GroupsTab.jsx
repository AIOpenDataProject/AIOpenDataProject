import { useState } from 'react';
import Icon from '../../components/Icon.jsx';
import Modal from '../../components/Modal.jsx';
import GroupCard from './GroupCard.jsx';
import { DATE_OPTIONS, EMPTY_FILTER, filterGroups, SEGMENTS, segmentGroups } from './logic.js';
import AccountDialog from '../../components/AccountDialog.jsx';
import PickerSelect from '../../components/PickerSelect.jsx';

const GROUP_ICON = '<circle cx="9" cy="8" r="3.4"/><path d="M2.8 20a6.2 6.2 0 0112.4 0"/><path d="M15.5 4.9a3.4 3.4 0 010 6.2M17.6 14.4a6.2 6.2 0 013.6 5.6"/>';

// 필터 선택은 브라우저 기본 드롭다운 대신 앱 모양 선택 목록(PickerSelect)을 쓴다.
function GroupFilterFields({ filter, patch, sports, regions, sportName, past }) {
  return <>
    <div className="gm-filter-field"><span className="gm-filter-caption">운동 종목</span>
      <PickerSelect label="운동 종목" value={filter.sport} options={[['', '전체 종목'], ...sports.map((c) => [c, sportName(c)])]} onChange={(v) => patch({ sport: v })} />
    </div>
    <div className="gm-filter-field"><span className="gm-filter-caption">지역</span>
      <PickerSelect label="지역" value={filter.region} options={[['', '전체 지역'], ...regions.map((r) => [r, r])]} onChange={(v) => patch({ region: v })} />
    </div>
    {!past && <div className="gm-filter-field"><span className="gm-filter-caption">날짜</span>
      <PickerSelect label="날짜" value={filter.date === 'all' ? '' : filter.date} options={DATE_OPTIONS.map(([v, l]) => [v === 'all' ? '' : v, l])} onChange={(v) => patch({ date: v || 'all' })} />
    </div>}
  </>;
}

export default function GroupsTab({ model, wide }) {
  const { groups, me, now, sportName, openGroup, createGroup, openCode } = model;
  const [accountOpen, setAccountOpen] = useState(false);
  const [seg, setSeg] = useState('all');
  const [filter, setFilter] = useState(EMPTY_FILTER);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [draft, setDraft] = useState(EMPTY_FILTER);
  const past = seg === 'past';
  const base = segmentGroups(groups, seg, me, now);
  const list = filterGroups(base, filter, sportName, now, { newestFirst: past });
  const sports = [...new Set(base.map((g) => g.sport))];
  const regions = [...new Set(base.map((g) => g.place.municipality))];
  const patch = (p) => setFilter((f) => ({ ...f, ...p }));
  const patchDraft = (p) => setDraft((f) => ({ ...f, ...p }));
  const count = Number(!!filter.sport) + Number(!!filter.region) + Number(filter.date !== 'all') + Number(filter.openOnly);
  const summary = [filter.sport && sportName(filter.sport), filter.region, filter.date !== 'all' && DATE_OPTIONS.find(([v]) => v === filter.date)?.[1]].filter(Boolean).join(' · ');
  const fields = { sports, regions, sportName, past };
  const selectSegment = (next) => {
    if (next === 'past' || past) setFilter((f) => ({ ...f, date: 'all', openOnly: false }));
    setFiltersOpen(false);
    setSeg(next);
  };
  return <>
    <section className="tab-screen gm">
      <div className="tab-head gm-head">
        <h1>번개 모임</h1>
        <button type="button" className="btn-primary gm-new" onClick={() => createGroup(null, filter.sport)}>+ 번개 모임 만들기</button>
      </div>
      <div className="tab-body no-scrollbar">
        {model.local ? (
          <p className="gm-note gm-guest-note">
            <b>둘러보기 체험 모드</b> · 번개 모임 만들기·참여를 눌러볼 수 있지만 이 브라우저 탭에만 저장돼요. 다른 사람과 함께 쓰려면 로그인해 주세요.
            예시 초대 코드 <b className="mono">482915</b>로 코드 입장도 해 볼 수 있어요.
            <button type="button" className="btn-ghost" onClick={model.logout}>로그인 · 회원가입</button>
          </p>
        ) : <>
          <div className="member-actions"><span>{model.hostName}님</span><button type="button" className="btn-ghost" onClick={() => setAccountOpen(true)}>내 계정</button></div>
          <p className="gm-note gm-demo-note">다른 기기에서도 같은 계정으로 번개 모임을 확인하고 참여할 수 있어요.</p>
        </>}
        {model.loading && <p className="gm-note" role="status">번개 모임을 불러오고 있어요.</p>}
        {model.error && <p className="gm-request-error" role="alert">{model.error}<button type="button" className="btn-ghost" onClick={() => model.refresh().catch(() => {})}>다시 조회</button></p>}
        <div className="gm-seg">
          {SEGMENTS.map(([id, label]) => <button type="button" key={id} className={seg === id ? 'on' : ''} aria-pressed={seg === id} onClick={() => selectSegment(id)}>{label}</button>)}
        </div>
        {past && <p className="gm-note">시작 시각이 지난 번개 모임 중 시작 시점에 참여 중이었거나 내가 만든 번개 모임을 최근 순으로 보여요. 기록은 삭제되지 않아요. 참여를 취소한 번개 모임과 취소된 번개 모임은 제외돼요.</p>}
        <div className="gm-search">
          <input type="search" value={filter.q} placeholder="번개 모임 제목, 장소로 검색" aria-label="번개 모임 검색" onChange={(e) => patch({ q: e.target.value })} />
          <button type="button" className="btn-ghost" onClick={openCode}>코드</button>
        </div>
        {wide ? <div className="gm-filters">
          <GroupFilterFields {...fields} filter={filter} patch={patch} />
          {!past && <button type="button" className={`chip${filter.openOnly ? ' on' : ''}`} aria-pressed={filter.openOnly} onClick={() => patch({ openOnly: !filter.openOnly })}>모집 중만</button>}
        </div> : <>
          <div className="gm-mobile-filterbar">
            <button type="button" className="btn-ghost" aria-haspopup="dialog" aria-expanded={filtersOpen} onClick={() => { setDraft({ ...filter }); setFiltersOpen(true); }}>
              필터{count > 0 && <span className="gm-filter-count">{count}</span>}
            </button>
            {!past && <button type="button" className={`chip${filter.openOnly ? ' on' : ''}`} aria-pressed={filter.openOnly} onClick={() => patch({ openOnly: !filter.openOnly })}>모집 중만</button>}
          </div>
          {summary && <p className="gm-note gm-filter-summary">{summary}</p>}
        </>}
        <p className="gm-note" aria-live="polite">번개 모임 {list.length}개</p>
        <div className="gm-list">{list.map((g) => <GroupCard key={g.id} g={g} now={now} sportName={sportName} onOpen={() => openGroup(g.id)} />)}</div>
        {!list.length && <div className="empty">
          <div className="empty-icon"><Icon path={GROUP_ICON} size={24} stroke="#007a75" /></div>
          {past ? <>조건에 맞는 지난 번개 모임이 없어요.<br />참여한 번개 모임의 시작 시각이 되면 여기에 표시돼요. 검색어나 필터도 확인해 주세요.</> : <>조건에 맞는 번개 모임이 없어요.<br />필터를 바꾸거나 직접 번개 모임을 만들어 보세요.</>}<br />
          <button type="button" className="btn-ghost gm-reset" onClick={() => setFilter(EMPTY_FILTER)}>필터 초기화</button>
        </div>}
        <p className="gm-note">{past ? '지난 번개 모임은 시작 시각부터 참여 기록을 확인하는 곳이에요. 새로 참여하거나 수정할 수 없어요.' : '초대 전용 번개 모임은 모임장과 참여자에게만 보여요. 받은 참여 코드로 들어갈 수 있어요. 번개 모임 참여는 시설 예약이 아니에요.'}</p>
      </div>
    </section>
    {accountOpen && model.user && !model.local && <AccountDialog user={model.user} onSave={model.updateInterests} onLogout={model.logout} onClose={() => setAccountOpen(false)} />}
    {filtersOpen && <Modal title="번개 모임 필터" className="gm-filter-modal" onClose={() => setFiltersOpen(false)} foot={<div className="modal-foot">
      <button type="button" className="btn-ghost" onClick={() => setDraft({ ...EMPTY_FILTER })}>초기화</button>
      <button type="button" className="btn-primary" onClick={() => { setFilter(draft); setFiltersOpen(false); }}>적용</button>
    </div>}>
      <div className="gm-filter-fields"><GroupFilterFields {...fields} filter={draft} patch={patchDraft} />
        {!past && <button type="button" className={`chip${draft.openOnly ? ' on' : ''}`} aria-pressed={draft.openOnly} onClick={() => patchDraft({ openOnly: !draft.openOnly })}>모집 중만</button>}
      </div>
    </Modal>}
  </>;
}
