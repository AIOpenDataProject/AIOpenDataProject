# 플레이리스트 · 모바일 v2

전북특별자치도의 운동시설·공원·자전거 코스를 검색하고 지도·추천·저장·운동 모임을 이용하는 React + FastAPI 앱입니다. 이 브랜치는 `junsang-v2` 모바일 버전입니다.

모바일에서는 시설 카드를 한 줄에 하나씩 표시하고, 하단 5개 탭과 전체 화면 모임 작성 폼을 사용합니다. 화면 폭 900px 이상에서는 PC용 내비게이션과 지도·목록 배치를 사용합니다. 추천 화면은 모바일 홈의 추천 버튼으로 이동할 수 있습니다.

변경 내용은 [모바일 v2 변경사항](CHANGELOG_MOBILE_V2.md), 상세 실행법은 [실행 가이드](docs/실행_가이드.md)를 확인하세요.

## 빠른 실행 (Windows PowerShell)

Python 3.10 이상과 Node.js 20 이상이 필요합니다. 아래 명령은 저장소 루트에서 실행합니다.

```powershell
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r server/requirements.txt
Copy-Item .env.example .env
cd frontend
npm.cmd ci
cd ..
```

`.env`의 기본값은 `DATA_SOURCE=csv`입니다. Oracle 없이 포함된 CSV 데이터로 실행할 수 있습니다. 설정 후 `run_dev.bat`를 더블클릭하거나 터미널 두 개에서 실행합니다.

```powershell
# 터미널 1: 저장소 루트
.\.venv\Scripts\python.exe -m uvicorn server.app.main:app --reload --host 127.0.0.1 --port 8001
```

```powershell
# 터미널 2: frontend 폴더
npm.cmd run dev
```

- 화면: http://localhost:5174
- API 상태: http://localhost:8001/api/health
- API 문서: http://localhost:8001/docs

카카오맵을 사용하려면 `.env`에 `KAKAO_JS_KEY`를 입력하고 카카오 개발자 콘솔에 실행 주소를 등록합니다. 기상청 예보는 `KMA_SERVICE_KEY`가 필요합니다. 실제 비밀번호와 API 키는 `.env`에 보관하세요.

## 프로젝트 구조

```text
frontend/              React 화면, 공통 스타일, 모임 기능 및 규칙 테스트
server/                FastAPI, CSV/Oracle 데이터 조회, 추천·날씨 API
data/clean/            실행에 필요한 CSV
data/sql/              Oracle 계정·테이블·자전거 코스 SQL
tests/                 API 테스트
docs/                  실행·DB 연결·모임 통합 가이드
.env.example           공개 가능한 설정 양식
run_dev.bat            Windows 개발 서버 실행
CHANGELOG_MOBILE_V2.md  모바일 변경 내용과 검증 범위
```

앱은 저장소 루트 한 곳에 있습니다. 추가로 중첩된 프로젝트 폴더에 들어갈 필요가 없습니다.

## 운동 모임의 현재 범위

모임 생성·수정·취소·참여, 정원 관리, 초대 코드, 홈·시설 상세 연결을 사용할 수 있습니다. 모임 데이터는 브라우저의 `localStorage`, 시연 계정은 `sessionStorage`에 저장됩니다. 현재 실제 회원 인증과 서버 기반 사용자 간 공유는 구현되어 있지 않습니다. 자세한 구조는 [모임 통합 가이드](docs/모임_React_통합_가이드.md)를 참고하세요.

Oracle을 사용할 경우 [DB 연결 가이드](docs/DB_연결_가이드.md)를 따라 개인 `.env`와 DB를 설정하세요.

## 빌드와 테스트

```powershell
# frontend 폴더
npm.cmd test
npm.cmd run build
```

```powershell
# 저장소 루트
.\.venv\Scripts\python.exe -m pytest -q
```

빌드하면 `frontend/dist`가 생성됩니다. 빌드 후 API 서버를 다시 시작하면 http://localhost:8001 에서 완성된 화면을 제공합니다. 개발 화면은 계속 5174 포트를 사용합니다. `.venv`, `node_modules`, `frontend/dist`는 각 환경에서 생성하며 Git에 포함하지 않습니다.
