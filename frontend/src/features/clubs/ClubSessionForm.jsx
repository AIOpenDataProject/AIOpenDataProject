import { useState } from 'react';
import Modal from '../../components/Modal.jsx';
import TabPill from '../../components/TabPill.jsx';
import CapacityStepper from '../../components/CapacityStepper.jsx';
import useFieldError, { FieldErr } from '../../lib/useFieldError.jsx';

function tomorrowYmd() {
  const d = new Date(Date.now() + 86400000);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export default function ClubSessionForm({ club, initialPlace = null, busy, onSave, onClose }) {
  const hasInitialCoords = Number.isFinite(initialPlace?.lat) && Number.isFinite(initialPlace?.lng);
  const fallbackPlaceName = hasInitialCoords
    ? (initialPlace.name || '').trim()
    : (club.homePlaceName || club.regionName || '');
  const [sessionType, setSessionType] = useState('REGULAR');
  const [title, setTitle] = useState(`${club.title.slice(0, 20)} 정기 일정`);
  const [date, setDate] = useState(tomorrowYmd);
  const [start, setStart] = useState('19:00');
  const [max, setMax] = useState(12);
  const [meetName, setMeetName] = useState(fallbackPlaceName);
  const [desc, setDesc] = useState('');
  const [membersOnly, setMembersOnly] = useState(false);
  const [warn, setWarn] = useState('');
  const fe = useFieldError(); // 빠진·틀린 칸 표시

  const submit = async () => {
    if (title.trim().length < 2) return fe.fail('title', title.trim() ? '일정 제목을 2자 이상 입력해 주세요.' : '일정 제목을 입력해 주세요.');
    if (!date) return fe.fail('date', '날짜를 선택해 주세요.');
    if (!start) return fe.fail('start', '시작 시간을 선택해 주세요.');
    const resolvedName = meetName.trim() || fallbackPlaceName;
    if (hasInitialCoords && !resolvedName) return fe.fail('meet', '만날 장소를 입력해 주세요.');
    fe.clear();
    setWarn('');
    try {
      await onSave({
        placeId: hasInitialCoords ? (initialPlace.placeId || null) : (club.homePlaceId || null),
        meetLat: hasInitialCoords ? initialPlace.lat : (club.homeSpot?.lat ?? null),
        meetLng: hasInitialCoords ? initialPlace.lng : (club.homeSpot?.lng ?? null),
        meetName: resolvedName,
        title: title.trim(),
        desc: desc.trim(),
        date,
        start,
        max,
        sessionType,
        membersOnly,
      });
      onClose();
    } catch (err) {
      setWarn(err.message);
    }
  };

  const isLightning = sessionType === 'LIGHTNING';

  return (
    <Modal
      title={isLightning ? '모임 내 번개 일정 만들기' : '정기 일정 만들기'}
      onClose={onClose}
      className="cl-modal"
      foot={
        <div className="modal-foot">
          <button type="button" className="btn-primary" disabled={busy} onClick={submit}>
            {busy ? '등록 중…' : isLightning ? '번개 일정 등록하기' : '정기 일정 등록하기'}
          </button>
        </div>
      }
    >
      <div className="cl-form">
        <TabPill
          ariaLabel="일정 유형"
          tone="green"
          value={sessionType}
          onChange={(next) => {
            setSessionType(next);
            setTitle(`${club.title.slice(0, 20)} ${next === 'LIGHTNING' ? '번개 일정' : '정기 일정'}`);
          }}
          options={[
            { value: 'REGULAR', label: '정기 일정' },
            { value: 'LIGHTNING', label: '모임 내 번개 일정' },
          ]}
        />

        <label className={`cl-field${fe.cls('title')}`} data-field="title">
          <span>일정 제목</span>
          <input
            className="cl-input"
            value={title}
            maxLength={60}
            placeholder="예: 수요 정기 배드민턴"
            onChange={(e) => { setTitle(e.target.value); fe.clear('title'); }}
          />
          <FieldErr fe={fe} name="title" />
        </label>

        <div className="cl-row-two">
          <label className={`cl-field${fe.cls('date')}`} data-field="date">
            <span>날짜</span>
            <input className="cl-input" type="date" value={date} min={tomorrowYmd()} onChange={(e) => { setDate(e.target.value); fe.clear('date'); }} />
            <FieldErr fe={fe} name="date" />
          </label>
          <label className={`cl-field${fe.cls('start')}`} data-field="start">
            <span>시작 시간</span>
            <input className="cl-input" type="time" value={start} onChange={(e) => { setStart(e.target.value); fe.clear('start'); }} />
            <FieldErr fe={fe} name="start" />
          </label>
        </div>


        <label className={`cl-field${fe.cls('meet')}`} data-field="meet">
          <span>만날 장소</span>
          <input
            className="cl-input"
            value={meetName}
            maxLength={50}
            placeholder="예: 덕진공원 연화정 앞"
            onChange={(e) => { setMeetName(e.target.value); fe.clear('meet'); }}
          />
          <FieldErr fe={fe} name="meet" />
        </label>

        <div className="cl-field">
          <span>모집 정원 (숫자 눌러 직접 입력)</span>
          <CapacityStepper value={max} min={2} max={30} onChange={setMax} onWarn={setWarn} />
        </div>

        <label className="cl-toggle-row">
          <div>
            <strong>모임원에게만 일정 제목 공개</strong>
            <small>비회원에게는 잠금 표시로 보여 가입을 유도해요</small>
          </div>
          <input type="checkbox" role="switch" className="flo-switch" checked={membersOnly} onChange={(e) => setMembersOnly(e.target.checked)} />
        </label>

        <label className="cl-field">
          <span>준비물 · 안내 (선택)</span>
          <textarea
            className="cl-input"
            rows={3}
            maxLength={300}
            value={desc}
            placeholder="코트비 정산, 주차 위치, 준비물 등을 적어 주세요."
            onChange={(e) => setDesc(e.target.value)}
          />
        </label>

        {warn && <p className="gm-warn" role="alert">{warn}</p>}
      </div>
    </Modal>
  );
}
