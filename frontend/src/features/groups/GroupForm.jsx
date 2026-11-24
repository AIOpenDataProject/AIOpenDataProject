import { useMemo, useState } from 'react';
import Modal from '../../components/Modal.jsx';
import SportIcon from '../../components/SportIcon.jsx';
import { CAPACITY, fmtM, joined, MEET_NAME_MAX, placeOptions, suggestTitle, TITLE_MAX, ymd } from './logic.js';

const VISIBILITY = [['PUBLIC', '공개 모임', '누구나 보고 참여'], ['PRIVATE', '초대 전용', '참여 코드를 아는 사람만']];
const LIST_LIMIT = 40;

function PlacePicker({ items, sport, sportName, onPick, onBack }) {
  const [q, setQ] = useState('');
  const list = useMemo(() => placeOptions(items, sport, q), [items, sport, q]);
  return (
    <Modal title="모임 장소 선택" onClose={onBack} className="gm-form-modal">
      <div className="gm-form">
        <input
          className="gm-input" type="search" value={q} autoFocus aria-label="장소 검색"
          placeholder={sport ? `${sportName(sport)} 가능한 장소 검색` : '장소 검색'} onChange={(e) => setQ(e.target.value)}
        />
        {!items.length && <p className="gm-note">장소 목록을 불러오는 중이거나 불러오지 못했어요.</p>}
        {list.slice(0, LIST_LIMIT).map((p) => (
          <button key={p.place_id} className="gm-pick" onClick={() => onPick(p)}>
            <b>{p.name}</b>
            <span>{p.municipality} · {p.sports.map((s) => s.name).join(', ')}</span>
          </button>
        ))}
        {!!items.length && !list.length && <p className="gm-note">검색 결과가 없어요.</p>}
      </div>
    </Modal>
  );
}

// 모임 만들기·수정 창
// onPickMap(작성 중인 내용): 지도에서 모임 위치를 고르러 간다
export default function GroupForm({ initial, items, sportName, groups, hostName, local, onSave, onClose, onPickMap }) {
  // 제목을 직접 고치기 전(titleAuto)에는 장소·종목·날짜·시간이 바뀔 때마다 제목 초안을 다시 채운다
  const withTitle = (next) => (next.titleAuto ? { ...next, title: suggestTitle(next, sportName) } : next);
  const [f, setF] = useState(() => withTitle(initial));
  const [warn, setWarn] = useState('');
  const [saving, setSaving] = useState(false);
  const submit = async () => {
    if (saving) return;
    setSaving(true); setWarn('');
    try { setWarn((await onSave(f)) || ''); }
    catch (error) { setWarn(error.message); }
    finally { setSaving(false); }
  };
  const [picking, setPicking] = useState(false);
  const set = (p) => { setF((cur) => withTitle({ ...cur, ...p })); setWarn(''); };

  const editing = f.id ? groups.find((g) => g.id === f.id) : null;
  const minMax = Math.max(CAPACITY.min, editing ? joined(editing).length : 1);
  const priv = f.visibility === 'PRIVATE';
  const custom = !!f.place?.custom;
  const place = f.place && !custom && placeOptions(items, '', '').find((p) => p.place_id === f.place.place_id);
  // 시설을 고르면 그곳의 종목만, 고르기 전이나 지도에서 직접 고른 위치면 전체 종목을 보여 준다
  const sports = place ? place.sports : [...new Map(items.map((it) => [it.sport_code, { code: it.sport_code, name: it.sport_name }])).values()];

  const pickPlace = (p) => {
    const keep = p.sports.some((s) => s.code === f.sport);
    const { place_id, name, municipality, address } = p;
    set({ place: { place_id, name, municipality, address }, sport: keep ? f.sport : p.sports.length === 1 ? p.sports[0].code : '' });
    setPicking(false);
  };
  const step = (d) => {
    const max = f.max + d;
    if (max < minMax) return setWarn(editing ? `현재 참여 인원(${minMax}명)보다 적게 줄일 수 없어요.` : `최소 ${CAPACITY.min}명이에요.`);
    if (max > CAPACITY.max) return setWarn(`최대 ${CAPACITY.max}명까지 모집할 수 있어요.`);
    return set({ max });
  };

  if (picking) return <PlacePicker items={items} sport={f.sport} sportName={sportName} onPick={pickPlace} onBack={() => setPicking(false)} />;

  const foot = (
    <div className="modal-foot">
      <button className="btn-primary" disabled={saving} onClick={submit}>{saving ? '저장 중…' : f.id ? '수정 완료' : priv ? '초대 전용 모임 만들기' : '모임 만들기'}</button>
    </div>
  );
  return (
    <Modal title={f.id ? '운동 모임 수정' : '운동 모임 만들기'} onClose={onClose} foot={foot} className="gm-form-modal">
      <div className="gm-form">
        <p className="gm-note">만드는 사람: {hostName} · 참여 인원 1명으로 포함돼요</p>
        {local && <p className="gm-warn">둘러보기 체험 모드예요. 만든 모임은 이 브라우저 탭에만 저장되고 다른 사람에게는 보이지 않아요.</p>}
        <div className="gm-field">
          공개 범위
          <div className="gm-two">
            {VISIBILITY.map(([v, name, sub]) => (
              <button key={v} className={`gm-tile${f.visibility === v ? ' on' : ''}`} aria-pressed={f.visibility === v} onClick={() => set({ visibility: v })}>
                <b>{name}</b><span>{sub}</span>
              </button>
            ))}
          </div>
          {priv && (
            <p className="gm-warn">
              {editing?.code ? '지금 참여 코드는 그대로 유지돼요. 목록에는 보이지 않아요.' : '저장하면 숫자 6자리 참여 코드가 만들어져요. 코드를 아는 사람만 참여할 수 있고 목록에는 보이지 않아요.'}
            </p>
          )}
        </div>
        <div className="gm-field">
          운동 장소
          {f.place && !custom && (
            <button className="gm-input gm-place-btn" onClick={() => setPicking(true)}>
              <span>{f.place.name}</span><em>변경</em>
            </button>
          )}
          {custom && (
            <div className="gm-meet">
              <p className="gm-meet-head"><b>지도에서 고른 위치</b>{f.place.near && <span> · 가장 가까운 시설: {f.place.near.name} ({fmtM(f.place.near.meters)})</span>}</p>
              <input
                className="gm-input" value={f.place.name} maxLength={MEET_NAME_MAX} aria-label="모임 위치 이름"
                placeholder="위치 이름 (예: 은파호수 물빛다리 앞)" onChange={(e) => set({ place: { ...f.place, name: e.target.value } })}
              />
            </div>
          )}
          <div className="gm-two gm-place-ways">
            <button className="btn-ghost" onClick={() => setPicking(true)}>{f.place && !custom ? '다른 시설 고르기' : '시설 목록에서 고르기'}</button>
            <button className="btn-ghost" onClick={() => onPickMap(f)}>{custom ? '지도에서 다시 고르기' : '지도에서 직접 고르기'}</button>
          </div>
          {!f.place && <p className="gm-note">등록된 운동 시설을 고르거나, 지도에서 원하는 지점을 눌러 모임 위치로 정할 수 있어요.</p>}
        </div>
        <div className="gm-field">
          운동 종목
          <div className="gm-sports">
            {sports.map((s) => (
              <button key={s.code} className={`chip${f.sport === s.code ? ' on' : ''}`} onClick={() => set({ sport: s.code })}>
                <SportIcon code={s.code} size={15} color={f.sport === s.code ? '#fff' : undefined} />{s.name}
              </button>
            ))}
            {!sports.length && <span className="gm-note">장소를 먼저 골라 주세요.</span>}
          </div>
        </div>
        <label className="gm-field">
          모임 제목
          <input className="gm-input" value={f.title} maxLength={TITLE_MAX} placeholder="예: 목요일 저녁 풋살 5:5" onChange={(e) => set({ title: e.target.value, titleAuto: false })} />
          {f.titleAuto && f.title && <span className="gm-note">장소·종목·시간으로 만든 초안이에요. 고치면 그대로 둘게요.</span>}
        </label>
        <label className="gm-field">
          모임 날짜
          <input className="gm-input" type="date" value={f.date} min={ymd(new Date())} onChange={(e) => set({ date: e.target.value })} />
        </label>
        <label className="gm-field">
          시작 시간
          <input className="gm-input" type="time" value={f.start} onChange={(e) => set({ start: e.target.value })} />
          <span className="gm-note">모임 시작 시각부터 '지난 모임'으로 옮겨져요. 내용과 참여 기록은 남고, 모임장과 시작 시점의 참여자만 볼 수 있어요.</span>
        </label>
        <div className="gm-field">
          최대 참여 인원 (나 포함 · {CAPACITY.min}~{CAPACITY.max}명)
          <div className="gm-stepper">
            <button className="btn-ghost" aria-label="인원 줄이기" onClick={() => step(-1)}>−</button>
            <b>{f.max}명</b>
            <button className="btn-ghost" aria-label="인원 늘리기" onClick={() => step(1)}>+</button>
          </div>
        </div>
        <label className="gm-field">
          모임 설명
          <textarea
            className="gm-input" rows={4} maxLength={500} value={f.desc}
            placeholder="끝나는 시간·준비물·집결 장소는 여기에 적어 주세요. 시설 예약이 필요하면 누가 예약하는지도 알려 주세요."
            onChange={(e) => set({ desc: e.target.value })}
          />
        </label>
        {warn && <p className="gm-warn" role="alert">{warn}</p>}
      </div>
    </Modal>
  );
}
