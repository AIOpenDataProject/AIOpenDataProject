# Oracle에 연결된 React 모임

현재 실행 화면은 `useGroups.js`와 `useGroupManager.js`를 통해 FastAPI 활동 API를 사용한다. 모임을 브라우저에 저장하거나 시연 사용자로 바꾸지 않는다. 회원 인증·권한·참여 코드·정원·동시성 검사는 서버와 Oracle이 처리한다.

`logic.js`의 순수 함수 테스트는 UI 규칙과 원본 시뮬레이션을 확인하기 위해 유지했다. `seed.js`는 테스트 fixture이며 프로덕션 컴포넌트에서는 import하지 않는다. 실제 통합 구조는 [모임 React 통합 가이드](../../../../docs/모임_React_통합_가이드.md)를 참고한다.
