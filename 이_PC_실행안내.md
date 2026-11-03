# 이 PC 실행 안내 (2026-11-03)

- `run_app.bat` 더블클릭: http://localhost:8001
- 종료: 실행한 서버 창에서 Ctrl+C를 누르거나 창을 닫습니다.
- 개발용 `run_dev.bat`: 화면 5174, API 8001.
- 현재 DATA_SOURCE=csv로 이 폴더의 CSV를 사용합니다. Oracle DB는 변경하지 않았습니다.
- 지도와 날씨는 .env의 KAKAO_JS_KEY, KMA_SERVICE_KEY가 필요합니다.
- 기본 로그인 화면에서는 가입 없이 둘러보기를 선택할 수 있습니다.
- 화면 수정 후 frontend에서 npm.cmd run build로 재빌드합니다.

- 별도의 v2 시안: http://localhost:8001/design-preview/prototype_v2.html
- v2 HTML은 데모입니다. 모임 기능 파일도 현재 React App.jsx에는 아직 연결되지 않았습니다.
