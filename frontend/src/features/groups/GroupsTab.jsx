import { useMemo, useState } from 'react';
import Icon from '../../components/Icon.jsx';
import SportIcon from '../../components/SportIcon.jsx';
import CodeSheet from './CodeSheet.jsx';
import GroupDetail from './GroupDetail.jsx';
import GroupForm from './GroupForm.jsx';
import {
  cancelGroup, DATE_OPTIONS, dayWord, EMPTY_FILTER, filterGroups, joined, joinGroup, leaveGroup, newForm, editForm,
  regenCode, SEGMENTS, saveGroup, segmentGroups, statusOf, STATUS,
} from './logic.js';
import { DEMO_USERS } from './seed.js';
import useGroups from './useGroups.js';
import './groups.css';

export const GROUP_ICON = '<circle cx="9" cy="8" r="3.4"/><path d="M2.8 20a6.2 6.2 0 0112.4 0"/><path d="M15.5 4.9a3.4 3.4 0 010 6.2M17.6 14.4a6.2 6.2 0 013.6 5.6"/>';

function GroupCard({ g, now, sportName, onOpen }) {
  const st = statusOf(g, now);
  const [label, fg] = STATUS[st];
  return (
    <button className="gm-card" onClick={onOpen}>
      <span className="gm-thumb"><SportIcon code={g.sport} size={30} /></span>
      <span className="gm-card-body">
        <span className="gm-when">{dayWord(g.date, now)} · {g.start}</span>
        <span className="gm-title">{g.title}</span>
        <span className="gm-sub">{g.place.name}</span>
        <span className="gm-sub">
          {sportName(g.sport)} · <b>{joined(g).length}/{g.max}명</b> · <b style={{ color: fg }}>{label}</b>
          {g.visibility === 'PRIVATE' && ' · 초대 전용'}{g.demo && ' · 예시'}
        </span>
      </span>
    </button>
  );
}

// 운동 모임 탭 전체. 목록 위에 상세·만들기·코드 입력 창을 띄운다.
// items 는 App 의 추천 목록, onOpenPlace 는 장소 상세를 여는 함수(keyOf 값을 받음).
export default function GroupsTab({ items, toast, onOpenPlace, onShowMap }) {
  const [groups, setGroups] = useGroups();
  const [me, setMe] = useState(DEMO_USERS[0].id); // 회원 기능이 생기면 로그인한 사용자로 바꾼다
  const [seg, setSeg] = useState('all');
  const [filter, setFilter] = useState(EMPTY_FILTER);
  const [openId, setOpenId] = useState(null);
  const [form, setForm] = useState(null);
  const [codeOpen, setCodeOpen] = useState(false);
  const [codeOk, setCodeOk] = useState({}); // 모임 id → 이번 접속에서 확인된 코드
  const now = new Date();

  const sportNames = useMemo(() => new Map(items.map((it) => [it.sport_code, it.sport_name])), [items]);
  const sportName = (code) => sportNames.get(code) || code;
  const base = segmentGroups(groups, seg, me, now);
  const list = filterGroups(base, filter, sportName, now);
  const sports = [...new Set(base.map((g) => g.sport))];
  const regions = [...new Set(base.map((g) => g.place.municipality))];
  const open = openId ? groups.find((g) => g.id === openId) : null;
  const patch = (p) => setFilter((f) => ({ ...f, ...p }));

  // { groups, msg } 를 받아 저장하고 안내 문구를 띄운다
  const apply = (result) => {
    if (result.groups) setGroups(result.groups);
    toast(result.msg);
  };
  const actions = {
    join: () => apply(joinGroup(groups, open.id, me, codeOk[open.id], new Date())),
    leave: () => apply(leaveGroup(groups, open.id, me, new Date())),
    cancel: () => apply(cancelGroup(groups, open.id, me, new Date())),
    regen: () => {
      apply(regenCode(groups, open.id, me));
      setCodeOk((ok) => ({ ...ok, [open.id]: undefined }));
    },
    edit: () => setForm(editForm(open)),
    code: () => setCodeOpen(true),
  };
  const save = (f) => {
    const result = saveGroup(groups, f, me, new Date());
    if (result.warn) return result.warn;
    apply(result);
    setForm(null);
    setOpenId(result.id);
    return '';
  };

  return (
    <>
      <section className="tab-screen gm">
        <div className="tab-head gm-head">
          <h1>운동 모임</h1>
          <button className="btn-primary gm-new" onClick={() => setForm(newForm(new Date(), filter.sport))}>+ 모임 만들기</button>
        </div>
        <div className="tab-body no-scrollbar">
          <label className="gm-demo">
            시연 계정
            <select value={me} onChange={(e) => { setMe(e.target.value); setCodeOk({}); }}>
              {DEMO_USERS.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}
            </select>
          </label>
          <div className="gm-seg">
            {SEGMENTS.map(([id, label]) => (
              <button key={id} className={seg === id ? 'on' : ''} aria-pressed={seg === id} onClick={() => setSeg(id)}>{label}</button>
            ))}
          </div>
          <div className="gm-search">
            <input type="search" value={filter.q} placeholder="모임 제목, 장소로 검색" aria-label="모임 검색" onChange={(e) => patch({ q: e.target.value })} />
            <button className="btn-ghost" onClick={() => setCodeOpen(true)}>코드</button>
          </div>
          <div className="gm-filters">
            <select aria-label="운동 종목 선택" value={filter.sport} onChange={(e) => patch({ sport: e.target.value })}>
              <option value="">전체 종목</option>
              {sports.map((c) => <option key={c} value={c}>{sportName(c)}</option>)}
            </select>
            <select aria-label="지역 선택" value={filter.region} onChange={(e) => patch({ region: e.target.value })}>
              <option value="">전체 지역</option>
              {regions.map((r) => <option key={r} value={r}>{r}</option>)}
            </select>
            <select aria-label="날짜 선택" value={filter.date} onChange={(e) => patch({ date: e.target.value })}>
              {DATE_OPTIONS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
            </select>
            <button className={`chip${filter.openOnly ? ' on' : ''}`} aria-pressed={filter.openOnly} onClick={() => patch({ openOnly: !filter.openOnly })}>모집 중만</button>
          </div>
          <p className="gm-note">모임 {list.length}개</p>
          {list.map((g) => <GroupCard key={g.id} g={g} now={now} sportName={sportName} onOpen={() => setOpenId(g.id)} />)}
          {!list.length && (
            <div className="empty">
              <div className="empty-icon"><Icon path={GROUP_ICON} size={24} stroke="#4e6c62" /></div>
              조건에 맞는 모임이 없어요.<br />필터를 바꾸거나 직접 모임을 만들어 보세요.<br />
              <button className="btn-ghost gm-reset" onClick={() => setFilter(EMPTY_FILTER)}>필터 초기화</button>
            </div>
          )}
          <p className="gm-note">초대 전용 모임은 목록에 나오지 않아요. 받은 참여 코드로 들어갈 수 있어요. 모임 참여는 시설 예약이 아니에요.</p>
        </div>
      </section>

      {open && !form && !codeOpen && (
        <GroupDetail
          g={open} me={me} now={now} items={items} sportName={sportName} codeOk={codeOk[open.id]} actions={actions} toast={toast}
          onClose={() => setOpenId(null)} onOpenPlace={onOpenPlace} onShowMap={onShowMap}
        />
      )}
      {form && (
        <GroupForm
          initial={form} items={items} sportName={sportName} groups={groups} hostName={DEMO_USERS.find((u) => u.id === me).name}
          onSave={save} onClose={() => setForm(null)}
        />
      )}
      {codeOpen && (
        <CodeSheet
          groups={groups} onClose={() => setCodeOpen(false)}
          onFound={(g, code) => {
            setCodeOk((ok) => ({ ...ok, [g.id]: code }));
            setCodeOpen(false);
            setOpenId(g.id);
          }}
        />
      )}
    </>
  );
}
