// 당근 실화면 기반 2단계 정기 모임 만들기 + 생성 직후 가입 조건(나이·성별·승인제) 설정 위자드.
import { useMemo, useState } from 'react';
import Modal from '../../components/Modal.jsx';
import SportIcon from '../../components/SportIcon.jsx';
import GroupMiniMap from '../groups/GroupMiniMap.jsx';
import { requestAiClubDraft } from './clubStore.js';
import ImageCropModal from './ImageCropModal.jsx';
import {
  AGE_PRESETS,
  isOtherSport,
  JEONBUK_REGIONS,
  OTHER_SPORT_CODE,
  PRIMARY_SPORTS,
  RADIUS_OPTIONS,
  SCHEDULE_PRESETS,
  SPORT_LABELS_FALLBACK,
} from './sportGroups.js';

const OTHER_SPORTS = Object.keys(SPORT_LABELS_FALLBACK).filter(
  (c) => c !== 'OTHER' && isOtherSport(c),
);

export default function ClubForm({
  initial = null,
  preset = null,
  sportName,
  busy,
  onCreate,
  onUpdate,
  onDone,
  onClose,
}) {
  const editing = !!initial;
  // step 1: 어떤 모임을 만들까요? | step 2: 모임을 소개해주세요 | step 3: 모임을 만들었어요(가입 조건)
  const [step, setStep] = useState(editing && preset?.openConditions ? 3 : 1);
  const [createdClub, setCreatedClub] = useState(initial);
  const [showOtherSports, setShowOtherSports] = useState(
    editing ? isOtherSport(initial.sport) : false,
  );

  // Step 1 state
  const defaultRegion =
    initial?.regionName ||
    preset?.regionName ||
    JEONBUK_REGIONS[0].name;
  const defaultRegionObj =
    JEONBUK_REGIONS.find((r) => defaultRegion.includes(r.name) || r.name.includes(defaultRegion)) ||
    JEONBUK_REGIONS[0];

  const [title, setTitle] = useState(initial?.title || '');
  const [sport, setSport] = useState(initial?.sport || preset?.sport || 'WALKING');
  const [coverImage, setCoverImage] = useState(initial?.coverImage || '');
  const [cropFileUrl, setCropFileUrl] = useState(null);
  const [regionName, setRegionName] = useState(defaultRegion);
  const [radiusIdx, setRadiusIdx] = useState(() => {
    const idx = RADIUS_OPTIONS.findIndex((r) => r.km === (initial?.radiusKm || 5));
    return idx >= 0 ? idx : 1;
  });
  const [homePlaceId, setHomePlaceId] = useState(initial?.homePlaceId || preset?.placeId || '');
  const [homePlaceName, setHomePlaceName] = useState(
    initial?.homePlaceName || preset?.placeName || '',
  );
  const [homeLat, setHomeLat] = useState(
    initial?.homeSpot?.lat ?? preset?.lat ?? defaultRegionObj.lat,
  );
  const [homeLng, setHomeLng] = useState(
    initial?.homeSpot?.lng ?? preset?.lng ?? defaultRegionObj.lng,
  );

  // Step 2 state (소개글 + AI)
  const [desc, setDesc] = useState(initial?.desc || '');
  const [aiOn, setAiOn] = useState(false);
  const [aiKeywords, setAiKeywords] = useState('');
  const [aiLoading, setAiLoading] = useState(false);

  // Step 3 state (생성 직후 조건 설정: 정기 주기, 나이, 성별, 승인제, 정원, 공개범위)
  const [scheduleText, setScheduleText] = useState(initial?.scheduleText || '');
  const [ageLabel, setAgeLabel] = useState(initial?.ageLabel || '누구나');
  const [ageMin, setAgeMin] = useState(initial?.ageMin ?? '');
  const [ageMax, setAgeMax] = useState(initial?.ageMax ?? '');
  const [customAge, setCustomAge] = useState(false);
  const [genderLimit, setGenderLimit] = useState(initial?.genderLimit || 'ALL');
  const [strictCondition, setStrictCondition] = useState(!!initial?.strictCondition);
  const [joinMode, setJoinMode] = useState(initial?.joinMode || 'DIRECT');
  const [joinQuestion, setJoinQuestion] = useState(
    initial?.joinQuestion || '간단한 자기소개와 활동 가능한 요일을 알려주세요.',
  );
  const [maxMembers, setMaxMembers] = useState(initial?.maxMembers || 30);
  const [visibility, setVisibility] = useState(initial?.visibility || 'PUBLIC');

  const [warn, setWarn] = useState('');

  const radius = RADIUS_OPTIONS[radiusIdx] || RADIUS_OPTIONS[1];
  const sName = useMemo(() => (c) => sportName?.(c) || SPORT_LABELS_FALLBACK[c] || c, [sportName]);

  const selectRegion = (r) => {
    setRegionName(r.name);
    if (!preset?.lat && !homePlaceId) {
      setHomeLat(r.lat);
      setHomeLng(r.lng);
    }
  };

  const pickAgePreset = (p) => {
    setCustomAge(false);
    setAgeLabel(p.label);
    setAgeMin(p.min ?? '');
    setAgeMax(p.max ?? '');
  };

  const generateAiDraft = async () => {
    setAiLoading(true);
    setWarn('');
    try {
      const res = await requestAiClubDraft({
        title: title.trim() || `${regionName} ${sName(sport)} 모임`,
        sportName: sName(sport),
        regionName,
        homePlaceName,
        scheduleText,
        ageLabel,
        genderLimit,
        joinMode,
        keywords: aiKeywords,
      });
      setDesc(res.draft);
    } catch (err) {
      setWarn(err.message);
    } finally {
      setAiLoading(false);
    }
  };

  const payload = () => ({
    title: title.trim(),
    sport,
    desc: desc.trim(),
    coverImage: coverImage || null,
    regionName,
    radiusKm: radius.km,
    homePlaceId: homePlaceId || null,
    homeLat: Number.isFinite(homeLat) ? homeLat : null,
    homeLng: Number.isFinite(homeLng) ? homeLng : null,
    homePlaceName: homePlaceName.trim() || null,
    scheduleText: scheduleText.trim(),
    ageLabel: customAge && ageMin && ageMax ? `${ageMin}~${ageMax}세` : ageLabel,
    ageMin: ageMin === '' || ageMin === null ? null : Number(ageMin),
    ageMax: ageMax === '' || ageMax === null ? null : Number(ageMax),
    genderLimit,
    strictCondition,
    joinMode,
    joinQuestion: joinMode === 'APPROVAL' ? joinQuestion.trim() : '',
    maxMembers,
    visibility,
  });

  const nextFromStep1 = () => {
    if (title.trim().length < 2) return setWarn('모임 이름을 2자 이상 입력해 주세요.');
    if (!sport) return setWarn('운동 종목을 선택해 주세요.');
    setWarn('');
    setStep(2);
  };

  const submitStep2 = async () => {
    setWarn('');
    try {
      if (editing) {
        const updated = await onUpdate(initial.id, payload());
        setCreatedClub(updated);
        setStep(3);
      } else {
        const created = await onCreate(payload());
        setCreatedClub(created);
        setStep(3);
      }
    } catch (err) {
      setWarn(err.message);
    }
  };

  const submitStep3 = async () => {
    if (customAge && ageMin && ageMax && Number(ageMin) > Number(ageMax)) {
      return setWarn('최소 나이가 최대 나이보다 클 수 없어요.');
    }
    setWarn('');
    try {
      const targetId = createdClub?.id || initial?.id;
      if (targetId) {
        await onUpdate(targetId, payload());
      }
      onDone?.(targetId);
    } catch (err) {
      setWarn(err.message);
    }
  };

  const modalTitle =
    step === 1
      ? editing
        ? '정기 모임 수정'
        : '정기 모임 만들기'
      : step === 2
        ? '모임 소개 작성'
        : '가입 조건 설정';

  const foot =
    step === 1 ? (
      <div className="modal-foot">
        <button type="button" className="btn-primary" onClick={nextFromStep1}>
          다음
        </button>
      </div>
    ) : step === 2 ? (
      <div className="modal-foot cl-foot-split">
        <button type="button" className="btn-ghost" onClick={() => setStep(1)}>
          이전
        </button>
        <button type="button" className="btn-primary" disabled={busy} onClick={submitStep2}>
          {busy ? '저장 중…' : editing ? '다음 (조건 설정)' : '모임 만들기'}
        </button>
      </div>
    ) : (
      <div className="modal-foot cl-foot-split">
        <button
          type="button"
          className="btn-ghost"
          onClick={() => onDone?.(createdClub?.id || initial?.id)}
        >
          건너뛰기
        </button>
        <button type="button" className="btn-primary" disabled={busy} onClick={submitStep3}>
          {busy ? '저장 중…' : '설정 완료'}
        </button>
      </div>
    );

  return (
    <Modal title={modalTitle} onClose={onClose} foot={foot} className="cl-modal">
      <div className="cl-progress" aria-hidden="true">
        <i style={{ width: `${step === 1 ? 35 : step === 2 ? 70 : 100}%` }} />
      </div>

      {step === 1 && (
        <div className="cl-form">
          <div className="cl-step-head">
            <h2>어떤 모임을 만들까요?</h2>
            <p>모임명, 대표 사진, 종목은 만든 후에도 언제든 수정할 수 있어요.</p>
          </div>

          <div className="cl-field">
            <span>대표 사진 (1:1 · 선택)</span>
            <div className="cl-photo-picker">
              <div className="cl-photo-preview">
                {coverImage ? (
                  <img src={coverImage} alt="모임 대표 사진" />
                ) : (
                  <SportIcon code={sport} size={32} color="#0f6e7e" />
                )}
              </div>
              <div className="cl-photo-btns">
                <label className="btn-ghost cl-photo-upload-btn">
                  {coverImage ? '사진 변경 · 영역 조절' : '📷 사진 올리기'}
                  <input
                    type="file"
                    accept="image/*"
                    hidden
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      if (!file) return;
                      const url = URL.createObjectURL(file);
                      setCropFileUrl(url);
                      e.target.value = '';
                    }}
                  />
                </label>
                {coverImage && (
                  <button type="button" className="btn-ghost" onClick={() => setCoverImage('')}>
                    기본 아이콘으로
                  </button>
                )}
                <small>선택 후 원하는 영역으로 확대·축소할 수 있어요.</small>
              </div>
            </div>
          </div>

          <label className="cl-field">
            <span>모임명</span>
            <input
              className="cl-input"
              value={title}
              maxLength={40}
              placeholder="모임명이 짧을수록 이해하기 쉬워요"
              onChange={(e) => {
                setTitle(e.target.value);
                setWarn('');
              }}
            />
          </label>

          <div className="cl-field">
            <span>운동 종목</span>
            <div className="cl-chip-wrap">
              {PRIMARY_SPORTS.map((code) => (
                <button
                  key={code}
                  type="button"
                  className={`cl-pill${sport === code ? ' on' : ''}`}
                  onClick={() => setSport(code)}
                >
                  <SportIcon code={code} size={14} color={sport === code ? '#fff' : '#0f6e7e'} />
                  {sName(code)}
                </button>
              ))}
              <button
                type="button"
                className={`cl-pill${sport === OTHER_SPORT_CODE ? ' on' : ''}`}
                onClick={() => {
                  setSport(OTHER_SPORT_CODE);
                  setShowOtherSports(true);
                }}
              >
                기타 (자유 운동)
              </button>
              <button
                type="button"
                className={`cl-pill${showOtherSports && sport !== OTHER_SPORT_CODE ? ' on' : ''}`}
                onClick={() => setShowOtherSports((v) => !v)}
              >
                세부 종목 {showOtherSports ? '▲' : '▼'}
              </button>
            </div>
            {showOtherSports && (
              <div className="cl-other-box">
                <p>기타(자유 운동)로 그대로 만들거나, 아래 세부 종목을 고를 수 있어요</p>
                <div className="cl-chip-wrap">
                  {OTHER_SPORTS.map((code) => (
                    <button
                      key={code}
                      type="button"
                      className={`cl-pill${sport === code ? ' on' : ''}`}
                      onClick={() => setSport(code)}
                    >
                      {sName(code)}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>

          <div className="cl-field">
            <span>활동 지역 (전북)</span>
            <div className="cl-chip-wrap">
              {JEONBUK_REGIONS.map((r) => (
                <button
                  key={r.name}
                  type="button"
                  className={`cl-pill${regionName === r.name ? ' on' : ''}`}
                  onClick={() => selectRegion(r)}
                >
                  {r.name}
                </button>
              ))}
            </div>
          </div>

          <div className="cl-field">
            <div className="cl-range-head">
              <span>활동 범위</span>
              <b>{radius.label}</b>
            </div>
            <input
              type="range"
              min={0}
              max={RADIUS_OPTIONS.length - 1}
              step={1}
              value={radiusIdx}
              className="cl-range"
              aria-label="활동 범위"
              onChange={(e) => setRadiusIdx(Number(e.target.value))}
            />
            <div className="cl-range-labels">
              <span>가까운 동네</span>
              <span>전북 인근</span>
            </div>
            {Number.isFinite(homeLat) && Number.isFinite(homeLng) && (
              <div className="cl-map-preview">
                <GroupMiniMap lat={homeLat} lng={homeLng} label={homePlaceName || `${regionName} (${radius.km}km)`} />
                <span className="cl-radius-badge">반경 {radius.km}km</span>
              </div>
            )}
          </div>

          <label className="cl-field">
            <span>자주 모이는 장소 (선택)</span>
            <input
              className="cl-input"
              value={homePlaceName}
              maxLength={50}
              placeholder="예: 덕진공원 연화정 앞, 군산 실내배드민턴장"
              onChange={(e) => setHomePlaceName(e.target.value)}
            />
          </label>

          {warn && <p className="gm-warn" role="alert">{warn}</p>}
        </div>
      )}

      {step === 2 && (
        <div className="cl-form">
          <div className="cl-step-head">
            <h2>모임을 소개해주세요</h2>
            <p>활동 중심으로 소개를 작성하면 더 많은 이웃이 가입해요.</p>
          </div>

          <div className="cl-ai-box">
            <label className="cl-ai-toggle">
              <span>✨ AI로 본문 작성하기</span>
              <input
                type="checkbox"
                checked={aiOn}
                onChange={(e) => {
                  const next = e.target.checked;
                  setAiOn(next);
                  if (next && !desc.trim()) generateAiDraft();
                }}
              />
            </label>
            {aiOn && (
              <div className="cl-ai-controls">
                <input
                  className="cl-input"
                  value={aiKeywords}
                  maxLength={120}
                  placeholder="강조할 키워드 (예: 초보 환영, 매주 수요일, 회비 없음)"
                  onChange={(e) => setAiKeywords(e.target.value)}
                />
                <button
                  type="button"
                  className="btn-ghost cl-ai-btn"
                  disabled={aiLoading}
                  onClick={generateAiDraft}
                >
                  {aiLoading ? 'AI 작성 중…' : '✨ 소개글 다시 생성'}
                </button>
              </div>
            )}
          </div>

          <label className="cl-field">
            <div className="cl-range-head">
              <span>모임 소개</span>
              <small className="mono">{desc.length}/500</small>
            </div>
            <textarea
              className="cl-input"
              rows={6}
              maxLength={500}
              value={desc}
              placeholder="활동 중심으로 모임을 소개해주세요. 소개를 잘 작성한 모임은 2배 많은 이웃이 가입해요."
              onChange={(e) => setDesc(e.target.value)}
            />
          </label>

          <div className="cl-tip-box">
            <strong>TIP 이런 내용으로 모임을 소개해보세요.</strong>
            <ul>
              <li>주로 어떤 활동을 하나요?</li>
              <li>언제, 어디에서 자주 활동하나요?</li>
              <li>어떤 이웃과 함께하고 싶나요?</li>
              <li>모임에서 지켜야 할 규칙이나 준비물이 있나요?</li>
            </ul>
          </div>

          {warn && <p className="gm-warn" role="alert">{warn}</p>}
        </div>
      )}

      {step === 3 && (
        <div className="cl-form">
          <div className="cl-step-head">
            <h2>{editing ? '가입 조건 및 운영 설정' : '모임을 만들었어요!\n어떤 멤버와 함께하고 싶나요?'}</h2>
            <p>원하는 조건만 골라 두면 딱 맞는 이웃에게 추천해 드려요.</p>
          </div>

          <div className="cl-field">
            <span>정기 활동 주기</span>
            <div className="cl-chip-wrap">
              {SCHEDULE_PRESETS.map((s) => (
                <button
                  key={s}
                  type="button"
                  className={`cl-pill${scheduleText === s ? ' on' : ''}`}
                  onClick={() => setScheduleText(s)}
                >
                  {s}
                </button>
              ))}
            </div>
            <input
              className="cl-input"
              value={scheduleText}
              maxLength={60}
              placeholder="직접 입력 (예: 매주 수·금 오후 7시)"
              onChange={(e) => setScheduleText(e.target.value)}
            />
          </div>

          <div className="cl-field">
            <span>나이대</span>
            <div className="cl-chip-wrap">
              {AGE_PRESETS.map((p) => (
                <button
                  key={p.label}
                  type="button"
                  className={`cl-pill${!customAge && ageLabel === p.label ? ' on' : ''}`}
                  onClick={() => pickAgePreset(p)}
                >
                  {p.label}
                </button>
              ))}
              <button
                type="button"
                className={`cl-pill${customAge ? ' on' : ''}`}
                onClick={() => setCustomAge(true)}
              >
                직접 입력
              </button>
            </div>
            {customAge && (
              <div className="cl-row-two">
                <input
                  className="cl-input"
                  type="number"
                  min={10}
                  max={99}
                  value={ageMin}
                  placeholder="최소 나이 (예: 20)"
                  onChange={(e) => setAgeMin(e.target.value)}
                />
                <input
                  className="cl-input"
                  type="number"
                  min={10}
                  max={99}
                  value={ageMax}
                  placeholder="최대 나이 (예: 35)"
                  onChange={(e) => setAgeMax(e.target.value)}
                />
              </div>
            )}
          </div>

          <div className="cl-field">
            <span>성별</span>
            <div className="cl-chip-wrap">
              {[
                ['ALL', '누구나'],
                ['F', '여성'],
                ['M', '남성'],
              ].map(([code, label]) => (
                <button
                  key={code}
                  type="button"
                  className={`cl-pill${genderLimit === code ? ' on' : ''}`}
                  onClick={() => setGenderLimit(code)}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          <div className="cl-radio-card">
            <span className="cl-radio-title">가입 대상 설정</span>
            <label className="cl-radio-item">
              <input
                type="radio"
                name="strictCond"
                checked={!strictCondition}
                onChange={() => setStrictCondition(false)}
              />
              <div>
                <strong>누구나 가입 신청 가능</strong>
                <small>선택한 나이대·성별은 모임 추천 용도로 사용해요.</small>
              </div>
            </label>
            <label className="cl-radio-item">
              <input
                type="radio"
                name="strictCond"
                checked={strictCondition}
                onChange={() => setStrictCondition(true)}
              />
              <div>
                <strong>선택한 조건만 가입 가능</strong>
                <small>설정한 나이대·성별 조건에 맞는 이웃만 가입할 수 있어요.</small>
              </div>
            </label>
          </div>

          <div className="cl-radio-card">
            <span className="cl-radio-title">가입 방식</span>
            <label className="cl-radio-item">
              <input
                type="radio"
                name="joinMode"
                checked={joinMode === 'DIRECT'}
                onChange={() => setJoinMode('DIRECT')}
              />
              <div>
                <strong>바로 가입</strong>
                <small>조건만 맞으면 별도 승인 없이 바로 멤버가 돼요.</small>
              </div>
            </label>
            <label className="cl-radio-item">
              <input
                type="radio"
                name="joinMode"
                checked={joinMode === 'APPROVAL'}
                onChange={() => setJoinMode('APPROVAL')}
              />
              <div>
                <strong>모임장 승인 후 가입</strong>
                <small>가입 질문을 받고 모임장이 승인한 이웃만 합류해요.</small>
              </div>
            </label>
            {joinMode === 'APPROVAL' && (
              <input
                className="cl-input"
                value={joinQuestion}
                maxLength={150}
                placeholder="가입 신청자에게 물을 질문 (예: 구력과 활동 가능 요일)"
                onChange={(e) => setJoinQuestion(e.target.value)}
              />
            )}
          </div>

          <div className="cl-row-two">
            <div className="cl-field">
              <span>최대 정원 ({maxMembers}명)</span>
              <div className="gm-stepper">
                <button type="button" className="btn-ghost" onClick={() => setMaxMembers((v) => Math.max(3, v - 5))}>−</button>
                <b>{maxMembers}명</b>
                <button type="button" className="btn-ghost" onClick={() => setMaxMembers((v) => Math.min(100, v + 5))}>+</button>
              </div>
            </div>
            <div className="cl-field">
              <span>공개 범위</span>
              <div className="cl-seg-two">
                <button type="button" className={visibility === 'PUBLIC' ? 'on' : ''} onClick={() => setVisibility('PUBLIC')}>공개</button>
                <button type="button" className={visibility === 'PRIVATE' ? 'on' : ''} onClick={() => setVisibility('PRIVATE')}>초대 전용</button>
              </div>
            </div>
          </div>

          {warn && <p className="gm-warn" role="alert">{warn}</p>}
        </div>
      )}
      {cropFileUrl && (
        <ImageCropModal
          fileUrl={cropFileUrl}
          onConfirm={(dataUrl) => {
            setCoverImage(dataUrl);
            URL.revokeObjectURL(cropFileUrl);
            setCropFileUrl(null);
          }}
          onClose={() => {
            URL.revokeObjectURL(cropFileUrl);
            setCropFileUrl(null);
          }}
        />
      )}
    </Modal>
  );
}
