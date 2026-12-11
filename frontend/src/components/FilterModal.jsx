import { DIST_ALL, MODES, NEEDS, actHas, toggleAct } from '../lib/logic.js';
import Modal from './Modal.jsx';

function Opts({ options, isOn, onPick }) {
  return (
    <div className="opts">
      {options.map(([value, label]) => (
        <button key={value} className={`opt${isOn(value) ? ' on' : ''}`} onClick={() => onPick(value)}>{label}</button>
      ))}
    </div>
  );
}

// 조건 필터. 고르는 즉시 목록·지도에 반영되고, 아래 버튼은 결과 개수를 보여 준다.
export default function FilterModal({ out, onClose, act, setAct, filters, setFilters, mode, setMode, counts, resultCount, onReset, onApply }) {
  const set = (patch) => setFilters({ ...filters, ...patch });
  const toggleNeed = (n) => set({ needs: filters.needs.includes(n) ? filters.needs.filter((x) => x !== n) : [...filters.needs, n] });
  const foot = (
    <div className="modal-foot">
      <button className="btn-ghost" onClick={onReset}>초기화</button>
      <button className="btn-primary" onClick={onApply}>{resultCount ? `${resultCount}개 결과 보기` : '조건 적용'}</button>
    </div>
  );
  return (
    <Modal title="조건 필터" out={out} onClose={onClose} foot={foot}>
      <div className="f-group">
        <div className="f-label">활동 · 여러 개 선택 가능</div>
        <Opts options={[['ALL', '전체'], ...counts.map(([c, s]) => [c, s.name])]} isOn={(v) => actHas(act, v)} onPick={(v) => setAct(toggleAct(act, v))} />
      </div>
      <div className="f-group">
        <div className="f-label">이용료</div>
        <Opts options={[['ALL', '전체'], ['FREE', '무료'], ['PAID', '유료']]} isOn={(v) => filters.price === v} onPick={(v) => set({ price: v })} />
      </div>
      <div className="f-group">
        <div className="f-label">실내 / 야외</div>
        <Opts options={[['ALL', '전체'], ['INDOOR', '실내'], ['OUTDOOR', '야외']]} isOn={(v) => filters.io === v} onPick={(v) => set({ io: v })} />
      </div>
      <div className="f-group">
        <div className="f-label">편의시설 · 반경 500m 안에 있는 곳만</div>
        <Opts options={Object.entries(NEEDS)} isOn={(v) => filters.needs.includes(v)} onPick={toggleNeed} />
      </div>
      <div className="f-group">
        <div className="f-label">이동 수단 · 걸리는 시간과 거리 점수에 반영</div>
        <Opts options={Object.entries(MODES)} isOn={(v) => mode === v} onPick={setMode} />
      </div>
      <div className="f-group">
        <div className="f-label">거리 <b>{filters.maxDist < DIST_ALL ? `${filters.maxDist}km 이내` : '제한 없음'}</b></div>
        <input type="range" min="1" max={DIST_ALL} step="1" value={filters.maxDist} onChange={(e) => set({ maxDist: +e.target.value })} />
      </div>
    </Modal>
  );
}
