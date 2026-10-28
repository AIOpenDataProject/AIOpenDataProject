# 실행 가이드 (Windows)

화면은 React라서 **프로그램이 두 개** 떠 있어야 한다.

| 창 | 하는 일 | 주소 |
|---|---|---|
| API 서버 (Python FastAPI) | 데이터·점수·날씨를 JSON으로 줌 | http://localhost:8000 |
| 화면 개발 서버 (Node.js Vite) | React 화면을 보여 줌 | **http://localhost:5173** ← 브라우저는 여기로 |

http://localhost:8000 으로 들어가면 `"화면 빌드가 없어요"` 라는 글만 나온다. 이건 정상이고, 화면은 5173에서 본다.

## 0. 한 번만 준비

1. **Node.js 설치**: https://nodejs.org 에서 LTS 버전을 받아 설치 (설치 옵션은 기본값 그대로)
   - 설치 후 **열려 있던 터미널·VS Code를 모두 닫고 다시 연다** (그래야 `npm` 명령을 찾음)
   - 확인: 새 터미널에서 `node -v`, `npm -v` 가 버전 숫자를 출력하면 성공
2. **카카오 개발자 콘솔** > 내 애플리케이션 > 플랫폼 > Web 사이트 도메인에 `http://localhost:5173` 추가
   (기존 `http://localhost:8000` 은 그대로 둠)
3. 레포 맨 위 폴더에 `.env` 가 있고 `DATA_SOURCE=csv` 인지 확인 (Oracle 연결 전까지)

## 1. 가장 쉬운 방법: `run_dev.bat` 더블클릭

레포 맨 위 폴더의 `run_dev.bat` 를 더블클릭하면

1. Python 가상환경(.venv)이 없으면 만들고 패키지 설치
2. `frontend\node_modules` 가 없으면 `npm install` (처음 한 번, 1분 정도)
3. 검은 창 두 개(API server :8000, Frontend :5173)를 띄우고
4. 브라우저로 http://localhost:5173 을 연다

끌 때는 검은 창 두 개를 닫는다.

## 2. 직접 명령으로 실행하기

**명령 프롬프트(cmd)** 를 쓰는 게 편하다. PowerShell은 아래 '자주 나는 오류' 1번을 먼저 볼 것.

터미널 1 (API 서버):
```bat
cd "C:\Users\USER\Desktop\universe\2026 2학기\ai기반오픈데이터프로젝트\프로젝트\AIOpenDataProject"
.venv\Scripts\activate
uvicorn server.app.main:app --reload
```
`Uvicorn running on http://127.0.0.1:8000` 이 나오면 켜진 것. 이 창은 닫지 않는다.

터미널 2 (화면):
```bat
cd "C:\Users\USER\Desktop\universe\2026 2학기\ai기반오픈데이터프로젝트\프로젝트\AIOpenDataProject\frontend"
npm install
npm run dev
```
`npm install` 은 처음 한 번만 (frontend 안에 node_modules 폴더가 생김).
`Local: http://localhost:5173/` 이 나오면 브라우저에서 그 주소를 연다.

## 자주 나는 오류

| 증상 | 원인 | 해결 |
|---|---|---|
| PowerShell에서 `이 시스템에서 스크립트를 실행할 수 없으므로 ... npm.ps1 을(를) 로드할 수 없습니다` | PowerShell 보안 설정 | cmd를 쓰거나, PowerShell에서 한 번 `Set-ExecutionPolicy -Scope CurrentUser RemoteSigned` 실행 후 `Y` |
| `'npm'은(는) 내부 또는 외부 명령 ... 아닙니다` | Node.js 미설치, 또는 설치 후 터미널을 다시 안 엶 | 0-1 단계 후 터미널을 새로 연다 |
| `'uvicorn'은(는) ... 아닙니다` / `No module named uvicorn` | 가상환경이 안 켜짐 | `.venv\Scripts\activate` 후 다시. 그래도 안 되면 `pip install -r server\requirements.txt` |
| http://localhost:8000 에 `화면 빌드가 없어요` 만 보임 | 정상. 화면은 5173 | http://localhost:5173 으로 접속 |
| 화면은 뜨는데 목록이 "불러오지 못했어요" | API 서버(터미널 1)가 꺼져 있음 | 터미널 1 실행 상태 확인 |
| 지도 자리에 "카카오맵 SDK를 불러오지 못했어요" | 카카오 콘솔에 5173 미등록 | 0-2 단계 |
| `address already in use` / `Port 5173 is in use` | 이미 실행 중인 창이 있음 | 예전에 띄운 검은 창을 닫고 다시 |
| `npm install` 이 `EACCES`, `ENOTEMPTY` 등으로 실패 | 이전 설치가 중간에 끊김 | `frontend\node_modules` 폴더를 지우고 `npm install` 다시 |

## 서버 하나로 보기 (발표·배포용)

```bat
cd frontend
npm run build
```
`frontend\dist` 가 만들어지면 터미널 1(uvicorn)만 켜고 http://localhost:8000 으로 봐도 된다.
코드를 고친 뒤에는 `npm run build` 를 다시 해야 반영된다.
