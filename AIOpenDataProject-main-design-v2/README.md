# 플레이리스트 (AIOpenDataProject)

전북특별자치도 공공체육시설·공원·러닝·자전거 장소를 지도에서 찾고, 종목·날씨·거리·편의시설 점수로 추천하는 웹 서비스.

```
화면(frontend/, React)  ──/api/...──▶  서버(server/, Python FastAPI)  ──▶  Oracle DB
                                                     └──▶  기상청 단기예보 API
```

브라우저는 Oracle에 직접 접속할 수 없어서, 가운데 Python 서버가 DB를 읽어 JSON으로 돌려준다.

## 폴더 구조

```
├─ README.md
├─ run_dev.bat         Windows: 더블클릭하면 서버 두 개 실행 + 브라우저 열기
├─ .env.example        접속 정보 양식 (복사해서 .env 로. .env 는 커밋 금지)
├─ design/
│  └─ prototype_v1.html  Claude 디자인으로 만든 시안 (참고용, 수정 안 함)
├─ data/
│  ├─ clean/           DB에 넣을 CSV 7개 (v1021_enriched + 군산 자전거 코스)
│  └─ sql/             00 계정 만들기, 01 테이블 5개, 02 자전거 코스 2개, 99 전부 삭제
├─ server/
│  ├─ load_data.py     테이블 만들기 + CSV 적재를 한 번에
│  ├─ requirements.txt
│  └─ app/
│     ├─ main.py       API 주소들 (/api/...)
│     ├─ config.py     .env 읽기
│     ├─ db.py         Oracle 연결
│     ├─ repository.py 테이블 읽기 (Oracle 또는 CSV)
│     ├─ scoring.py    적합도 점수 (배점은 임시값)
│     ├─ hours.py      운영 중/종료 판단
│     ├─ geo.py        거리·이동시간
│     └─ weather.py    기상청 단기예보
├─ frontend/           화면 (React + Vite)
│  ├─ package.json     npm 명령과 사용하는 라이브러리
│  ├─ vite.config.js   개발 서버(5173) 설정, /api 는 FastAPI(8000)로 넘김
│  └─ src/
│     ├─ App.jsx       앱 전체 상태와 화면 배치
│     ├─ style.css     디자인 (폭 900px 기준으로 스마트폰/넓은 화면 배치가 바뀜)
│     ├─ components/   화면 조각 (지도, 목록, 상세, 검색, 필터·날씨 창, 로그인 …)
│     └─ lib/          api.js(서버 호출) · kakao.js(카카오맵) · logic.js(필터·문구) · sports.js(종목 색·아이콘)
└─ tests/              pytest
```

## 처음 실행하기

Python 3.10 이상, Node.js 20 이상(https://nodejs.org 의 LTS). 서버 명령은 레포 맨 위 폴더에서 실행한다.

```bash
python -m venv .venv
# Windows: .venv\Scripts\activate    macOS/Linux: source .venv/bin/activate
pip install -r server/requirements.txt
copy .env.example .env      # macOS/Linux: cp .env.example .env
cd frontend
npm install                 # 처음 한 번 (node_modules 폴더가 생김, 커밋 안 함)
cd ..
```

### A. Oracle 없이 바로 보기 (CSV 모드)

> Windows에서는 레포 맨 위의 `run_dev.bat` 를 더블클릭하면 아래 과정을 한 번에 한다. 막히면 [docs/실행_가이드.md](docs/실행_가이드.md).

`.env` 에서 `DATA_SOURCE=csv` 로 바꾸고, 터미널 두 개를 연다.

```bash
# 터미널 1: API 서버 (레포 맨 위 폴더)
uvicorn server.app.main:app --reload

# 터미널 2: 화면 개발 서버
cd frontend
npm run dev
```

- 화면: http://localhost:5173 (코드를 저장하면 바로 반영됨)
- 창 폭 900px 이상은 왼쪽 목록 + 오른쪽 지도, 그보다 좁으면 스마트폰 앱 화면. 한 벌의 코드라 PC에서 창 폭만 줄여 보면 모바일 화면도 확인된다
- API 명세(자동 생성): http://localhost:8000/docs

배포처럼 서버 하나로 보려면 `cd frontend && npm run build` 후 http://localhost:8000 (FastAPI가 `frontend/dist` 를 보여 줌).

### 스마트폰에서 보기 (같은 Wi-Fi)

```bash
uvicorn server.app.main:app --reload     # 터미널 1
cd frontend && npm run dev -- --host     # 터미널 2, Network 주소가 출력됨
```

1. 터미널 2에 나온 `Network: http://192.168.x.x:5173` 주소를 휴대폰 브라우저에서 연다
2. 카카오 개발자 콘솔 > 플랫폼 > Web 에 그 주소도 등록해야 지도가 뜸
3. 위치 권한은 https 또는 localhost 에서만 동작해서, IP 주소로 열면 '전북특별자치도청 기준'으로 보임
   (Windows 방화벽이 막으면 허용 필요)

### B. Oracle 연결하기

자세한 설명은 [docs/DB_연결_가이드.md](docs/DB_연결_가이드.md). 요약:

1. SYSTEM 계정으로 `data/sql/00_create_user.sql` 실행 → 앱 전용 계정 `playlist` 생성
2. `.env` 에 `ORACLE_USER`, `ORACLE_PASSWORD`, `ORACLE_DSN`, `DATA_SOURCE=oracle` 입력
3. `python -m server.load_data` → 테이블 7개 생성 + CSV 적재
4. `uvicorn server.app.main:app --reload`, http://localhost:8000/api/health 에서 `"data_source":"oracle"` 확인

## API (중간발표 범위, 모두 GET)

| 주소 | 하는 일 |
|---|---|
| `/api/sports` | 종목 25개와 종목별 장소 수 |
| `/api/places` | 장소 목록 (점수 없음, `sports`·`municipality`·`fee`·`indoor` 필터) |
| `/api/places/{place_id}` | 장소 상세 + 근처(500m) 주차장·화장실 |
| `/api/recommendations` | 장소×종목 추천 목록, 점수 높은 순 (`lat`,`lng` 필수, `at`, `mode`, `max_km`, `limit`) |
| `/api/weather` | 기상청 단기예보 (키 없으면 `available:false`) |
| `/api/bike-routes` | 군산 자전거 코스 9개와 경유지 (점선으로 그림, 실제 도로 아님) |
| `/api/bike-routes/{route_id}` | 코스 상세: 시작점 + 경유지 + 시작점 근처 주차장·화장실 |

규칙: 이름은 snake_case, 종목 코드는 DB 기준(`RUNNING` 등), 모르는 값은 `null`(화면에서 "미확인"),
시각은 `2026-11-02T18:00:00+09:00`, 오류는 `{"error": {"code", "message"}}`.

## 아직 정하지 않은 것 (코드에 임시값)

- 점수 배점: `server/app/scoring.py` 의 `WEIGHTS` (종목 30, 날씨 25, 거리 25, 편의 20)와 날씨 감점 규칙. 노션의 날씨 20점 함수를 쓰기로 하면 `weather_ratio()` 를 교체
- "근처" 기준 500m: `server/app/repository.py` 의 `NEARBY_M`
- 담당 나누기

## 지켜야 할 것

- **비밀번호·API 키는 `.env` 에만.** 코드나 노션, 커밋에 적지 않기 (`.env` 는 `.gitignore` 에 있음)
- 카카오맵 JavaScript 키는 브라우저에 보이는 키라 괜찮지만, 카카오 개발자 콘솔 > 플랫폼 > Web 에 `http://localhost:5173`, `http://localhost:8000` 을 등록해야 지도가 뜸
- 테스트: `pytest` (Oracle 없이 CSV로 돌아감)


## 디자인 v2와 운동 모임

지민의 `design/prototype_v2.html` 디자인을 기존 React 화면에 반영한 1단계 버전입니다. 모바일/PC 반응형 홈·운동시설 목록·탭 디자인이 추가되었으며, 기존 지도·추천·저장 기능은 그대로 사용합니다. 운동 모임 탭과 홈·시설 상세 연결까지 통합되었습니다. 모임은 현재 브라우저에 저장되는 시연 방식이며 실제 회원 인증과 서버 공유는 후속 범위입니다. 변경 파일, 실행 방법, 검증 범위는 [디자인 v2 React 통합 가이드](docs/디자인_v2_React_통합_가이드.md)를 참고하세요.
