# 설정 (지민)

`내 계정 → 설정`에서 여는 기본 위치·관심 운동 종목 설정.

| 파일 | 하는 일 |
| --- | --- |
| `SettingsDialog.jsx` | 설정 창. 현재 값 표시와 수정 |
| `homeLocation.js` | 기본 위치 읽기·저장(localStorage `playlist.home.<사용자>`), 시·군 중심 계산 |
| `openSettings.js` | 내 계정 창에서 설정을 여는 신호 (모임 폴더 파일을 고치지 않으려고 이벤트 사용) |
| `settings.css` | 설정 전용 스타일 (`st-` 접두사) |

- 관심 종목은 기존 `PUT /api/auth/interests`(`useAuth.updateInterests`)를 그대로 쓴다.
- 기본 위치는 서버 API가 없어 이 브라우저에만 저장된다. 앱을 새로 열 때 탭별 기준 위치(sessionStorage)가 없으면 이 값으로 시작한다.
- 기본 위치를 서버에 저장하려면 상원 담당 API·SQL이 필요하다 (예: `USER_PROFILE`에 기본 위치 종류·이름·좌표, `GET/PUT /api/auth/home`).
