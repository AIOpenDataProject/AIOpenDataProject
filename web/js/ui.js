// 화면 그리기 담당: 종목 칩, 날씨 카드, 목록 카드, 상세 화면.

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const orUnknown = (v) => (v === null || v === undefined || v === '' ? '미확인' : esc(v));

const FEE = { FREE: '무료', PAID: '유료', UNKNOWN: '요금 미확인' };
const OPEN = { OPEN: ['open', '운영 중'], CLOSED: ['closed', '운영 종료'], UNKNOWN: ['', '운영 미확인'] };
const SCORE_LABEL = { sport: '종목', weather: '날씨', distance: '거리', amenity: '편의시설' };

export function renderChips(el, sports, selected, onToggle) {
  el.innerHTML = '';
  const all = document.createElement('button');
  all.className = 'chip' + (selected.size === 0 ? ' on' : '');
  all.textContent = '전체';
  all.onclick = () => onToggle(null);
  el.appendChild(all);
  // 장소가 많은 종목부터
  for (const s of [...sports].sort((a, b) => b.place_count - a.place_count)) {
    if (s.place_count === 0) continue;
    const chip = document.createElement('button');
    chip.className = 'chip' + (selected.has(s.sport_code) ? ' on' : '');
    chip.textContent = `${s.sport_name} ${s.place_count}`;
    chip.onclick = () => onToggle(s.sport_code);
    el.appendChild(chip);
  }
}

export function renderWeather(el, w) {
  if (!w.available) {
    const why = w.reason === 'NO_API_KEY' ? '기상청 키 없음' : w.reason === 'OUT_OF_RANGE' ? '예보 범위 밖' : '불러오기 실패';
    el.textContent = `날씨 정보 없음 (${why}) · 날씨 점수 제외`;
    return;
  }
  // 브라우저 시간대와 상관없이 한국 시각 그대로 보여주기 위해 문자열에서 시(hour)를 꺼냄
  const issuedHour = Number(w.issued_at.slice(11, 13));
  el.textContent = `${w.sky ?? ''} ${w.temp_c ?? '-'}°C · 강수 ${w.pop ?? '-'}% · 바람 ${w.wind_ms ?? '-'}m/s · 습도 ${w.humidity ?? '-'}% (기상청 ${issuedHour}시 발표)`;
}

function tags(item) {
  const [cls, text] = OPEN[item.open_status] || OPEN.UNKNOWN;
  return `
    <span class="tag ${cls}">${text}</span>
    <span class="tag">${item.is_indoor ? '실내' : '야외'}</span>
    <span class="tag">${FEE[item.fee_type] || '요금 미확인'}</span>
    ${item.has_parking ? '<span class="tag">주차</span>' : ''}
    ${item.has_toilet ? '<span class="tag">화장실</span>' : ''}`;
}

export function renderList(el, items, onClick) {
  if (items.length === 0) {
    el.innerHTML = '<p class="muted">조건에 맞는 장소가 없어요. 필터를 줄여 보세요.</p>';
    return;
  }
  el.innerHTML = '';
  for (const item of items) {
    const card = document.createElement('article');
    card.className = 'card';
    card.innerHTML = `
      <div class="card-head">
        <div>
          <h3>${esc(item.name)}</h3>
          <div class="meta">${esc(item.sport_name)} · ${esc(item.municipality)} · ${item.distance_km}km (약 ${item.travel_min_est}분)</div>
        </div>
        <div class="score">${item.score.total}</div>
      </div>
      <div class="tags">${tags(item)}</div>
      <ul class="reasons">${item.reasons.map((r) => `<li>${esc(r)}</li>`).join('')}</ul>`;
    card.onclick = () => onClick(item);
    el.appendChild(card);
  }
}

export function renderDetail(el, place, rec, weights, onBack) {
  const addrLabel = place.address_kind === 'PARCEL' ? '[지번] ' : '';
  const hours = (h) => (h ? `${h[0]} ~ ${h[1]}` : '미확인');
  const bars = rec
    ? Object.entries(SCORE_LABEL)
        .map(([k, label]) => {
          const v = rec.score[k];
          if (v === null) return `<div class="bar"><span>${label}</span><span class="muted">날씨 정보 없음</span><span></span></div>`;
          return `<div class="bar"><span>${label}</span><div class="track"><div class="fill" style="width:${(v / weights[k]) * 100}%"></div></div><span>${v}/${weights[k]}</span></div>`;
        })
        .join('')
    : '';
  const directions = `https://map.kakao.com/link/to/${encodeURIComponent(place.name)},${place.lat},${place.lng}`;

  el.innerHTML = `
    <button class="btn" id="detail-back">← 목록</button>
    <h2>${esc(place.name)}</h2>
    <div class="tags">${tags(place)}</div>
    ${rec ? `<h3>적합도 ${rec.score.total}점 · ${esc(rec.sport_name)}</h3>${bars}` : ''}
    <dl>
      <dt>주소</dt><dd>${addrLabel}${orUnknown(place.address)}</dd>
      <dt>거리</dt><dd>${place.distance_km ?? '-'}km (약 ${place.travel_min_est ?? '-'}분, 추정)</dd>
      <dt>평일</dt><dd>${hours(place.hours.weekday)}</dd>
      <dt>주말</dt><dd>${hours(place.hours.weekend)}</dd>
      <dt>휴무</dt><dd>${orUnknown(place.hours.closed_days)}</dd>
      <dt>이용료</dt><dd>${FEE[place.fee_type] || ''} ${place.fee_text ? esc(place.fee_text) : ''}</dd>
      <dt>신청</dt><dd>${orUnknown(place.application_method)}</dd>
      <dt>전화</dt><dd>${orUnknown(place.phone)}</dd>
      <dt>종목</dt><dd>${place.sports.map((s) => esc(s.sport_name)).join(', ') || '미확인'}</dd>
      ${place.park ? `<dt>공원</dt><dd>${orUnknown(place.park.category)} · ${place.park.area_m2 ? Math.round(place.park.area_m2).toLocaleString() + '㎡' : '면적 미확인'}</dd>
      <dt>운동시설</dt><dd>${orUnknown(place.park.sport_facilities)}</dd>` : ''}
    </dl>
    <p><a class="btn" href="${directions}" target="_blank" rel="noopener">카카오맵 길찾기</a>
       ${place.website ? `<a class="btn" href="${esc(place.website)}" target="_blank" rel="noopener">홈페이지</a>` : ''}</p>
    <h3>근처 주차장 (500m)</h3>
    <ul>${place.nearby_parking.map((p) => `<li>${esc(p.name)} · ${p.distance_m}m · ${FEE[p.fee_type] || '혼합'}</li>`).join('') || '<li>없음</li>'}</ul>
    <h3>근처 화장실 (500m)</h3>
    <ul>${place.nearby_toilets.map((t) => `<li>${esc(t.name)} · ${t.distance_m}m · ${orUnknown(t.open_hours)}</li>`).join('') || '<li>없음</li>'}</ul>`;
  el.querySelector('#detail-back').onclick = onBack;
}
