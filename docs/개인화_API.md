> 2026-11-24 추가: 마커 `memo`, GPS/고정 위치 설정 `/api/me/location-preference`, 즐겨찾기 전체 삭제 `DELETE /api/me/saved-places`가 연결됐다. SQL 10을 함께 적용한다. [최종 통합 문서](최종_프론트_DB_통합.md) 참고.

# 회원별 마커·기본 위치·저장 장소 API

모든 API는 로그인 쿠키로 회원을 확인한다. 요청에 회원 ID를 보내지 않는다.
화면 담당 A·C가 기존 `fetch` 래퍼와 `credentials: 'same-origin'`으로 연결한다.
관심 종목은 기존 `PUT /api/auth/interests`와 `GET /api/auth/me`를 사용한다.

## ② 지도 마커

| 동작 | 메서드와 경로 | 요청 본문 |
|---|---|---|
| 목록 | `GET /api/me/markers` | 없음 |
| 추가 | `POST /api/me/markers` | `name`, `lat`, `lng` |
| 수정 | `PUT /api/me/markers/{id}` | `name`, `lat`, `lng` 전체 |
| 삭제 | `DELETE /api/me/markers/{id}` | 없음 |

위치 입력 예시

```json
{"name":"학교 정문","lat":35.82,"lng":127.1}
```

목록은 `{"items":[...]}`, 추가·수정은 `{"marker":{...}}`로 반환한다.
마커에는 `id`, `name`, `lat`, `lng`, `createdAt`, `updatedAt`이 포함된다.
목록은 최근 생성 순이다. 타인의 마커를 수정·삭제하면 404를 반환한다.

## ⑤ 기본 위치

| 동작 | 메서드와 경로 | 요청 본문 |
|---|---|---|
| 조회 | `GET /api/me/base-location` | 없음 |
| 설정·변경 | `PUT /api/me/base-location` | `name`, `lat`, `lng` |
| 초기화 | `DELETE /api/me/base-location` | 없음 |

응답은 `{"location":{"name":"학교","lat":35.82,"lng":127.1,"updatedAt":"...+09:00"}}`이다.
설정이 없거나 초기화하면 `{"location":null}`을 반환한다.
기존 React 기준 위치의 이름은 `label`이므로, 화면에서 `location.name`을 `label`에 대응시킨다.
조회한 좌표를 기존 날씨·추천 API에 전달하면 해당 위치 기준으로 계산할 수 있다.
저장한 기본 위치와 마커는 별개의 정보다. 마커를 삭제해도 기본 위치는 유지된다.

## ⑥ 저장한 장소·종목 및 자전거 코스

| 동작 | 메서드와 경로 |
|---|---|
| 통합 목록 | `GET /api/me/saved-places` |
| 장소·종목 저장 | `PUT /api/me/saved-places/{placeId}/{sportCode}` |
| 장소·종목 해제 | `DELETE /api/me/saved-places/{placeId}/{sportCode}` |
| 자전거 코스 저장 | `PUT /api/me/saved-routes/{routeId}` |
| 자전거 코스 해제 | `DELETE /api/me/saved-routes/{routeId}` |

저장·해제에는 JSON 본문이 필요하지 않고 `{"status":"ok"}`를 반환한다.
같은 항목의 반복 저장은 한 행으로 유지하며, 이미 해제된 항목의 해제도 성공한다.
다른 회원에게 저장된 동일 항목은 영향을 받지 않는다.

통합 목록 예시

```json
{
  "items": [
    {
      "key": "PARK_018247:RUNNING",
      "kind": "PLACE",
      "placeId": "PARK_018247",
      "sportCode": "RUNNING",
      "routeId": null,
      "savedAt": "2026-11-16T15:30:00+09:00"
    },
    {
      "key": "ROUTE_1:CYCLING",
      "kind": "ROUTE",
      "placeId": "ROUTE_1",
      "sportCode": "CYCLING",
      "routeId": 1,
      "savedAt": "2026-11-16T15:29:00+09:00"
    }
  ]
}
```

`items.map(item => item.key)`는 기존 React의 `saved` 배열과 같은 형식이다.
시설 이름·추천 점수는 기존 시설·추천 API의 데이터와 `key`로 연결한다.
기존 브라우저 `localStorage`의 저장 목록은 해당 회원으로 로그인한 상태에서 각 항목에 PUT하면 중복 없이 합칠 수 있다.
서버는 브라우저 저장소를 직접 읽지 않으므로, 기존 목록 이전과 저장 탭 배치는 화면 연결 시 처리한다.

## 검증 규칙과 DB 적용

- 위치 이름은 앞뒤 공백을 제거한 뒤 1~100자여야 한다.
- 위도는 -90~90, 경도는 -180~180이며 NaN·무한대는 허용하지 않는다.
- 시설 저장은 실제 존재하는 장소·종목 조합만, 코스 저장은 실제 존재하는 코스만 허용한다.
- 비로그인 요청은 401, 잘못된 입력은 400, 없는 마커·시설·코스는 404다.
- 조회 응답은 `Cache-Control: no-store`로 회원 데이터의 캐시 재사용을 막는다.
- SQL은 `data/sql/08_user_personalization.sql`을 기존 DB에 한 번 적용한다.
- 새 테이블은 `USER_BASE_LOCATION`, `USER_SAVED_MARKER`, `USER_SAVED_PLACE`, `USER_SAVED_ROUTE`다.
- 기본 위치·즐겨찾기의 첫 동시 저장은 회원 행 잠금으로 직렬화하여 중복을 방지한다.
