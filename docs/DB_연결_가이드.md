# Oracle DB 연결 가이드

CSV로 화면만 확인할 때는 DB 설정을 생략할 수 있습니다. Oracle 모드에서는 FastAPI만 DB에 접속하며 브라우저는 `/api`를 호출합니다.

## 계정과 설정

1. SYSTEM 계정으로 대상 PDB에 접속합니다. DSN 예시는 `localhost:1521/XEPDB1`입니다. 실제 서비스 이름에 맞춰 변경하세요.
2. `data/sql/00_create_user.sql`을 개인 실행용으로 복사해 앱 계정 비밀번호를 정하고 실행합니다. 실제 비밀번호를 넣은 파일은 커밋하지 않습니다.
3. 루트의 `.env.example`을 `.env`로 복사한 뒤 개인 정보를 입력합니다.

```dotenv
DATA_SOURCE=oracle
ORACLE_USER=playlist
ORACLE_PASSWORD=직접_설정한_비밀번호
ORACLE_DSN=localhost:1521/XEPDB1
CACHE_SECONDS=60
```

## 스키마와 CSV 적재

저장소 루트에서 실행합니다.

```powershell
.\.venv\Scripts\python.exe -m pip install -r server/requirements.txt
.\.venv\Scripts\python.exe -m server.load_data
```

`data/sql/01_create_tables.sql`과 `02_create_bike_routes.sql`로 총 7개 테이블을 만들고 `data/clean/`의 CSV를 적재합니다.

| 파일/명령 | 용도 |
|---|---|
| `data/sql/00_create_user.sql` | 앱 전용 계정과 권한 생성 |
| `data/sql/01_create_tables.sql` | SPORT, PLACE, PLACE_SPORT, PARKING, TOILET 생성 |
| `data/sql/02_create_bike_routes.sql` | BIKE_ROUTE, BIKE_ROUTE_POINT 생성 |
| `python -m server.load_data --no-create` | 기존 행을 지우고 CSV를 다시 적재 |
| `python -m server.load_data --reset` | 기존 7개 테이블을 삭제하고 재생성·적재 |

재적재와 초기화 명령은 기존 DB 내용을 변경하므로 개인 DB 또는 팀과 합의한 환경에서 사용하세요.

## 실행 확인

```powershell
.\.venv\Scripts\python.exe -m uvicorn server.app.main:app --reload --host 127.0.0.1 --port 8001
```

http://localhost:8001/api/health 의 `data_source`가 `oracle`이면 해당 모드로 실행 중입니다. 개발 화면은 http://localhost:5174 에서 확인합니다. API는 데이터를 기본 60초 캐시하며 `CACHE_SECONDS`로 조절합니다.

| 오류 | 확인할 내용 |
|---|---|
| 연결 거부 | Oracle DB 서비스와 리스너 실행 상태 |
| 서비스 이름을 찾지 못함 | `ORACLE_DSN`의 PDB 서비스 이름 |
| 사용자/비밀번호 오류 | 개인 `.env`의 `ORACLE_USER`, `ORACLE_PASSWORD` |
| 이미 있는 테이블/중복 데이터 | 재적재 목적에 맞는 옵션과 대상 DB |
| 환경 변수가 비어 있음 | `.env`가 저장소 루트에 있고 `.env.txt`가 아닌지 |

운동 모임 데이터는 현재 브라우저 저장소를 사용합니다. 이 DB 적재 과정은 운동시설·종목·편의시설·자전거 코스 데이터용이며 모임을 서버에 공유하는 기능은 포함하지 않습니다.
