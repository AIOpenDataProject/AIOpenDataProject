// 종목별 아이콘·색상·검색 동의어.
// 아이콘은 Material Design Icons(@mdi/js, Apache-2.0)의 채워진 24x24 모양을 쓴다.
// 공·라켓·도구 모양이라 종목을 바로 알아보기 쉽고, 작은 지도 마커에서도 뭉개지지 않는다.
import {
  mdiBadminton, mdiBaseballBat, mdiBasketball, mdiBike, mdiBowArrow, mdiBowling, mdiCarabiner, mdiCricket,
  mdiDotsHorizontalCircle, mdiDumbbell, mdiGolf, mdiGolfTee, mdiHorseHuman, mdiKabaddi, mdiRollerblade, mdiRun, mdiRunFast, mdiSkate,
  mdiSoccer, mdiSoccerField, mdiSwim, mdiTennis, mdiTennisBall, mdiVolleyball, mdiWalk,
} from '@mdi/js';

// [아이콘, 색상, 검색어(동의어)]
const TABLE = {
  WALKING: [mdiWalk, 'oklch(0.58 0.14 165)', ['걷기', '산책', '워킹', '트레킹']],
  RUNNING: [mdiRun, 'oklch(0.62 0.19 35)', ['러닝', '달리', '뛰', '조깅']],
  BASKETBALL: [mdiBasketball, 'oklch(0.62 0.18 55)', ['농구']],
  FITNESS: [mdiDumbbell, 'oklch(0.56 0.16 278)', ['헬스', '웨이트', '근력', '짐']],
  CYCLING: [mdiBike, 'oklch(0.58 0.13 215)', ['자전거', '사이클', '라이딩']],
  SOCCER: [mdiSoccer, 'oklch(0.55 0.15 152)', ['축구']],
  FUTSAL: [mdiSoccerField, 'oklch(0.60 0.14 128)', ['풋살']],
  TENNIS: [mdiTennis, 'oklch(0.64 0.15 115)', ['테니스']],
  SOFT_TENNIS: [mdiTennisBall, 'oklch(0.62 0.13 95)', ['정구', '소프트테니스']],
  BADMINTON: [mdiBadminton, 'oklch(0.60 0.15 190)', ['배드민턴']],
  SWIMMING: [mdiSwim, 'oklch(0.58 0.14 240)', ['수영']],
  BASEBALL: [mdiBaseballBat, 'oklch(0.55 0.17 20)', ['야구']],
  VOLLEYBALL: [mdiVolleyball, 'oklch(0.60 0.19 350)', ['배구']],
  JOKGU: [mdiSoccer, 'oklch(0.58 0.14 300)', ['족구']],
  GATEBALL: [mdiCricket, 'oklch(0.55 0.10 170)', ['게이트볼']],
  GOLF: [mdiGolf, 'oklch(0.52 0.12 145)', ['골프']],
  PARK_GOLF: [mdiGolfTee, 'oklch(0.58 0.12 135)', ['파크골프']],
  GROUND_GOLF: [mdiGolfTee, 'oklch(0.55 0.11 100)', ['그라운드골프']],
  ATHLETICS: [mdiRunFast, 'oklch(0.58 0.17 50)', ['육상', '트랙']],
  INLINE_SKATING: [mdiRollerblade, 'oklch(0.60 0.16 320)', ['인라인', '스케이트']],
  ICE_SPORTS: [mdiSkate, 'oklch(0.62 0.10 225)', ['빙상', '아이스', '스케이트장']],
  CLIMBING: [mdiCarabiner, 'oklch(0.50 0.10 60)', ['클라이밍', '암벽', '등반']],
  TRADITIONAL_ARCHERY: [mdiBowArrow, 'oklch(0.55 0.15 10)', ['국궁', '활쏘기', '양궁']],
  LAWN_BOWLS: [mdiBowling, 'oklch(0.56 0.09 180)', ['론볼']],
  HORSE_RIDING: [mdiHorseHuman, 'oklch(0.50 0.09 70)', ['승마']],
  SSIREUM: [mdiKabaddi, 'oklch(0.52 0.12 40)', ['씨름']],
  OTHER: [mdiDotsHorizontalCircle, 'oklch(0.52 0.06 210)', ['기타', '자유', '운동']],
};

// path: SVG <path d="..."> 값 (fill 로 칠함)
export function sportInfo(code) {
  const [path, color, words] = TABLE[code] || [mdiRun, 'oklch(0.55 0.05 160)', []];
  return { path, color, words };
}

// 지도 마커처럼 문자열 HTML이 필요한 곳에서 쓰는 SVG
export function sportSvg(code, size, color) {
  return `<svg viewBox="0 0 24 24" width="${size}" height="${size}" fill="${color}"><path d="${sportInfo(code).path}"/></svg>`;
}
