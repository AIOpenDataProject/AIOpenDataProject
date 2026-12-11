import { useMemo, useRef, useState } from 'react';
import Modal from '../../components/Modal.jsx';
import SportIcon from '../../components/SportIcon.jsx';
import TabPill from '../../components/TabPill.jsx';
import CapacityStepper from '../../components/CapacityStepper.jsx';
import { isOtherSport, PRIMARY_SPORTS } from '../clubs/sportGroups.js';
import { CAPACITY, fmtM, joined, MEET_NAME_MAX, placeOptions, suggestTitle, TITLE_MAX, ymd } from './logic.js';
import useFieldError, { FieldErr } from '../../lib/useFieldError.jsx';

const LIST_LIMIT = 40;

function PlacePicker({ items, sport, sportName, onPick, onBack }) {
  const [q, setQ] = useState('');
  const list = useMemo(() => placeOptions(items, sport, q), [items, sport, q]);
  return (
    <Modal title="번개 모임 장소 선택" onClose={onBack} className="cl-modal">
      <div className="cl-form">
        <input
          className="cl-input" type="search" value={q} autoFocus aria-label="장소 검색"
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

// 일정 만들기·수정 창 (ClubSessionForm과 동일한 깔끔한 디자인·배치로 통일)
export default function GroupForm({ initial, items, sportName, groups, hostName, local, onSave, onClose, onPickMap }) {
  const withTitle = (next) => (next.titleAuto ? { ...next, title: suggestTitle(next, sportName) } : next);
  const [f, setF] = useState(() => withTitle(initial));
  const [warn, setWarn] = useState('');
  const [saving, setSaving] = useState(false);
  const fe = useFieldError(); // 빠진·틀린 칸 표시
  // 저장 검사(validateForm)가 돌려준 문구로 어느 칸 문제인지 찾는다. 칸과 상관없는 문구는 아래 경고로.
  const showWarn = (msg) => {
    if (!msg) { setWarn(''); return; }
    const field = /종목/.test(msg) ? 'sport' : /장소|위치/.test(msg) ? 'place' : /제목/.test(msg) ? 'title'
      : /날짜|시작 시간/.test(msg) ? 'when' : /인원/.test(msg) ? 'max' : '';
    if (field) { setWarn(''); fe.fail(field, msg); } else setWarn(msg);
  };
  const submit = async () => {
    if (saving) return;
    if (!f.place) { fe.fail('place', '만날 장소를 골라 주세요.'); return; }
    setSaving(true); setWarn(''); fe.clear();
    try { showWarn((await onSave(f)) || ''); }
    catch (error) { setWarn(error.message); }
    finally { setSaving(false); }
  };
  const [picking, setPicking] = useState(false);
  const [showOtherSports, setShowOtherSports] = useState(false);
  const placeInputRef = useRef(null);
  const set = (p) => { setF((cur) => withTitle({ ...cur, ...p })); setWarn(''); fe.clear(); };

  const editing = f.id ? groups.find((g) => g.id === f.id) : null;
  const minMax = Math.max(CAPACITY.min, editing ? joined(editing).length : 1);
  const priv = f.visibility === 'PRIVATE';
  const custom = !!f.place?.custom;
  const place = f.place && !custom && placeOptions(items, '', '').find((p) => p.place_id === f.place.place_id);
  const sports = place ? place.sports : [...new Map(items.map((it) => [it.sport_code, { code: it.sport_code, name: it.sport_name }])).values()];
  const primarySports = sports.length > 4 ? sports.filter((s) => PRIMARY_SPORTS.includes(s.code)) : sports;
  const otherSports = sports.length > 4 ? sports.filter((s) => !PRIMARY_SPORTS.includes(s.code)) : [];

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
      <button type="button" className="btn-primary" disabled={saving} onClick={submit}>
        {saving ? '저장 중…' : f.id ? '수정 완료' : priv ? '초대 전용 번개 모임 만들기' : '번개 모임 만들기'}
      </button>
    </div>
  );

  return (
    <Modal title={f.id ? '번개 모임 수정' : '번개 모임 만들기'} onClose={onClose} foot={foot} className="cl-modal">
      <div className="cl-form">
        <TabPill
          ariaLabel="공개 범위"
          tone="green"
          value={f.visibility}
          onChange={(v) => set({ visibility: v })}
          options={[
            { value: 'PUBLIC', label: '공개 번개 모임' },
            { value: 'PRIVATE', label: '초대 전용' },
          ]}
        />
        {priv && (
          <p className="gm-note" style={{ margin: 0 }}>
            {editing?.code ? '지금 참여 코드는 그대로 유지돼요.' : '저장하면 6자리 참여 코드가 만들어져 코드를 아는 이웃만 참여해요.'}
          </p>
        )}

        <label className={`cl-field${fe.cls('title')}`} data-field="title">
          <span>번개 모임 제목</span>
          <input
            className="cl-input"
            value={f.title}
            maxLength={TITLE_MAX}
            placeholder="예: 목요일 저녁 풋살 5:5"
            onChange={(e) => set({ title: e.target.value, titleAuto: false })}
          />
          <FieldErr fe={fe} name="title" />
        </label>

        <div className={`cl-row-two${fe.on('when') ? ' cl-when-invalid' : ''}`} data-field="when">
          <label className={`cl-field${fe.cls('when')}`}>
            <span>운동 날짜</span>
            <input className="cl-input" type="date" value={f.date} min={ymd(new Date())} onChange={(e) => set({ date: e.target.value })} />
          </label>
          <label className={`cl-field${fe.cls('when')}`}>
            <span>시작 시간</span>
            <input className="cl-input" type="time" value={f.start} onChange={(e) => set({ start: e.target.value })} />
          </label>
        </div>
        <FieldErr fe={fe} name="when" />

        <div className={`cl-field${fe.cls('place')}`} data-field="place">
          <span>만날 장소</span>
          {f.place && !custom && (
            <button type="button" className="cl-input gm-place-btn" onClick={() => setPicking(true)}>
              <span>{f.place.name}</span><em>변경</em>
            </button>
          )}
          {custom && (
            <div className="gm-meet">
              <p className="gm-meet-head">
                <b>지도에서 고른 위치</b>
                {f.place.near && <span> · {f.place.near.name} ({fmtM(f.place.near.meters)})</span>}
              </p>
              <div className="gm-input-wrap">
                <input
                  ref={placeInputRef}
                  className="cl-input"
                  value={f.place.name}
                  maxLength={MEET_NAME_MAX}
                  aria-label="번개 모임 위치 이름"
                  placeholder="위치 이름 (예: 은파호수 물빛다리 앞)"
                  onChange={(e) => set({ place: { ...f.place, name: e.target.value } })}
                />
                {f.place.name && (
                  <button
                    type="button"
                    className="gm-input-clear"
                    aria-label="위치 이름 지우기"
                    onClick={() => {
                      set({ place: { ...f.place, name: '' } });
                      placeInputRef.current?.focus();
                    }}
                  >
                    <svg width="14" height="14" viewBox="0 0 16 16" fill="none" aria-hidden="true">
                      <path d="M4 4l8 8M12 4l-8 8" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
                    </svg>
                  </button>
                )}
              </div>
            </div>
          )}
          <div className="cl-row-two">
            <button type="button" className="btn-ghost" onClick={() => setPicking(true)}>
              {f.place && !custom ? '다른 시설 고르기' : '시설 목록에서 고르기'}
            </button>
            <button type="button" className="btn-ghost" onClick={() => onPickMap(f)}>
              {custom ? '지도에서 다시 고르기' : '지도에서 직접 고르기'}
            </button>
          </div>
          <FieldErr fe={fe} name="place" />
        </div>

        <div className={`cl-field${fe.cls('sport')}`} data-field="sport">
          <span>운동 종목</span>
          <div className="cl-chip-wrap">
            {primarySports.map((s) => (
              <button
                key={s.code}
                type="button"
                className={`cl-pill${f.sport === s.code ? ' on' : ''}`}
                onClick={() => set({ sport: s.code })}
              >
                <SportIcon code={s.code} size={14} color={f.sport === s.code ? '#fff' : '#009b95'} />
                {s.name}
              </button>
            ))}
            {otherSports.length > 0 && (
              <button
                type="button"
                className={`cl-pill${showOtherSports || isOtherSport(f.sport) ? ' on' : ''}`}
                onClick={() => setShowOtherSports((v) => !v)}
              >
                기타 종목 {showOtherSports ? '▲' : '▼'}
              </button>
            )}
            {!sports.length && <span className="gm-note">장소를 먼저 골라 주세요.</span>}
          </div>
          {showOtherSports && otherSports.length > 0 && (
            <div className="cl-other-box">
              <p>파크골프·정구·국궁 등 기타 종목</p>
              <div className="cl-chip-wrap">
                {otherSports.map((s) => (
                  <button
                    key={s.code}
                    type="button"
                    className={`cl-pill${f.sport === s.code ? ' on' : ''}`}
                    onClick={() => set({ sport: s.code })}
                  >
                    {s.name}
                  </button>
                ))}
              </div>
            </div>
          )}
          <FieldErr fe={fe} name="sport" />
        </div>

        <div className={`cl-field${fe.cls('max')}`} data-field="max">
          <span>모집 정원 (나 포함 · 숫자 눌러 직접 입력)</span>
          <CapacityStepper
            value={f.max}
            min={minMax}
            max={CAPACITY.max}
            onChange={(max) => set({ max })}
            onWarn={setWarn}
          />
          <FieldErr fe={fe} name="max" />
        </div>

        <label className="cl-field">
          <span>준비물 · 안내 (선택)</span>
          <textarea
            className="cl-input"
            rows={3}
            maxLength={500}
            value={f.desc}
            placeholder="끝나는 시간·준비물·집결 장소 등을 적어 주세요."
            onChange={(e) => set({ desc: e.target.value })}
          />
        </label>

        {local && <p className="gm-note" style={{ margin: 0 }}>둘러보기 체험 모드 · 이 브라우저 탭에만 저장돼요 ({hostName})</p>}
        {warn && <p className="gm-warn" role="alert">{warn}</p>}
      </div>
    </Modal>
  );
}
