# 기존 정규화 Oracle DB 연결

이 React 통합본은 기존 PLAYLIST DB 구조를 그대로 사용한다. 현재 DB는 테이블 26개·호환 뷰 7개이며, 회원·모임·일정 데이터가 들어 있다. 이번 통합에서는 DDL·초기화·재적재를 실행하지 않았다.

## 개인 `.env`

```dotenv
DATA_SOURCE=oracle
ORACLE_SCHEMA_MODE=normalized
ORACLE_USER=playlist
ORACLE_PASSWORD=자신의_앱계정_비밀번호
ORACLE_DSN=localhost:1521/XEPDB1
```

비밀번호는 개인 `.env`에만 저장한다. 이 PC에는 기존 앱과 같은 DB 연결 설정을 준비했다. 브라우저는 DB에 직접 접속하지 않고 FastAPI를 통해 읽고 쓴다. 외부 기기에서는 실행 중인 서버의 공유 HTTPS 주소에 접속하면 같은 회원 DB로 로그인할 수 있다.

## 현재 저장 구조

- CSV 기반 정규화 저장: `N_SPORT`, `N_PLACE`, `N_PLACE_SPORT`와 운영시간·휴무·공원·주차·화장실·코스·경유지 테이블
- 호환 조회: `V_N_SPORT`, `V_N_PLACE`, `V_N_PLACE_SPORT`, `V_N_PARKING`, `V_N_TOILET`, `V_N_BIKE_ROUTE`, `V_N_BIKE_ROUTE_POINT`
- 회원: `APP_USER`, `USER_PROFILE`, `USER_SPORT_PREF`, `AUTH_SESSION`
- 장소 묶음: `N_SITE`, `N_SITE_PLACE`
- 활동: `EXERCISE_GROUP`, `GROUP_MEMBER`, `GROUP_INVITE`, `PERSONAL_SCHEDULE`, `SCHEDULE_SITE`, `SCHEDULE_ROUTE`

React 모임은 원본 `place_id`와 종목 코드를 사용하며 모임의 복합 외래키와 맞는다. 기존 사용자·모임·일정과 장소 묶음을 유지한다. `01_create_tables.sql`, `02_create_bike_routes.sql`, `99_drop_all.sql`, `server/load_data.py`는 원본 레거시 도구로 남아 있으나 현재 정규화 DB를 연결하기 위해 실행할 파일이 아니다.

## 검증

```powershell
.\.venv\Scripts\python.exe -m server.normalize_data --validate
.\.venv\Scripts\python.exe -m server.verify_integration
.\.venv\Scripts\python.exe -m server.verify_activity
```

새로운 빈 DB를 별도로 구축해야 한다면 `data/sql/03_normalized_schema.sql`, `04_members.sql`, `05_activity.sql`과 장소 묶음 적재까지 포함한 별도 초기 구축 절차가 필요하다. 현재 데이터가 있는 DB에서 `--reset`, DROP 또는 전체 재적재를 실행하지 않는다. CSV를 나중에 변경할 경우 회원과 활동 데이터를 보존하는 별도 이관 절차로 반영한다.

1NF~5NF 판단은 기존에 문서화한 업무의 FD/MVD/JD 규칙을 전제로 유지한다. 일정 대상 상호 배제, 호스트 참여 행 존재 등은 API 트랜잭션이 추가로 보장한다. 테스트 통과만으로 모든 미래 업무 규칙의 5NF가 자동 증명되는 것은 아니다.

## DB에 연결되지 않을 때

Oracle 접속 정보가 없거나 DB가 꺼져 있으면 `server/app/repository.py`가 `data/clean/db_*.csv`를 대신 읽는다(API 응답 모양 동일). 로그인·모임 API는 `503 DB_UNAVAILABLE`을 돌려주고, 화면에서는 **로그인 없이 둘러보기**로 조회 기능만 쓸 수 있다. 자세한 내용은 [실행 가이드](실행_가이드.md)를 참고한다.
