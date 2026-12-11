import { useEffect, useRef, useState } from 'react';
import { api, cachedBikeRoute } from '../lib/api.js';
import { placePhoto } from '../lib/placePhotos.js';
import { AIR_CLASS, airBad, airDetail, airOk, airText, directionsUrl, feeLabel, placeWeather, keyOf, MODES, openLabel, PARTS, rank, shortWhy, slotAt, slotLabel, whyReasons } from '../lib/logic.js';
import { sportInfo } from '../lib/sports.js';
import { amenitiesFrom } from '../features/map/logic.js';
import Icon, { ICON } from './Icon.jsx';
import SportIcon from './SportIcon.jsx';
import PlaceGroups from '../features/groups/PlaceGroups.jsx';
import './Detail.css';
import Odometer from './Odometer.jsx';

const hoursText = (pair) => (pair ? `${pair[0]}–${pair[1]}` : null);

// 선 아이콘
const svg = (d, s = 22) => <svg width={s} height={s} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{d}</svg>;
const IC = {
  temp: svg(<><path d="M10 14.5V5a2 2 0 1 1 4 0v9.5a4 4 0 1 1-4 0z" /><path d="M12 11v6" /></>),
  rain: svg(<><path d="M7 15.5a4 4 0 0 1-.6-7.95A5.5 5.5 0 0 1 17 8a3.75 3.75 0 0 1 .5 7.5z" /><path d="m9 18-1 2M13 18l-1 2M17 18l-1 2" /></>),
  wind: svg(<><path d="M3 9h11a2.5 2.5 0 1 0-2.5-2.5" /><path d="M3 13h15a2.5 2.5 0 1 1-2.5 2.5" /><path d="M3 17h7" /></>),
  drop: svg(<><path d="M12 3.5s6 6.2 6 10.5a6 6 0 0 1-12 0c0-4.3 6-10.5 6-10.5z" /></>),
  car: svg(<><path d="M5 16v-4.5L7 7h10l2 4.5V16" /><path d="M3.5 16h17v2.5h-17zM5 11.5h14" /></>),
  toilet: svg(<><circle cx="8" cy="4.5" r="1.6" /><circle cx="16" cy="4.5" r="1.6" /><path d="M6 21v-6H4.5l1.5-7h4l1.5 7H10v6M14 21v-8h-1V8h6v5h-1v8" /></>),
  pin: svg(<><path d="M12 21s7-6.3 7-11a7 7 0 1 0-14 0c0 4.7 7 11 7 11z" /><circle cx="12" cy="10" r="2.4" /></>, 16),
  chev: svg(<path d="m6 9 6 6 6-6" />, 14),
  right: svg(<path d="m9 6 6 6-6 6" />, 14),
  pen: svg(<><path d="M4 20h4L19 9l-4-4L4 16z" /><path d="m13.5 6.5 4 4" /></>, 16),
  chat: svg(<path d="M4 12a8 8 0 1 1 3.2 6.4L4 19.5l1-3.4A8 8 0 0 1 4 12z" />, 26),
};

// 원형 점수 (100점 만점)
// 원형 점수: 화면이 열릴 때 0에서, 점수가 바뀌면 이전 점수에서 시계 방향으로 차오른다.
// 고리와 가운데 숫자가 같은 값으로 함께 움직인다.
const RING_MS = 900;
const easeOut = (t) => 1 - (1 - t) ** 3;
function useCountTo(target) {
  const [shown, setShown] = useState(0);
  const from = useRef(0);
  useEffect(() => {
    const start = from.current;
    if (start === target || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
      from.current = target; setShown(target); return undefined;
    }
    let raf, t0;
    const step = (now) => {
      t0 ??= now;
      const k = Math.min(1, (now - t0) / RING_MS);
      const v = start + (target - start) * easeOut(k);
      from.current = v; setShown(v);
      if (k < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [target]);
  return shown;
}

function ScoreRing({ value }) {
  const v = Math.max(0, Math.min(100, value || 0));
  const shown = useCountTo(v);
  const r = 41, c = 2 * Math.PI * r;
  return (
    <div className="dt-ring" role="progressbar" aria-label="추천 점수" aria-valuemin={0} aria-valuemax={100} aria-valuenow={v} aria-valuetext={`${v}점 (100점 만점)`}>
      <svg width="96" height="96" viewBox="0 0 96 96" aria-hidden="true">
        <circle cx="48" cy="48" r={r} fill="none" stroke="#e6eeee" strokeWidth="7" />
        <circle cx="48" cy="48" r={r} fill="none" stroke="#009b95" strokeWidth="7" strokeLinecap="round"
          strokeDasharray={c} strokeDashoffset={c * (1 - shown / 100)} transform="rotate(-90 48 48)"
          style={{ opacity: shown > 0.3 ? 1 : 0 }} />
      </svg>
      <div aria-hidden="true"><b><Odometer value={v} /></b><span>100점 만점</span></div>
    </div>
  );
}

function KV({ k, v, dim }) {
  return <div className="dt-kv"><span>{k}</span><span className={dim ? 'dim' : ''}>{v}</span></div>;
}

// 반경 500m 안의 공공 주차장·화장실: 개수 · 가장 가까운 곳 · 위치 보기
function AmenityRow({ kind, list, coords, onShow }) {
  const label = kind === 'parking' ? '주차장' : '화장실';
  const nearest = list?.length ? [...list].sort((a, b) => (a.distance_m ?? 1e9) - (b.distance_m ?? 1e9))[0] : null;
  return (
    <div className="dt-amenity">
      <span className="dt-am-icon">{kind === 'parking' ? IC.car : IC.toilet}</span>
      <div className="dt-am-text">
        <b>{list?.length ? `${label} ${list.length}곳` : label}</b>
        <span>{!list ? '불러오는 중…' : nearest ? `${nearest.name}${nearest.distance_m != null ? ` · ${nearest.distance_m}m` : ''}` : '반경 500m 안에서 확인 안 됨'}</span>
      </div>
      {list?.length > 0 && (
        <button type="button" className="dt-am-btn" disabled={!coords.length} onClick={onShow}>위치 보기{IC.right}</button>
      )}
    </div>
  );
}

// 장소·코스 상세. 목록에 있던 점수는 바로 보여 주고, 운영시간·주변 시설은 상세 API로 받아 채운다.
export default function Detail({ it, out, ctx, base, weights, saved, onSave, onClose, onMapView, onOpen, groupModel, onShowAmenities }) {
  const [whyOpen, setWhyOpen] = useState(false);
  const isRoute = it.kind === 'ROUTE';
  // 상세 패널이 열린 채 다른 장소·코스를 누르면 첫 렌더에는 이전 장소의 응답이 남아 있다.
  // 응답이 어느 장소 것인지 함께 기억해 두고, 지금 장소 것일 때만 쓴다(PC에서 코스 상세가 하얗게 깨지던 문제).
  const dataKey = isRoute ? `R:${it.route_id}` : `P:${it.place_id}`;
  const [loaded, setLoaded] = useState({ key: null, data: null, error: null });
  const data = loaded.key === dataKey ? loaded.data : null;
  const error = loaded.key === dataKey ? loaded.error : null;
  const { slot, mode, items } = ctx;
  const w = placeWeather(it, ctx.weather); // 점수에 쓴 장소 시·군 예보와 같은 값
  const regional = w !== ctx.weather;

  useEffect(() => {
    let alive = true;
    setLoaded({ key: null, data: null, error: null });
    const params = { lat: base.lat, lng: base.lng, mode };
    const req = isRoute ? cachedBikeRoute(it.route_id, params) : api.place(it.place_id, { ...params, at: slotAt(slot) });
    req.then((d) => alive && setLoaded({ key: dataKey, data: d, error: null }))
      .catch((e) => alive && setLoaded({ key: dataKey, data: null, error: e.message }));
    return () => { alive = false; };
  }, [dataKey, it.place_id, it.route_id, isRoute, base, slot, mode]);

  const info = sportInfo(it.sport_code), sl = slotLabel(slot);
  const photo = placePhoto(it);
  const siblings = isRoute ? [] : items.filter((x) => x.place_id === it.place_id);
  const issued = w?.available ? `${w.issued_at.slice(11, 13)}시 발표` : '예보 없음';
  const amenities = amenitiesFrom(data);
  const showAmenity = (kind) => onShowAmenities({ ...amenities, place: it, kind });
  const openTone = it.open_status === 'OPEN' ? 'ok' : it.open_status === 'CLOSED' ? 'no' : 'unk';

  return (
    <section className={`overlay detail dt${out ? ' out' : ''}`}>
      <div className="topbar">
        <button className="icon-btn" aria-label="뒤로" onClick={onClose}><Icon path={ICON.back} size={22} width={1.9} /></button>
        <div className="topbar-title">{isRoute ? '코스 상세 정보' : '시설 상세 정보'}</div>
      </div>
      <div className="detail-body no-scrollbar">
        {photo ? (
          <figure className="photo has-img">
            <img src={photo.src} alt="" />
            <figcaption>
              <a href={photo.page} target="_blank" rel="noopener noreferrer">{isRoute ? '자전거 코스' : '종목'} 대표 사진 · {photo.by} · {photo.license}</a>
            </figcaption>
          </figure>
        ) : (
          <div className="photo"><span>{isRoute ? '코스 대표 지점 사진 준비 중' : '장소 사진 준비 중'}</span></div>
        )}
        {/* 기본 정보 */}
        <section className="dt-sec dt-head">
          <div className="dt-act" style={{ color: info.color }}>
            <SportIcon code={it.sport_code} size={16} />{it.sport_name}
            <span className="dt-act-kind">· {isRoute ? '자전거 추천코스' : it.is_indoor ? '실내' : '야외'}</span>
          </div>
          <h1>{it.name}</h1>
          <div className="dt-addr">{isRoute && `${it.start_name} 출발 · `}{it.address || '주소 정보 없음'}{it.address_kind === 'PARCEL' && ' [지번]'}</div>
          {!isRoute && (
            <div className="dt-status">
              <span className={`dt-open ${openTone}`}><i />{openLabel(it.open_status, slot)}</span>
              <span className="dt-fee">· {feeLabel(it)}</span>
            </div>
          )}
          <div className="dt-dist">{IC.pin}{it.distance_km}km · {MODES[mode]} {it.travel_min_est}분{isRoute && ` · 코스 ${it.course_km}km`}</div>
        </section>

        {siblings.length > 1 && (
          <div className="act-tabs dt-acts no-scrollbar">
            {siblings.map((s) => (
              <button key={s.sport_code} className={`act-tab${s.sport_code === it.sport_code ? ' on' : ''}`} onClick={() => onOpen(keyOf(s))}>
                <span><SportIcon code={s.sport_code} size={14} />{s.sport_name}</span><b><Odometer value={s.score.total} /></b>
              </button>
            ))}
          </div>
        )}

        {/* 운동 추천 점수 */}
        <section className="dt-sec">
          <div className="dt-sec-head"><h2>운동 추천 점수</h2><span>{sl} 기준</span></div>
          <div className="dt-score">
            <ScoreRing value={it.score.total} />
            <div className="dt-score-text">
              <b>{it.sport_name} 추천 장소 {rank(items, it)}위</b>
              <p>{shortWhy(it, ctx)}</p>
              <small>시설 자체의 품질이나 리뷰 평점과는 다른 점수예요.</small>
            </div>
          </div>
          <div className="dt-bars">
            {PARTS.map(([k, label]) => {
              const max = weights[k] || 0, v = it.score[k];
              const missing = v === null || v === undefined;
              return (
                <div className="dt-bar" key={k}>
                  <span>{label}</span>
                  <span className="dt-track"><i style={{ width: missing || !max ? 0 : `${Math.round((v / max) * 100)}%` }} /></span>
                  <span className={`dt-num${missing ? ' dim' : ''}`}>{missing ? '정보 없음' : `${v}/${max}`}</span>
                </div>
              );
            })}
          </div>
          <button type="button" className={`dt-why-toggle${whyOpen ? ' open' : ''}`} aria-expanded={whyOpen} onClick={() => setWhyOpen((v) => !v)}>
            추천 이유 {whyOpen ? '접기' : '자세히 보기'}{IC.chev}
          </button>
          {whyOpen && (
            <div className="dt-why">
              <ul>
                {whyReasons(it, ctx).map((r) => (
                  <li key={r.k} className={r.tone}><span>{r.k}</span>{r.v}</li>
                ))}
              </ul>
              <p className="dt-src">
                데이터 출처 · 전북 공공데이터({isRoute ? '군산시 자전거 추천코스' : '체육시설·도시공원'}, 주차장·공중화장실), 기상청 단기예보({issued}){airOk(it.air) ? ', 에어코리아 대기질' : ''}
              </p>
            </div>
          )}
        </section>

        {/* 운동 시간대 날씨 (점수에 쓴 예보와 같은 값) */}
        <section className="dt-sec">
          <div className="dt-sec-head"><h2>운동 시간대 날씨</h2><span>{sl}</span></div>
          {w?.available ? (
            <>
              <div className="dt-wx">
                {[[IC.temp, `${w.temp_c}°C`, '기온'], [IC.rain, `${w.pop}%`, '강수확률'], [IC.wind, `${w.wind_ms}m/s`, '풍속'], [IC.drop, `${w.humidity}%`, '습도']].map(([icon, v, k]) => (
                  <div key={k}><span className="dt-wx-icon">{icon}</span><b>{v}</b><span>{k}</span></div>
                ))}
              </div>
              {it.is_indoor && <p className="dt-line">실내 시설이라 날씨 점수를 만점으로 계산했어요.</p>}
            </>
          ) : (
            <p className="dt-line">이 시간대 예보를 받지 못해 날씨 점수는 빼고 계산했어요.</p>
          )}
          {airOk(it.air) && (
            <div className={`dt-air ${AIR_CLASS[it.air.grade]}`}>
              <span>대기질 <b>{it.air.label}</b></span>
              <em>{it.air.scope === 'PROVINCE' ? '전북 평균' : it.air.municipality} · {airText(it.air)} · {airDetail(it.air)}</em>
              {airBad(it.air) && <em>{it.is_indoor ? '실내 시설이라 미세먼지 감점이 없어요.' : `야외라 날씨 점수에서 ${it.air.grade >= 4 ? '60' : '30'}%를 깎았어요.`}</em>}
            </div>
          )}
          <p className="dt-src">{regional ? `${w.municipality} · ` : '기준 위치 · '}기상청 단기예보{w?.available ? ` (${issued})` : ''}{airOk(it.air) ? ' · 에어코리아' : ''}</p>
        </section>

        {isRoute ? (
          <>
            <section className="dt-sec">
              <div className="dt-sec-head"><h2>코스 정보</h2></div>
              <KV k="코스 거리" v={`${it.course_km}km`} />
              <KV k="출발 지점" v={it.start_name} />
              <KV k={`${sl} 풍속`} v={w?.available ? `${w.wind_ms}m/s` : '예보 없음'} dim={!w?.available} />
              {data?.route_path && <p className="dt-desc">{data.route_path}</p>}
              <p className="dt-line">지도의 점선은 경유지를 직선으로 이은 것이라 실제 도로 모양과 달라요.</p>
            </section>
            <section className="dt-sec">
              <div className="dt-sec-head"><h2>경유지</h2>{data && <span>{data.points.length}곳</span>}</div>
              {!data ? <p className="dt-line">불러오는 중…</p> : data.points.map((p, i) => (
                <div className="wp" key={p.order}>
                  <span className="wp-dot">
                    <i style={{ borderColor: i === 0 ? info.color : '#bcd3c9', background: i === 0 ? info.color : '#fff' }} /><s />
                  </span>
                  <span className="wp-text">{p.name}<em>{i === 0 && '출발 · '}{p.address}</em></span>
                </div>
              ))}
            </section>
          </>
        ) : (
          <section className="dt-sec">
            <div className="dt-sec-head"><h2>시설 이용 정보</h2></div>
            {!data && !error && <KV k="운영시간" v="불러오는 중…" dim />}
            {data && <KV k="평일 운영시간" v={hoursText(data.hours.weekday) || '정보 없음'} dim={!data.hours.weekday} />}
            {data && <KV k="주말 운영시간" v={hoursText(data.hours.weekend) || '정보 없음'} dim={!data.hours.weekend} />}
            {data?.hours.closed_days && <KV k="휴무일" v={data.hours.closed_days} />}
            <KV k="이용료" v={data?.fee_text || feeLabel(it)} dim={!data?.fee_text && it.fee_type === 'UNKNOWN'} />
            {data?.application_method && <KV k="신청 방법" v={data.application_method} />}
            {data?.phone && <KV k="전화" v={<a className="dt-tel" href={`tel:${data.phone.replace(/[^\d+]/g, '')}`}>{data.phone}</a>} />}
            {data?.park && <KV k="공원 구분" v={data.park.category || '정보 없음'} dim={!data.park.category} />}
            {data?.park?.area_m2 && <KV k="공원 면적" v={`${Math.round(data.park.area_m2).toLocaleString()}㎡`} />}
            {data?.park?.sport_facilities && <p className="dt-desc">공원 운동시설: {data.park.sport_facilities}</p>}
          </section>
        )}

        {/* 주변 편의시설 (시설 안이 아니라 반경 500m 안) */}
        <section className="dt-sec">
          <div className="dt-sec-head"><h2>주변 편의시설</h2><span>{isRoute ? '출발지 ' : ''}반경 500m</span></div>
          <AmenityRow kind="parking" list={data?.nearby_parking ?? (error ? [] : null)} coords={amenities.parking} onShow={() => showAmenity('parking')} />
          <AmenityRow kind="toilet" list={data?.nearby_toilets ?? (error ? [] : null)} coords={amenities.toilet} onShow={() => showAmenity('toilet')} />
          <p className="dt-foot-note">시설 안이 아니라 주변 500m 안의 공공 주차장·화장실이에요.</p>
          {error && <p className="dt-line">상세 정보를 불러오지 못했어요: {error}</p>}
        </section>

        <PlaceGroups it={it} model={groupModel} />

        {/* 리뷰: 장소 리뷰 기능은 아직 서버에 없다 */}
        <section className="dt-sec">
          <div className="dt-sec-head">
            <h2>리뷰</h2>
            <button type="button" className="dt-text-btn" onClick={() => ctx.toast('리뷰 쓰기는 아직 준비 중이에요')}>{IC.pen}리뷰 쓰기</button>
          </div>
          <div className="dt-empty">
            {IC.chat}
            <p>아직 등록된 리뷰가 없어요.</p>
            <small>리뷰 작성 기능은 준비 중이에요.</small>
          </div>
        </section>
      </div>
      <div className="bottom-bar dt-bottom">
        <button className={`dt-save${saved ? ' on' : ''}`} onClick={onSave} aria-label={saved ? '저장됨' : '저장'} aria-pressed={saved}>
          <Icon path={ICON.save} size={20} stroke={saved ? '#009b95' : '#142b30'} fill={saved ? '#009b95' : 'none'} />
        </button>
        <button className="dt-map-btn" onClick={onMapView}><Icon path={ICON.map} size={17} />지도에서 보기</button>
        <a className="dt-nav-btn" href={directionsUrl(it, base)} target="_blank" rel="noopener noreferrer">
          <Icon path={ICON.nav} size={18} stroke="#fff" />{isRoute ? '출발지 길찾기' : '길찾기'}
        </a>
      </div>
    </section>
  );
}
