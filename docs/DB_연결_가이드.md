# Oracle DB 연결 가이드

DB와 웹을 처음 연결해 보는 팀원 기준으로 썼어요. 순서대로 따라 하면 됩니다.

## 0. 큰 그림

```
브라우저 ──(http://localhost:8000/api/places)──▶ FastAPI 서버 ──(oracledb)──▶ Oracle
```

- 브라우저(JS)는 DB에 직접 접속하지 못해요. 비밀번호가 사용자에게 다 보이게 되기 때문이에요.
- 그래서 Python 서버가 **.env 파일에 적힌 접속 정보**로 Oracle에 붙고, 결과를 JSON으로 바꿔 브라우저에 줘요.
- Python 쪽 라이브러리는 `oracledb`(python-oracledb)예요. "thin 모드"라서 Oracle Instant Client를 따로 깔 필요가 없어요.

## 1. 어떤 SQL 파일을 쓰나요?

공용폴더 `data/scripts/` 에는 SQL이 3개 있는데, **최신본은 `oracle_schema_v1021_enriched.sql` 하나**예요.

| 파일 | 상태 |
|---|---|
| `oracle_schema.sql` | 구버전 (주소 1칸) → 쓰지 않음 |
| `oracle_schema_v1021.sql` | 구버전 (도로명·지번 분리까지만) → 쓰지 않음 |
| `oracle_schema_v1021_enriched.sql` | **최신** (공원 구분·러닝 지점·실내 여부 추가) |

레포에서는 이걸 이름만 바꿔서 정리해 뒀어요. 레포의 `data/sql/` 만 보면 됩니다.

| 레포 파일 | 내용 | 누가 실행 |
|---|---|---|
| `00_create_user.sql` | 앱 전용 계정 `playlist` 만들기 | 직접 (SYSTEM 계정으로, 처음 한 번) |
| `01_create_tables.sql` | 테이블 5개: SPORT, PLACE, PLACE_SPORT, PARKING, TOILET (= v1021_enriched) | `load_data.py` 가 자동 실행 |
| `02_create_bike_routes.sql` | 군산 자전거 코스 테이블 2개: BIKE_ROUTE, BIKE_ROUTE_POINT (10.24 결정으로 추가) | `load_data.py` 가 자동 실행 |
| `99_drop_all.sql` | 테이블 7개 전부 삭제 | `load_data.py --reset` 이 자동 실행 |

## 2. 내 Oracle 버전과 접속 주소 확인

접속 주소(DSN)는 `호스트:포트/서비스이름` 모양이에요.

| 설치한 것 | DSN |
|---|---|
| Oracle Database 21c **XE** | `localhost:1521/XEPDB1` |
| Oracle Database 23ai **Free** | `localhost:1521/FREEPDB1` |

`XE`나 `FREE`(CDB)가 아니라 끝에 `PDB1`이 붙은 쪽에 테이블을 만들어야 해요.

## 3. 앱 전용 계정 만들기 (처음 한 번)

SYSTEM 계정으로 테이블을 만들면 실수로 시스템 객체를 건드릴 수 있어서 전용 계정을 써요.

1. SQL Developer(또는 VS Code Oracle 확장)에서 새 접속을 만들어요.
   사용자 `system`, 비밀번호는 설치할 때 정한 것, 호스트 `localhost`, 포트 `1521`, **서비스 이름** `XEPDB1`(23ai는 `FREEPDB1`).
2. `data/sql/00_create_user.sql` 을 열어 `"여기에_비밀번호"` 를 원하는 비밀번호로 바꾼 뒤 실행(F5)해요.
   이 파일은 비밀번호를 적은 채로 커밋하지 마세요. 실행 후 원래대로 되돌리면 돼요.

## 4. `.env` 채우기

레포 맨 위에서 `.env.example` 을 복사해 `.env` 를 만들고 채워요.

```
DATA_SOURCE=oracle
ORACLE_USER=playlist
ORACLE_PASSWORD=3번에서_정한_비밀번호
ORACLE_DSN=localhost:1521/XEPDB1
```

`.env` 는 `.gitignore` 에 들어 있어서 `git add .` 를 해도 올라가지 않아요. 팀원마다 자기 PC의 `.env` 를 따로 가져요.
기상청 키(`KMA_SERVICE_KEY`)와 카카오 키(`KAKAO_JS_KEY`)도 여기에 넣어요. 노션에 평문으로 있던 기상청 키는 새로 발급받는 걸 추천해요.

## 5. 테이블 만들기 + CSV 적재

```bash
pip install -r server/requirements.txt
python -m server.load_data
```

이렇게 나오면 성공이에요.

```
접속: playlist@localhost:1521/XEPDB1
  01_create_tables.sql 실행 완료
  02_create_bike_routes.sql 실행 완료
  SPORT: 25행
  PLACE: 443행
  PLACE_SPORT: 500행
  PARKING: 739행
  TOILET: 2716행
  BIKE_ROUTE: 9행
  BIKE_ROUTE_POINT: 72행
```

- 데이터가 바뀌어서 다시 넣고 싶으면: `python -m server.load_data --no-create` (테이블은 두고 행만 지우고 다시 넣음)
- 테이블 구조가 바뀌었으면: `python -m server.load_data --reset` (전부 지우고 처음부터)

SQL Developer의 "데이터 임포트" 마법사로 CSV를 하나씩 넣어도 되지만, 빈 칸을 NULL로 넣고 숫자 컬럼을 맞추는 설정이 번거로워서 스크립트를 추천해요.

## 6. 서버 켜고 확인

```bash
uvicorn server.app.main:app --reload
```

- http://localhost:8000/api/health → `{"status":"ok","data_source":"oracle","place_count":443}` 이면 연결 성공
- http://localhost:8000/docs → 모든 API를 브라우저에서 눌러 볼 수 있어요
- http://localhost:8000 → 화면

서버는 DB를 매번 읽지 않고 60초 동안 메모리에 들고 있어요(`.env` 의 `CACHE_SECONDS`). DB를 고친 뒤 1분쯤 지나면 화면에 반영돼요.

## 7. 코드에서는 어떻게 연결되나요?

`server/app/db.py` 가 전부예요.

```python
pool = oracledb.create_pool(user=..., password=..., dsn=..., min=1, max=4)  # 연결을 미리 몇 개 만들어 둠

with pool.acquire() as conn:          # 연결 하나 빌려서
    with conn.cursor() as cur:        # 커서(SQL 실행기)로
        cur.execute("SELECT * FROM PLACE")
        rows = cur.fetchall()         # 결과를 튜플 목록으로 받음
```

값을 SQL에 넣을 때는 문자열을 이어 붙이지 말고 바인드 변수를 써요 (SQL 인젝션 방지).

```python
cur.execute("SELECT * FROM PLACE WHERE MUNICIPALITY = :m", {"m": "군산시"})
```

## 8. 자주 나는 오류

| 오류 | 원인과 해결 |
|---|---|
| `DPY-6005` / `ORA-12541` 연결 거부 | Oracle 서비스가 꺼져 있음. Windows 서비스에서 `OracleServiceXE`, `OracleOraDB21Home1TNSListener` 시작 |
| `DPY-6001` / `ORA-12514` 서비스 이름 모름 | DSN 끝의 서비스 이름이 틀림. `XEPDB1` ↔ `FREEPDB1` 확인 |
| `ORA-01017` | 사용자 이름이나 비밀번호가 틀림 (`.env` 확인) |
| `ORA-00955` 이미 있는 이름 | 테이블이 이미 있음. `--no-create` 또는 `--reset` 사용 |
| `ORA-01950` 테이블스페이스 권한 없음 | 계정 만들 때 `QUOTA UNLIMITED ON users` 가 빠짐. SYSTEM으로 `ALTER USER playlist QUOTA UNLIMITED ON users;` |
| `ORA-00001` 중복 | 같은 데이터를 두 번 넣음. `--no-create` 로 다시 넣기 |
| `.env 에 ORACLE_USER / ORACLE_PASSWORD 가 비어 있어요` | `.env` 파일 위치가 레포 맨 위가 아니거나 이름이 `.env.txt` 로 저장됨 |
