// 시연용 계정과 예시 모임. 로그인 없이 둘러보기(체험 모드)에서만 쓴다 (localActivity.js).
// 장소는 data/clean/db_place.csv 의 값이고, 날짜는 오늘 기준으로 계산한다.
import { ymd } from './logic.js';

export const DEMO_USERS = [
  { id: 'u1', name: '지민', color: '#0f6e5a' },
  { id: 'u2', name: '서연', color: '#a93f1c' },
  { id: 'u3', name: '도윤', color: '#2f6b45' },
  { id: 'u4', name: '하준', color: '#5b4a9c' },
];

const PLACES = {
  SPORT_00127: ['덕진체련공원 풋살구장', '전주시', '전북특별자치도 전주시 덕진구 소리로 54'],
  SPORT_00120: ['화산체육관 종합관(배드민턴,농구,탁구)', '전주시', '전북특별자치도 전주시 완산구 백제대로 310'],
  PARK_018247: ['덕진공원', '전주시', '전북특별자치도 전주시 덕진구 권삼득로 390'],
  SPORT_00059: ['배산체육공원 농구장', '익산시', '전북특별자치도 익산시 동서로 21'],
  PARK_005260: ['은파공원', '군산시', '전북특별자치도 군산시 지곡동 332-3'],
  SPORT_00125: ['완산생활체육공원 테니스장', '전주시', '전북특별자치도 전주시 완산구 모악산자락길 22'],
  SPORT_00102: ['에코체육센터 수영장', '전주시', '전북특별자치도 전주시 덕진구 세병로 31'],
  SPORT_00063: ['수도산체육공원 배드민턴장', '익산시', '전북특별자치도 익산시 하나로3길 52'],
};

// 시설이 아니라 지도에서 직접 고른 위치로 만든 예시 모임
const MEET_POINTS = {
  MEET_HANBYEOK: { lat: 35.8117, lng: 127.1597, name: '한벽당 앞 전주천 산책로', municipality: '전주시' },
};

// [id, 장소, 종목, 제목, 설명, 오늘부터 며칠 뒤, 시작, 종료, 정원, 참여자(첫 번째가 모임장), 공개 범위, 코드]
const ROWS = [
  ['g1', 'SPORT_00127', 'FUTSAL', '저녁 풋살 5:5', '실력 상관없이 즐겁게 뛰어요. 조끼는 제가 챙겨 갈게요. 구장 이용은 시설에 문의해서 제가 신청해 둘게요.', 3, '19:00', '21:00', 10, ['u2', 'u3', 'u4']],
  ['g2', 'SPORT_00120', 'BADMINTON', '저녁 배드민턴 복식', '초보도 환영해요. 셔틀콕은 각자 하나씩 가져와 주세요.', 1, '20:00', '22:00', 4, ['u3', 'u2', 'u4']],
  ['g3', 'PARK_018247', 'RUNNING', '덕진공원 아침 러닝 5km', '천천히 대화하면서 달리는 페이스예요(6분 30초/km). 연꽃광장 쪽에서 만나요.', 2, '07:00', '08:00', 8, ['u4']],
  ['g4', 'SPORT_00059', 'BASKETBALL', '배산체육공원 3:3 농구', '반코트 3:3이에요. 인원이 다 찼어요.', 4, '18:00', '20:00', 3, ['u2', 'u3', 'u4']],
  ['g5', 'PARK_005260', 'RUNNING', '은파호수 새벽 러닝', '호수 한 바퀴 돌아요. 주차장 근처에서 출발해요.', 5, '06:30', '07:30', 6, ['u3']],
  ['g6', 'SPORT_00125', 'TENNIS', '테니스 랠리', '랠리 위주로 쳐요.', -3, '10:00', '12:00', 4, ['u1', 'u2']],
  ['g7', 'SPORT_00102', 'SWIMMING', '아침 자유 수영 같이 가요', '자유 수영 시간에 같이 가요. 이용료는 각자 내요.', 6, '07:00', '08:00', 5, ['u2', 'u1']],
  ['g9', 'MEET_HANBYEOK', 'RUNNING', '전주천 아침 조깅', '한벽당 앞 다리 밑에서 만나 전주천 따라 천천히 달려요. 지도에서 찍은 위치로 만든 예시 모임이에요.', 3, '07:30', '08:30', 6, ['u4', 'u3']],
  ['g8', 'SPORT_00063', 'BADMINTON', '회사 동호회 배드민턴 정모', '단톡방에서 정한 정기 모임이에요. 참여 코드는 단톡방 공지에 있어요.', 2, '19:30', '21:30', 8, ['u2', 'u3'], 'PRIVATE', '482915'],
];

export function seedGroups(now) {
  const at = now.toISOString();
  return ROWS.map(([id, placeId, sport, title, desc, days, start, end, max, users, visibility = 'PUBLIC', code = '']) => {
    const date = new Date(now.getTime());
    date.setDate(date.getDate() + days);
    const meet = MEET_POINTS[placeId];
    const [name, municipality, address] = meet ? [meet.name, meet.municipality, ''] : PLACES[placeId];
    const place = meet ? { place_id: '', custom: true, lat: meet.lat, lng: meet.lng, name, municipality, address }
      : { place_id: placeId, name, municipality, address };
    return {
      id, hostId: users[0], place, sport, title, desc,
      date: ymd(date), start, end, max, visibility, code, demo: true, createdAt: at, cancelledAt: null,
      members: users.map((userId, i) => ({ userId, role: i === 0 ? 'HOST' : 'MEMBER', status: 'JOINED', joinedAt: at, leftAt: null })),
    };
  });
}
