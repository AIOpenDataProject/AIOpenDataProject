// 종목별 색상과 아이콘 (SVG path, viewBox 0 0 24 24, stroke 아이콘)
// 데모(design/prototype_v1.html)에 있던 러닝·농구·헬스·자전거·축구 아이콘은 그대로 가져왔다.

const ICON = {
  run: '<circle cx="14" cy="4.9" r="1.9"/><path d="M13 8.6 9.6 10.3l-.7 3.3 2.7 1.6-1 4.8M11.4 15 8 19.8M14.9 10.8l2.7 1.2"/>',
  basket: '<circle cx="12" cy="12" r="8.6"/><path d="M12 3.4v17.2M3.4 12h17.2"/>',
  gym: '<path d="M4 9v6M7.2 6.6v10.8M16.8 6.6v10.8M20 9v6M7.2 12h9.6"/>',
  bike: '<circle cx="6" cy="17" r="3.3"/><circle cx="18" cy="17" r="3.3"/><path d="M9 17l3.4-7.4h4.2M11 9.6h3.4"/>',
  soccer: '<circle cx="12" cy="12" r="8.6"/><path d="m12 7.6 3.4 2.5-1.3 4H9.9l-1.3-4z"/>',
  tennis: '<circle cx="12" cy="12" r="8.6"/><path d="M5.5 6.5c3 2.5 3 8.5 0 11M18.5 6.5c-3 2.5-3 8.5 0 11"/>',
  badminton: '<path d="M7 17l6-6M13 11l3.5-7.5L21 8l-7.5 3.5z"/><circle cx="6" cy="18" r="2.2"/>',
  swim: '<path d="M3 15c2 0 2-1.5 4.5-1.5S9.5 15 12 15s2-1.5 4.5-1.5S18.5 15 21 15M3 19c2 0 2-1.5 4.5-1.5S9.5 19 12 19s2-1.5 4.5-1.5S18.5 19 21 19"/><circle cx="15" cy="6.5" r="1.8"/><path d="M6 11l4-3.5 3 2.5"/>',
  flag: '<path d="M7 21V4l9 3.5-9 3.5"/><path d="M4 21h8"/>',
  target: '<circle cx="12" cy="12" r="8.6"/><circle cx="12" cy="12" r="4.6"/><circle cx="12" cy="12" r="1"/>',
  mountain: '<path d="M3 19l6.5-11 4 6.5 2.5-3.5L21 19z"/>',
  skate: '<path d="M5 15V6h5l1 5 6 1.5c1.4.4 2 1.3 2 2.5H5z"/><circle cx="7" cy="19" r="1.6"/><circle cx="12" cy="19" r="1.6"/><circle cx="17" cy="19" r="1.6"/>',
  ice: '<path d="M12 3v18M4.2 7.5l15.6 9M4.2 16.5l15.6-9"/>',
  volley: '<circle cx="12" cy="12" r="8.6"/><path d="M12 3.4c2 3.5 2 7 0 8.6M12 12c-3.2 1.2-6.4 3.2-7.4 5M12 12c3.2 1.2 6.6 1 8.4-.6"/>',
  baseball: '<circle cx="12" cy="12" r="8.6"/><path d="M7 5.5c1.5 4 1.5 9 0 13M17 5.5c-1.5 4-1.5 9 0 13"/>',
  horse: '<path d="M6 20v-6l3-4 1-5 4 2 4 1-1 3-3-1-1 4v6"/>',
  people: '<circle cx="8" cy="5.5" r="1.8"/><circle cx="16" cy="5.5" r="1.8"/><path d="M8 9v6l-2 5M16 9v6l2 5M8 11h8"/>',
  mallet: '<path d="M5 19l9-9M12 6.5l5.5 5.5 2.5-2.5-5.5-5.5z"/><circle cx="6" cy="20" r="1.5"/>',
  bowl: '<circle cx="12" cy="13" r="6.5"/><circle cx="12" cy="13" r="2"/>',
};

// [아이콘, 색상, 검색어(동의어)]
const TABLE = {
  RUNNING: ['run', 'oklch(0.62 0.19 35)', ['러닝', '달리', '뛰', '조깅', '산책']],
  BASKETBALL: ['basket', 'oklch(0.60 0.19 350)', ['농구']],
  FITNESS: ['gym', 'oklch(0.56 0.16 278)', ['헬스', '웨이트', '근력', '짐']],
  CYCLING: ['bike', 'oklch(0.58 0.13 215)', ['자전거', '사이클', '라이딩']],
  SOCCER: ['soccer', 'oklch(0.55 0.15 152)', ['축구']],
  FUTSAL: ['soccer', 'oklch(0.60 0.14 128)', ['풋살']],
  TENNIS: ['tennis', 'oklch(0.66 0.15 110)', ['테니스']],
  SOFT_TENNIS: ['tennis', 'oklch(0.62 0.13 95)', ['정구', '소프트테니스']],
  BADMINTON: ['badminton', 'oklch(0.60 0.15 190)', ['배드민턴']],
  SWIMMING: ['swim', 'oklch(0.58 0.14 240)', ['수영']],
  BASEBALL: ['baseball', 'oklch(0.55 0.17 20)', ['야구']],
  VOLLEYBALL: ['volley', 'oklch(0.62 0.16 60)', ['배구']],
  JOKGU: ['basket', 'oklch(0.58 0.14 300)', ['족구']],
  GATEBALL: ['mallet', 'oklch(0.55 0.10 170)', ['게이트볼']],
  GOLF: ['flag', 'oklch(0.52 0.12 145)', ['골프']],
  PARK_GOLF: ['flag', 'oklch(0.58 0.12 135)', ['파크골프']],
  GROUND_GOLF: ['flag', 'oklch(0.62 0.11 120)', ['그라운드골프']],
  ATHLETICS: ['run', 'oklch(0.58 0.17 50)', ['육상', '트랙']],
  INLINE_SKATING: ['skate', 'oklch(0.60 0.16 320)', ['인라인', '스케이트']],
  ICE_SPORTS: ['ice', 'oklch(0.62 0.10 225)', ['빙상', '아이스', '스케이트장']],
  CLIMBING: ['mountain', 'oklch(0.50 0.10 60)', ['클라이밍', '암벽', '등반']],
  TRADITIONAL_ARCHERY: ['target', 'oklch(0.55 0.15 10)', ['국궁', '활쏘기', '양궁']],
  LAWN_BOWLS: ['bowl', 'oklch(0.56 0.09 180)', ['론볼']],
  HORSE_RIDING: ['horse', 'oklch(0.50 0.09 70)', ['승마']],
  SSIREUM: ['people', 'oklch(0.52 0.12 40)', ['씨름']],
};

export function sportInfo(code) {
  const [icon, color, words] = TABLE[code] || ['basket', 'oklch(0.55 0.05 160)', []];
  return { icon: ICON[icon], color, words };
}
