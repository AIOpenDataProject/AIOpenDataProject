import { useEffect, useRef, useState } from 'react';
import { keyOf, slotLabel, SUGGESTS } from '../lib/logic.js';
import Icon, { ICON } from './Icon.jsx';
import Row from './Row.jsx';

// AI 검색: 문장에서 종목·시간대·조건 낱말을 찾아 필터로 바꾼다 (규칙 기반)
export default function SearchPanel({ out, parsed, query, results, ctx, loading, onRun, onApply, onClose, onOpen }) {
  const [q, setQ] = useState(query);
  const input = useRef(null);
  useEffect(() => { setQ(query); }, [query]);
  useEffect(() => { const t = setTimeout(() => input.current?.focus(), 320); return () => clearTimeout(t); }, []);

  return (
    <section className={`overlay search${out ? ' out' : ''}`}>
      <div className="topbar">
        <button className="icon-btn" aria-label="뒤로" onClick={onClose}><Icon path={ICON.back} size={22} width={1.9} /></button>
        <div className="topbar-title">AI 검색</div>
      </div>
      <form className="search-input-row" onSubmit={(e) => { e.preventDefault(); onRun(q); }}>
        <input ref={input} type="search" placeholder="예: 오늘 저녁 군산에서 자전거" value={q} onChange={(e) => setQ(e.target.value)} enterKeyHint="search" />
        <button className="btn-primary" type="submit">찾기</button>
      </form>
      <div className="search-body no-scrollbar">
        {!parsed ? (
          <>
            <div className="search-help">원하는 운동과 조건을 말하듯 적으면 종목·시간대·장소 조건으로 바꿔 찾아 드려요.<br />(정해진 낱말로 조건을 읽는 방식이에요)</div>
            {SUGGESTS.map(([t, sub]) => (
              <button key={t} className="suggest" onClick={() => onRun(t)}>{t}<em>{sub}</em></button>
            ))}
          </>
        ) : (
          <>
            <div className="parsed">
              <div className="parsed-kicker">AI가 이해한 조건</div>
              <div className="parsed-chips">{parsed.chips.map(([k, v]) => <span key={k + v}>{k} <b>{v}</b></span>)}</div>
            </div>
            <div className="rest-label" style={{ paddingTop: 0 }}>{results.length}개 후보 · {slotLabel(ctx.slot)} 기준</div>
            {loading ? <div className="empty">계산하는 중이에요…</div> : results.slice(0, 6).map((it, i) => (
              <Row key={keyOf(it)} it={it} rank={i + 1} mode={ctx.mode} weather={ctx.weather} onOpen={() => onOpen(keyOf(it))} />
            ))}
            <button className="btn-primary" style={{ width: '100%', marginTop: 16 }} onClick={onApply}>지도에서 {results.length}개 모두 보기</button>
          </>
        )}
      </div>
    </section>
  );
}
