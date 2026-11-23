// 아래 탭바에서 '지금 보고 있는 탭'의 아이콘: 인스타그램처럼 안이 채워진 모양.
// 선 아이콘(Tabbar.jsx 의 NavIcon)과 같은 24x24 틀이라 눌렀을 때 모양만 바뀐다.
// (프로필 탭이 들어오면 쓸 person 도 미리 넣어 둔다)
const svg = (children) => (
  <svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{children}</svg>
);

export const FILLED = {
  // 집: 문 자리는 비워 둔다(evenodd)
  home: svg(<path fillRule="evenodd" d="m3.5 10.5 8.5-7 8.5 7V20a1 1 0 0 1-1 1H4.5a1 1 0 0 1-1-1zM9.6 21v-4.6a2.4 2.4 0 0 1 4.8 0V21z" />),
  grid: svg(<><rect x="3.5" y="4" width="7" height="7" rx="2" /><rect x="13.5" y="4" width="7" height="7" rx="2" /><rect x="3.5" y="14" width="7" height="7" rx="2" /><rect x="13.5" y="14" width="7" height="7" rx="2" /></>),
  // 핀: 가운데 동그라미는 비워 둔다
  pin: svg(<path fillRule="evenodd" d="M12 21s-7-6.2-7-11.5A7 7 0 0 1 19 9.5C19 14.8 12 21 12 21zm0-14a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5z" />),
  users: svg(<><circle cx="9" cy="8" r="3.4" /><path d="M2.8 20a6.2 6.2 0 0 1 12.4 0z" /><path fill="none" d="M15.5 4.9a3.4 3.4 0 0 1 0 6.2M17.6 14.4a6.2 6.2 0 0 1 3.6 5.6" /></>),
  star: svg(<><path d="m12 3 1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z" /><path d="m19 16 .7 1.8L21.5 18l-1.8.7L19 20.5l-.7-1.8L16.5 18l1.8-.2z" /></>),
  heart: svg(<path d="M12 20s-7-4.4-9.2-8.6C1.3 8.3 3.1 5 6.4 5c2 0 3.6 1.2 4.6 2.6l1 1.3 1-1.3C14 6.2 15.6 5 17.6 5c3.3 0 5.1 3.3 3.6 6.4C19 15.6 12 20 12 20z" />),
  person: svg(<><circle cx="12" cy="8" r="4" /><path d="M4 21a8 8 0 0 1 16 0z" /></>),
};
