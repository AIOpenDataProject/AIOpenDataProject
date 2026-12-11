import { useEffect, useState } from 'react';
import { api, cachedBikeRoute } from '../lib/api.js';
import { placePhoto } from '../lib/placePhotos.js';
import { AIR_CLASS, airBad, airDetail, airOk, airText, directionsUrl, feeLabel, placeWeather, keyOf, MODES, PARTS, rank, slotAt, slotLabel, whyReasons } from '../lib/logic.js';
import { sportInfo } from '../lib/sports.js';
import Icon, { ICON } from './Icon.jsx';
import SportIcon from './SportIcon.jsx';
import PlaceGroups from '../features/groups/PlaceGroups.jsx';
import AmenityActions from '../features/map/AmenityActions.jsx';

const OPEN_TEXT = { OPEN: '운영 중', CLOSED: '운영시간 아님', UNKNOWN: '확인 필요' };
const hoursText = (pair) => (pair ? `${pair[0]}–${pair[1]}` : null);

function KV({ k, v, dim }) {
  return <div className="kv"><span>{k}</span><span className={dim ? 'dim' : ''}>{v}</span></div>;
}

function Amenity({ label, list }) {
  if (!list) return <KV k={label} v="불러오는 중…" dim />;
  if (!list.length) return <KV k={label} v="반경 500m 안에서 확인 안 됨" dim />;
  return <KV k={label} v={`있음 · ${list[0].name} ${list[0].distance_m}m`} />;
}

// 장소·코스 상세. 목록에 있던 점수는 바로 보여 주고, 운영시간·주변 시설은 상세 API로 받아 채운다.
export default function Detail({ it, out, ctx, base, weights, saved, onSave, onClose, onMapView, onOpen, groupModel, onShowAmenities }) {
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

  return (
    <section className={`overlay detail${out ? ' out' : ''}`}>
      <div className="topbar">
        <button className="icon-btn" aria-label="뒤로" onClick={onClose}><Icon path={ICON.back} size={22} width={1.9} /></button>
        <div className="topbar-title">{it.name}</div>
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
        <div className="d-head">
          <div className="d-act" style={{ color: info.color }}><SportIcon code={it.sport_code} size={16} />{it.sport_name}{isRoute && ' · 자전거 추천코스'}</div>
          <h1>{it.name}</h1>
          <div className="d-addr">
            {isRoute && `${it.start_name} 출발 · `}{it.address || '주소 정보 없음'}{it.address_kind === 'PARCEL' && ' [지번]'}
          </div>
        </div>

        {siblings.length > 1 && (
          <div className="act-tabs no-scrollbar">
            {siblings.map((s) => {
              return (
                <button key={s.sport_code} className={`act-tab${s.sport_code === it.sport_code ? ' on' : ''}`} onClick={() => onOpen(keyOf(s))}>
                  <span><SportIcon code={s.sport_code} size={14} />{s.sport_name}</span><b>{s.score.total}</b>
                </button>
              );
            })}
          </div>
        )}

        <div className="d-score">
          <b>{it.score.total}</b>
          <div>{it.sport_name} 적합도 · {sl} 기준<br /><span>{it.sport_name} 후보 중 {rank(items, it)}순위 · 장소의 절대 품질 점수가 아닙니다</span></div>
        </div>
        <div className="d-sec first">
          <div className="bars-list">
            {PARTS.map(([k, label]) => {
              const max = weights[k] || 0, v = it.score[k];
              const missing = v === null || v === undefined;
              return (
                <div className="bar" key={k}>
                  <span>{label}</span>
                  <span className="track"><i style={{ width: missing || !max ? 0 : `${Math.round((v / max) * 100)}%` }} /></span>
                  <span className="num" style={missing ? { color: '#89a399' } : undefined}>{missing ? '정보 없음' : `${v}/${max}`}</span>
                </div>
              );
            })}
          </div>
        </div>

        <div className="why">
          <div className="why-head">
            <b>추천 이유</b>
            <span className="why-tag">점수 규칙으로 계산</span>
          </div>
          <div className="why-sub">{it.sport_name} 후보 중 {rank(items, it)}순위 · {sl} 기준</div>
          <ul className="why-list">
            {whyReasons(it, ctx).map((r) => (
              <li key={r.k} className={`why-item ${r.tone}`}>
                <span className="why-k">{r.k}</span>
                <span className="why-v">{r.v}</span>
              </li>
            ))}
          </ul>
          <div className="src">
            <b>데이터 출처</b> 전북 공공데이터({isRoute ? '군산시 자전거 추천코스' : '체육시설·도시공원'}, 주차장·공중화장실) · 기상청 단기예보({issued}){airOk(it.air) ? ' · 에어코리아 대기질' : ''}
            <br />같은 조건이면 늘 같은 결과가 나오고, 확인되지 않은 정보는 넣지 않아요.
          </div>
        </div>

        <div className="d-sec" style={{ borderTop: 0 }}>
          <h3>{sl} 날씨 · {regional ? `${w.municipality} · ` : ''}기상청 단기예보</h3>
          {w?.available && (
            <div className="wx-grid">
              {[['기온', `${w.temp_c}°`], ['강수', `${w.pop}%`], ['풍속', `${w.wind_ms}`], ['습도', `${w.humidity}%`]].map(([k, v]) => (
                <div className="wx" key={k}><div>{k}</div><b>{v}</b></div>
              ))}
            </div>
          )}
          {!w?.available ? (
            <div className="note">이 시간대 예보를 받지 못했어요 ({w?.reason || '알 수 없음'}). 날씨 점수는 빼고 계산했습니다.</div>
          ) : it.is_indoor ? (
            <div className="note"><b>실내 시설</b>이라 날씨 점수를 만점으로 계산했습니다.</div>
          ) : (
            <div className="note">
              {w.sky}{w.precip_type && w.precip_type !== '없음' ? ` · ${w.precip_type}` : ''} · {regional ? `${w.municipality}청 격자(${w.nx}, ${w.ny}) 예보로 점수를 계산했습니다.` : `기준 위치 격자(${w.nx}, ${w.ny}) 예보입니다.`}
            </div>
          )}
          {airOk(it.air) && (
            <div className={`air-card ${AIR_CLASS[it.air.grade]}`}>
              <span><b>대기질 · {it.air.scope === 'PROVINCE' ? '전북 평균' : it.air.municipality}</b><span className="air-badge">{it.air.label}</span></span>
              <em>{airText(it.air)} · {airDetail(it.air)}</em>
              {airBad(it.air) && (
                <em>{it.is_indoor ? '실내 시설이라 미세먼지 감점이 없습니다.' : `야외라 날씨 점수에서 ${it.air.grade >= 4 ? '60' : '30'}%를 깎았습니다.`}</em>
              )}
            </div>
          )}
        </div>

        {isRoute ? (
          <>
            <div className="d-sec">
              <h3>코스 정보</h3>
              <KV k="코스 거리" v={`${it.course_km}km`} />
              <KV k="출발 지점" v={it.start_name} />
              <KV k="기준 위치에서 출발지까지" v={`${it.distance_km}km · ${MODES[mode]} ${it.travel_min_est}분`} />
              <KV k={`${sl} 풍속`} v={w?.available ? `${w.wind_ms}m/s` : '예보 없음'} dim={!w?.available} />
              {data?.route_path && <p className="d-desc">{data.route_path}</p>}
              <div className="note"><b>지도의 점선은 경유지를 직선으로 이은 것</b>이라 실제 도로 모양과 다릅니다.</div>
            </div>
            <div className="d-sec">
              <h3>경유지 {data ? `${data.points.length}곳` : ''}</h3>
              {!data ? <div className="note">불러오는 중…</div> : data.points.map((p, i) => (
                <div className="wp" key={p.order}>
                  <span className="wp-dot">
                    <i style={{ borderColor: i === 0 ? info.color : '#bcd3c9', background: i === 0 ? info.color : '#fff' }} /><s />
                  </span>
                  <span className="wp-text">{p.name}<em>{i === 0 && '출발 · '}{p.address}</em></span>
                </div>
              ))}
            </div>
          </>
        ) : (
          <div className="d-sec">
            <h3>이용 정보</h3>
            <KV k="실내 / 야외" v={it.is_indoor ? '실내' : '야외'} />
            <KV k={`${sl} 운영 상태`} v={OPEN_TEXT[it.open_status]} dim={it.open_status !== 'OPEN'} />
            {data && <KV k="평일 운영시간" v={hoursText(data.hours.weekday) || '정보 없음'} dim={!data.hours.weekday} />}
            {data && <KV k="주말 운영시간" v={hoursText(data.hours.weekend) || '정보 없음'} dim={!data.hours.weekend} />}
            {data?.hours.closed_days && <KV k="휴무일" v={data.hours.closed_days} />}
            <KV k="이용료" v={data?.fee_text || feeLabel(it)} dim={!data?.fee_text && it.fee_type === 'UNKNOWN'} />
            {data?.application_method && <KV k="신청 방법" v={data.application_method} />}
            {data?.phone && <KV k="전화" v={data.phone} />}
            {data?.park && <KV k="공원 구분" v={data.park.category || '정보 없음'} dim={!data.park.category} />}
            {data?.park?.area_m2 && <KV k="공원 면적" v={`${Math.round(data.park.area_m2).toLocaleString()}㎡`} />}
            {data?.park?.sport_facilities && <p className="d-desc">공원 운동시설: {data.park.sport_facilities}</p>}
          </div>
        )}

        <PlaceGroups it={it} model={groupModel} />

        <div className="d-sec">
          <h3>편의시설 · {isRoute ? '출발지' : '장소'} 반경 500m</h3>
          <Amenity label="주차장" list={data?.nearby_parking} />
          <Amenity label="화장실" list={data?.nearby_toilets} />
          <AmenityActions data={data} place={it} onShow={onShowAmenities} />
          {error && <div className="note">상세 정보를 불러오지 못했어요: {error}</div>}
        </div>

        <div className="d-sec">
          <h3>리뷰</h3>
          <div className="rating"><b>—</b><span>아직 리뷰가 없어요</span></div>
          <div className="note">리뷰 기능은 중간발표 이후에 열 예정이에요. 지금은 공공데이터와 날씨만으로 점수를 계산합니다.</div>
          <button className="btn-outline" onClick={() => ctx.toast('리뷰 기능은 중간발표 이후에 열립니다')}>리뷰 쓰기</button>
        </div>
      </div>
      <div className="bottom-bar">
        <button className={`btn-save${saved ? ' on' : ''}`} onClick={onSave} aria-label={saved ? '저장됨' : '저장'}>
          <Icon path={ICON.save} size={19} stroke={saved ? '#fff' : '#142b30'} fill={saved ? '#fff' : 'none'} />
        </button>
        <button className="btn-ghost btn-with-icon" onClick={onMapView}><Icon path={ICON.map} size={17} />지도에서 보기</button>
        <a className="btn-primary btn-with-icon" href={directionsUrl(it, base)} target="_blank" rel="noopener noreferrer">
          <Icon path={ICON.nav} size={18} stroke="#fff" />{isRoute ? '출발지 길찾기' : '길찾기'}
        </a>
      </div>
    </section>
  );
}
