# 오늘, 뭐 하고 운동하지? — 최종 v2 / Oracle 연결본

2026-11-03 기준 실행 대상은 이 `jimin-design-v2` 프로젝트다.

## 실행

- 로컬: `run_app.bat` 더블클릭 → http://localhost:8001
- 인터넷 공유: `외부접속.bat` 더블클릭 → 표시되는 HTTPS 주소를 다른 집·학교의 기기에 전달
- 인터넷 공유 중지: `외부접속_중지.bat` (로컬 앱과 Oracle은 유지)

PC와 서버·터널이 켜져 있어야 한다. Cloudflare Quick Tunnel은 임시 주소이며 터널을 다시 시작하면 주소가 바뀐다. 고정 주소와 상시 서비스는 별도 배포가 필요하다. Oracle 포트를 인터넷에 공개하지 않고, 웹 서버 API를 통해 DB를 읽고 쓴다. 주소는 `.runtime/public-url.txt`에서도 확인한다.

## 연결된 기능

CSV 7개 4,474행을 전부 정규화 적재했다. Oracle PLAYLIST / localhost:1521/XEPDB1, 테이블 26개, 호환 뷰 7개다. 장소 443개, 종목 25개, 장소–종목 500개, 주차장 739개, 화장실 2,686개, 자전거 코스 9개와 경유 기록 72개가 포함된다.

v2 화면은 `/api/v2/data`에서 최신 DB 데이터를 읽는다. 회원가입·로그인·프로필·관심 종목·세션은 Oracle에 저장한다. 예전 `jimin` 등 시연 계정의 임의 비밀번호 로그인은 지원하지 않으며 직접 회원가입한다. 비밀번호는 scrypt 해시로 저장하고 세션은 HttpOnly 쿠키를 사용한다. HTTPS 접속에서는 Secure 속성도 설정한다.

모임 생성·수정·취소, 참여·탈퇴, 초대 코드와 개인 일정 생성·수정·완료·삭제도 Oracle DB에 저장한다. 공개 모임은 회원 사이에 공유하고 개인 일정은 본인 계정에만 보여준다. 다른 기기의 변경은 최대 15초 간격 또는 화면으로 돌아올 때 갱신한다. 시설·코스 즐겨찾기는 브라우저에 저장한다. main의 문장형 검색, 상세 필터, 기준 위치·현재 위치, 이동수단별 서버 추천 점수, 점수 근거, 길찾기 링크, 자전거 경유지 표시를 최종 v2 화면에 연결했다. 카카오 지도·시설 마커와 기상청 단기예보 연동을 확인했으며, 현재 운영 PC는 외부 API를 활성화한 상태다. 날씨를 정상 조회하면 추천 점수에도 반영한다. 새로 내려받은 프로젝트는 `.env.example`의 기본값이 비활성화이므로 자기 `.env`에 키와 `EXTERNAL_APIS_ENABLED=true`를 설정해야 한다. 자세한 이관 범위는 `docs/main_기능_이관.md`를 참고한다.

## 지도·날씨 API 설정

이 PC의 키·활성화 설정은 로컬 `.env`에만 저장하며 GitHub에 포함하지 않는다. 팀원이 내려받아 실행할 때는 `.env.example`을 `.env`로 복사하고 DB 정보와 지도·날씨 키를 입력한 뒤 `EXTERNAL_APIS_ENABLED=true`로 설정하고 서버를 다시 시작한다.

카카오 지도는 같은 앱의 JavaScript 키에 실제 접속 주소를 **JavaScript SDK 도메인**으로 등록하고, 제품 설정에서 카카오맵 사용 설정을 ON으로 해야 한다. 카카오 로그인 리다이렉트 URI 등록은 지도 도메인 등록을 대신하지 않는다. 외부 임시 주소가 바뀌면 도메인도 갱신한다.

세부 절차와 오류별 확인 방법은 [지도·날씨 API 설정 안내](docs/API_설정_및_연동확인.md)를 참고한다. 최종 화면은 HTML 파일을 직접 여는 방식 대신 `run_app.bat` 또는 `외부접속.bat`로 실행한다.

## 코드 위치

- `design/prototype_v2.html`: 받은 원본 시안, 보존
- `server/build_v2.py`: 시안의 로컬 리소스 추출 및 데이터·인증 연결본 생성
- `frontend_v2/`: 실제 서비스하는 최종 화면. 재생성은 `python -m server.build_v2`
- `frontend/`: 기존 React/Vite 코드, 별도 보존. 이 코드를 수정해도 최종 v2에는 자동 반영되지 않음
- `server/v2_data.py`: DB → v2 화면 데이터 변환
- `server/auth.py`: 회원가입·로그인·관심 종목·세션 API
- `server/activity.py`: 모임·참여·초대 코드·개인 일정 API
- `frontend_v2_src/activity.js`: 모임·일정 화면의 API 연결 소스
- `frontend_v2_src/main-features.js`, `main-controls.html`, `main-features.css`: 검색·필터·기준 위치·추천·상세 화면 연결
- `frontend_v2_src/main-logic.js`: 문장형 검색 해석·복합 조건·이동시간 계산
- `frontend_v2_src/map-adapter.js`: 카카오 지도 SDK 어댑터 (외부 API 활성화 시 사용)
- `server/connect_main_features.py`: 빌드 시 위 기능을 최종 v2 화면에 반영
- `server/migrate_activity.py`: 기존 데이터 보존 + 활동 테이블 6개 추가
- `server/app/repository.py`: 정규화 뷰 → 공통 데이터셋
- `data/clean/`: 원본 CSV 7개
- `data/sql/03_normalized_schema.sql`, `04_members.sql`, `05_activity.sql`: 적용 스키마
- `data/v2_site_layout.json`: 실제 시설 443개를 화면의 370개 묶음에 연결하는 매핑
- `docs/정규화_설계_및_검증.md`: 1NF·2NF·3NF·BCNF·4NF·5NF 검토
- `.env`: DB 비밀번호 등 로컬 설정, 공유/커밋 금지
- `.runtime/`: 실행 로그, 프로세스 번호, 임시 외부 주소

## 검증

```bat
.venv\Scripts\python.exe -m pytest -q
node --test frontend_v2_src/main-logic.test.cjs
.venv\Scripts\python.exe -m server.normalize_data --validate
.venv\Scripts\python.exe -m server.verify_integration
.venv\Scripts\python.exe -m server.verify_activity
```

실제 Oracle 통합 검증은 임시 회원을 생성하고 정리한다. CSV 변경은 DB에 자동 반영되지 않으며 회원 데이터를 보존하는 이관 절차가 필요하다. `bootstrap_db --reset`은 현재 DB를 백업한 뒤 전체 초기화할 때만 사용한다.

새 PC에서는 Python 환경 설치와 Oracle 준비, `.env` 설정, 빈 앱 스키마 생성·적재가 먼저 필요하다. 현재 PC에는 필요한 환경과 DB가 설정되어 있다.

기존 버전의 DB에서는 `python -m server.migrate_activity` 후 서버를 다시 시작한다. 기존 브라우저 데이터는 원문을 로컬 백업 키에 보존하며, 서버 목록에 예시 모임을 자동 등록하지 않는다. 새 모임과 일정은 DB에서 관리한다.
