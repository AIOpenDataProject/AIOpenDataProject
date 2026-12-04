import { useState } from 'react';
import Modal from '../../components/Modal.jsx';

function tomorrowYmd() {
  const d = new Date(Date.now() + 86400000);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

const REPEAT_OPTIONS = [
  { count: 1, interval: 7, label: '1회만' },
  { count: 2, interval: 7, label: '매주 2회' },
  { count: 4, interval: 7, label: '매주 4회' },
  { count: 6, interval: 7, label: '매주 6회' },
  { count: 4, interval: 14, label: '격주 4회' },
];

export default function ClubSessionForm({ club, busy, onSave, onClose }) {
  const [sessionType, setSessionType] = useState('REGULAR');
  const [title, setTitle] = useState(`${club.title.slice(0, 20)} 정기 운동`);
  const [date, setDate] = useState(tomorrowYmd);
  const [start, setStart] = useState('19:00');
  const [max, setMax] = useState(12);
  const [meetName, setMeetName] = useState(club.homePlaceName || club.regionName);
  const [desc, setDesc] = useState('');
  const [membersOnly, setMembersOnly] = useState(false);
  const [repeatIdx, setRepeatIdx] = useState(0);
  const [warn, setWarn] = useState('');

  const rep = REPEAT_OPTIONS[repeatIdx];

  const submit = async () => {
    if (title.trim().length < 2) return setWarn('일정 제목을 2자 이상 입력해 주세요.');
    if (!date || !start) return setWarn('날짜와 시작 시간을 선택해 주세요.');
    setWarn('');
    try {
      await onSave({
        placeId: club.homePlaceId || null,
        meetLat: club.homeSpot?.lat ?? null,
        meetLng: club.homeSpot?.lng ?? null,
        meetName: meetName.trim() || club.homePlaceName || club.regionName,
        title: title.trim(),
        desc: desc.trim(),
        date,
        start,
        max,
        sessionType,
        membersOnly,
        repeatCount: rep.count,
        repeatIntervalDays: rep.interval,
      });
      onClose();
    } catch (err) {
      setWarn(err.message);
    }
  };

  return (
    <Modal
      title="모임 일정 만들기"
      onClose={onClose}
      className="cl-modal"
      foot={
        <div className="modal-foot">
          <button type="button" className="btn-primary" disabled={busy} onClick={submit}>
            {busy ? '등록 중…' : rep.count > 1 ? `반복 일정 ${rep.count}건 한 번에 등록` : '일정 등록하기'}
          </button>
        </div>
      }
    >
      <div className="cl-form">
        <div className="cl-seg-two">
          <button
            type="button"
            className={sessionType === 'REGULAR' ? 'on' : ''}
            onClick={() => {
              setSessionType('REGULAR');
              setTitle(`${club.title.slice(0, 20)} 정기 운동`);
            }}
          >
            정기 일정
          </button>
          <button
            type="button"
            className={sessionType === 'LIGHTNING' ? 'on' : ''}
            onClick={() => {
              setSessionType('LIGHTNING');
              setTitle(`${club.title.slice(0, 20)} 번개 운동`);
            }}
          >
            번개 일정
          </button>
        </div>

        <label className="cl-field">
          <span>일정 제목</span>
          <input
            className="cl-input"
            value={title}
            maxLength={60}
            placeholder="예: 수요 정기 배드민턴"
            onChange={(e) => setTitle(e.target.value)}
          />
        </label>

        <div className="cl-row-two">
          <label className="cl-field">
            <span>첫 날짜</span>
            <input className="cl-input" type="date" value={date} min={tomorrowYmd()} onChange={(e) => setDate(e.target.value)} />
          </label>
          <label className="cl-field">
            <span>시작 시간</span>
            <input className="cl-input" type="time" value={start} onChange={(e) => setStart(e.target.value)} />
          </label>
        </div>

        <div className="cl-field">
          <span>반복 일정 (정기 모임용 · 최대 6회)</span>
          <div className="cl-chip-wrap">
            {REPEAT_OPTIONS.map((opt, idx) => (
              <button
                key={opt.label}
                type="button"
                className={`cl-pill${repeatIdx === idx ? ' on' : ''}`}
                onClick={() => setRepeatIdx(idx)}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        <label className="cl-field">
          <span>만날 장소</span>
          <input
            className="cl-input"
            value={meetName}
            maxLength={50}
            placeholder="예: 덕진공원 연화정 앞"
            onChange={(e) => setMeetName(e.target.value)}
          />
        </label>

        <div className="cl-field">
          <span>모집 정원 ({max}명)</span>
          <div className="gm-stepper">
            <button type="button" className="btn-ghost" onClick={() => setMax((v) => Math.max(2, v - 1))}>−</button>
            <b>{max}명</b>
            <button type="button" className="btn-ghost" onClick={() => setMax((v) => Math.min(30, v + 1))}>+</button>
          </div>
        </div>

        <label className="cl-toggle-row">
          <div>
            <strong>모임원에게만 일정 제목 공개</strong>
            <small>비회원에게는 잠금 표시로 보여 가입을 유도해요</small>
          </div>
          <input type="checkbox" checked={membersOnly} onChange={(e) => setMembersOnly(e.target.checked)} />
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
