# FLO(플로) · 최종 React 프론트 / Oracle 통합본

팀원들의 최종 React 프론트에 FastAPI·Oracle을 연결한 버전이다. 회원별 마커·메모·기본 위치·즐겨찾기와 모임 댓글·답글·하트·즉시 종료를 연결했다. 자세한 변경·실행·DB 적용 방법은 [최종 통합 문서](docs/최종_프론트_DB_통합.md)를 참고한다.

모임 시작 시각부터 ‘지난 모임’으로 이동하고, 모임장과 시작 시점의 참여자만 내용·댓글 이력을 조회한다. 기록은 DB에 보존한다.

## 이 PC에서 실행

- `run_app.bat`: **이것 하나만 실행하면 됨.** 화면 소스가 바뀌었으면 자동으로 다시 빌드하고 API와 함께 실행 → http://localhost:8001
- `외부접속.bat`: 같은 앱을 외부 HTTPS 주소로 공유. 현재 주소는 `.runtime/public-url.txt` 참고
- `외부접속_중지.bat`: 외부 터널만 중지. 로컬 서버와 Oracle은 유지
- `build_frontend.bat`: 화면만 강제로 다시 빌드 (`run_app.bat`이 필요할 때 자동으로 부름)
- `run_dev.bat`: 개발 화면 5174 + API 8001. 개발 화면은 API 요청을 같은 사이트의 프록시로 전달

이 PC에는 Python 가상환경·Node 의존성·React 빌드와 개인 `.env`를 준비했다. Oracle DB와 PC·앱·터널이 켜져 있어야 외부에서 접속할 수 있다. 기존 jimin HTML 프로젝트를 같은 8001 포트에서 동시에 실행하지 않는다. 현재 서버의 `/api/health`에는 `app_variant: final-integrated`가 표시된다.

외부 실행 스크립트는 저장된 공유 주소의 상태를 확인하고 끊긴 터널을 다시 연결하며 HTTP2를 사용한다. 재검증 결과는 [최종본 검증 보고서](docs/최종본_검증_20261104.md)를 참고한다.

## 실제 연결된 기능

- 회원가입·로그인·로그아웃·로그인 유지·관심 운동 저장: Oracle과 HttpOnly 쿠키 세션 사용. 기존 계정도 그대로 로그인 가능
- 모임 생성·수정·취소·참여·탈퇴·초대 코드 확인/교체: 서버에서 권한·정원·동시 참여·코드 유효성 검사
- 홈·시설 상세·모임 탭: 같은 서버 모임 목록 사용. 다른 기기의 변경은 최대 15초 간격 또는 화면으로 돌아올 때 갱신
- 참여자 닉네임: API가 제공하는 실제 회원 프로필 사용. 시연 사용자 선택 기능 제거
- 장소·종목·코스·검색·추천·날씨: 기존 정규화 DB와 FastAPI 사용
- 실제 카카오 지도: JavaScript 키·허용 도메인 설정이 맞는 주소에서 표시

CSV 7개 총 4,474행은 기존 적재본과 동일하다. 기존 시설 스키마와 호환 뷰 7개를 유지하고 개인화·댓글 관계를 추가했다. 현재 사용 중인 저장 테이블은 33개이며 07·08·10 SQL을 적용한다. 정기모임 기능은 이번 작업 범위에서 제외했다. 기존 데이터 초기화·재적재는 하지 않았다. 회원·모임·일정 등 기존 업무 데이터를 유지했다.

관심 운동은 모임 화면의 **내 계정**에서 수정하고 로그아웃할 수 있다. 회원의 즐겨찾기·저장 마커·기본 위치는 Oracle에 저장해 같은 계정으로 다른 기기에서도 조회한다. 비로그인 둘러보기의 저장은 이 브라우저에만 유지한다. 기준 위치는 계정별 탭 세션에 저장한다. 예전 브라우저의 시연 모임은 실제 DB에 자동 등록하지 않는다. 기존 개인 일정 API도 유지하지만 이 React 시안에는 별도 개인 일정 화면이 없다.

## 다른 PC에서 소스 실행

Python 3.10 이상, Node.js 20 이상을 준비하고 프로젝트 루트에서 실행한다.

```powershell
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r server/requirements.txt
Copy-Item .env.example .env
cd frontend
npm.cmd ci
npm.cmd run build
cd ..
```

자신의 `.env`에 접속 가능한 **정규화 Oracle DB** 계정과 키를 설정한 뒤 `run_app.bat`를 실행한다. 다운로드만으로 기존 PC의 회원 데이터가 복제되지는 않는다. 같은 서버의 공유 주소로 접속하는 기기는 그 서버의 같은 DB를 사용한다.

### DB 없이 둘러보기

Oracle이 없어도 실행할 수 있다. `.env`가 없으면 `run_app.bat`·`run_dev.bat`가 `.env.example`을 복사해 만든다.

- `DATA_SOURCE=oracle`인데 비밀번호가 비었거나 DB가 꺼져 있으면 서버가 `data/clean/db_*.csv`로 **자동 전환**한다. 장소·종목·추천·자전거 코스 API 응답 모양은 Oracle일 때와 같다. Oracle 접속 실패 후 5분 동안은 다시 시도하지 않고 CSV를 쓴다.
- 처음부터 CSV만 쓰려면 `DATA_SOURCE=csv`로 둔다.
- 로그인 화면의 **로그인 없이 둘러보기** 버튼으로 들어가면 홈·운동시설·지도·추천·저장 탭을 쓸 수 있다. 모임 탭과 모임 만들기는 로그인이 필요하다.
- DB가 없을 때 로그인·회원가입·모임 API는 `503 DB_UNAVAILABLE`로 답하고, 로그인 화면에 안내가 표시된다.
- 지금 어디서 읽는지는 `/api/health`의 `data_source`(oracle/csv)와 `csv_fallback`으로 확인한다.

현재 운영 DB의 연결 설정은 `DATA_SOURCE=oracle`, `ORACLE_SCHEMA_MODE=normalized`다. 기존 7개 레거시 테이블을 직접 읽는 대신 `V_N_*` 호환 뷰를 사용한다. DB를 지우거나 `load_data --reset`으로 재구축하지 않는다. 세부 사항은 [DB 연결 가이드](docs/DB_연결_가이드.md)를 참고한다.

## 지도·날씨 키

개인 `.env`에 `KAKAO_JS_KEY`, `KMA_SERVICE_KEY`, `EXTERNAL_APIS_ENABLED=true`를 설정한다. 실제 값은 Git에 올리지 않는다. 카카오 지도에는 같은 앱의 JavaScript 키를 사용하며 **JavaScript SDK 도메인**에 접속 주소를 등록하고 카카오맵 사용 설정을 ON으로 한다.

현재 로컬 주소는 `http://localhost:8001`이며 개발 화면을 사용할 경우 `http://localhost:5174`도 등록해야 한다. 외부 공유 주소가 바뀌면 새 HTTPS 주소도 등록한다. 로그인 리다이렉트 URI 등록은 지도 도메인 등록을 대신하지 않는다. 키가 없거나 API를 끄면 안내를 표시하고 날씨 점수는 제외한다.

## 코드 구조

- `frontend/src/App.jsx`: 기존 React 화면 구성과 실제 회원 세션 연결
- `frontend/src/lib/api.js`, `useAuth.js`: 같은 사이트 API와 쿠키 인증
- `frontend/src/components/Login.jsx`, `AccountDialog.jsx`: 실제 가입·로그인·관심 운동·로그아웃
- `frontend/src/features/groups/useGroups.js`, `useGroupManager.js`: Oracle 모임 상태·변경·초대 코드와 화면 연결
- `server/auth.py`, `server/activity.py`: 회원·모임·참여·개인 일정 API
- `server/app/repository.py`: 정규화 뷰 기반 데이터 조회, Oracle 실패 시 CSV 자동 전환
- `server/v2_data.py`: 기존 클라이언트를 위한 데이터 형식 호환 API. React 화면을 HTML 번들로 되돌리는 코드가 아님
- `data/sql/03_normalized_schema.sql`, `04_members.sql`, `05_activity.sql`: 현재 DB 구조 참고용 SQL
- `data/sql/06_group_meet_point.sql`: 모임 장소를 지도에서 고를 수 있게 EXERCISE_GROUP에 위치 칸을 추가하는 변경 SQL (기존 DB에 한 번 실행)
- `server/normalize_data.py`: CSV 무손실 복원 검증. 현재 DB에서는 `--validate`만 사용
- `.env`, `.runtime/`, `tools/cloudflared.exe`: 개인 설정·실행 정보·도구. Git 제외

## 검증

```powershell
.\.venv\Scripts\python.exe -m pytest -q
cd frontend
npm.cmd test
npm.cmd run build
cd ..
.\.venv\Scripts\python.exe -m server.normalize_data --validate
.\.venv\Scripts\python.exe -m server.verify_integration
.\.venv\Scripts\python.exe -m server.verify_activity
```

통합 검증은 임시 회원·모임·일정만 만들고 자신의 테스트 데이터를 정리한다. 실제 브라우저의 두 계정으로 가입·모임 공유·참여·수정·초대 코드 교체·새로고침·로그아웃과 로컬 카카오 지도 표시를 확인했다. 상세 결과는 `docs/react-oracle-validation.json`에 기록한다. 원래 모바일 화면 변경 이력은 [CHANGELOG_MOBILE_V2.md](CHANGELOG_MOBILE_V2.md)를 참고한다.
