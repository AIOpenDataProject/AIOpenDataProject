# 플레이리스트 (AIOpenDataProject)

전북특별자치도 공공체육시설·공원·러닝·자전거 장소를 지도에서 찾고, 종목·날씨·거리·편의시설 점수로 추천하는 웹 서비스.

```
화면(web/, HTML·CSS·JS)  ──/api/...──▶  서버(server/, Python FastAPI)  ──▶  Oracle DB
                                                     └──▶  기상청 단기예보 API
```

브라우저는 Oracle에 직접 접속할 수 없어서, 가운데 Python 서버가 DB를 읽어 JSON으로 돌려준다.

## 폴더 구조

```
├─ README.md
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
├─ web/
│  ├─ index.html
│  ├─ css/style.css
│  └─ js/  api.js(서버 호출) · map.js(카카오맵 마커·코스 점선) · sports.js(종목 색·아이콘) · main.js(화면 동작)
└─ tests/              pytest
```

## 처음 실행하기

Python 3.10 이상. 명령은 모두 레포 맨 위 폴더에서 실행한다.

```bash
python -m venv .venv
# Windows: .venv\Scripts\activate    macOS/Linux: source .venv/bin/activate
pip install -r server/requirements.txt
copy .env.example .env      # macOS/Linux: cp .env.example .env
```

### A. Oracle 없이 바로 보기 (CSV 모드)

`.env` 에서 `DATA_SOURCE=csv` 로 바꾸고:

```bash
uvicorn server.app.main:app --reload
```

- 화면: http://localhost:8000 (PC에서는 휴대폰 틀 안에, 폭 500px 이하 화면에서는 전체 화면으로 보임)
- API 명세(자동 생성): http://localhost:8000/docs

### 스마트폰에서 보기 (같은 Wi-Fi)

```bash
uvicorn server.app.main:app --host 0.0.0.0 --port 8000
```

1. PC의 내부 IP 확인 (Windows: `ipconfig` 의 IPv4 주소, 예: 192.168.0.12)
2. 휴대폰 브라우저에서 `http://192.168.0.12:8000`
3. 카카오 개발자 콘솔 > 플랫폼 > Web 에 `http://192.168.0.12:8000` 도 등록해야 지도가 뜸
4. 위치 권한은 https 또는 localhost 에서만 동작해서, IP 주소로 열면 '전북특별자치도청 기준'으로 보임
   (Windows 방화벽이 8000번을 막으면 허용 필요)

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

규칙: 이름은 snake_case, 종목 코드는 DB 기준(`RUNNING` 등), 모르는 값은 `null`(화면에서 "미확인"),
시각은 `2026-11-02T18:00:00+09:00`, 오류는 `{"error": {"code", "message"}}`.

## 아직 정하지 않은 것 (코드에 임시값)

- 점수 배점: `server/app/scoring.py` 의 `WEIGHTS` (종목 30, 날씨 25, 거리 25, 편의 20)와 날씨 감점 규칙. 노션의 날씨 20점 함수를 쓰기로 하면 `weather_ratio()` 를 교체
- "근처" 기준 500m: `server/app/repository.py` 의 `NEARBY_M`
- 담당 나누기

## 지켜야 할 것

- **비밀번호·API 키는 `.env` 에만.** 코드나 노션, 커밋에 적지 않기 (`.env` 는 `.gitignore` 에 있음)
- 카카오맵 JavaScript 키는 브라우저에 보이는 키라 괜찮지만, 카카오 개발자 콘솔 > 플랫폼 > Web 에 `http://localhost:8000` 을 등록해야 지도가 뜸
- 테스트: `pytest` (Oracle 없이 CSV로 돌아감)
