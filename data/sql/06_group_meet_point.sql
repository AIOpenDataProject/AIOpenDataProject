-- 06_group_meet_point.sql : 모임 장소를 지도에서 직접 고를 수 있게 하는 추가 변경 (2026-11-14)
-- 05_activity.sql 을 실행한 DB에 한 번만 실행한다. 기존 모임·회원 데이터는 그대로 남는다.
-- 등록된 시설을 고르면 지금처럼 PLACE_ID 를 쓰고, 지도에서 고르면 PLACE_ID 없이 위도·경도·위치 이름을 저장한다.

-- 1) 지도에서 고른 위치 칸 3개 추가
ALTER TABLE EXERCISE_GROUP ADD (
  MEET_LAT  NUMBER(9,6),
  MEET_LNG  NUMBER(9,6),
  MEET_NAME VARCHAR2(50 CHAR)
);

-- 2) 시설 ID 는 비워도 되게 바꾼다 (시설-종목 외래키는 PLACE_ID 가 있을 때만 검사된다)
ALTER TABLE EXERCISE_GROUP MODIFY (PLACE_ID NULL);

-- 3) 시설 ID 와 지도 위치 중 하나는 꼭 있어야 하고, 지도 위치는 한국 범위 좌표여야 한다
ALTER TABLE EXERCISE_GROUP ADD CONSTRAINT CK_GROUP_LOCATION CHECK (
  PLACE_ID IS NOT NULL
  OR (MEET_LAT BETWEEN 33 AND 39 AND MEET_LNG BETWEEN 124 AND 132 AND MEET_NAME IS NOT NULL)
);

-- 4) 지도 위치 모임도 실제 있는 종목만 쓰도록 종목 외래키 추가
ALTER TABLE EXERCISE_GROUP ADD CONSTRAINT FK_GROUP_SPORT FOREIGN KEY (SPORT_CODE) REFERENCES N_SPORT(SPORT_CODE);
