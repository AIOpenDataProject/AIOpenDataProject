-- 02_create_bike_routes.sql : 군산 자전거 추천코스 (2026-10-24 API 명세 결정)
-- 코스 9개(BIKE_ROUTE)와 코스별 경유지 72곳(BIKE_ROUTE_POINT).
-- 경유지를 순서대로 이으면 코스 선이 되지만, 실제 도로를 따라가는 좌표는 아님 → 지도에 점선 + "실제 도로 아님" 표시.
-- 적재 데이터: data/clean/db_bike_route.csv, db_bike_route_point.csv
--   (원본: 공용폴더 data/clean/gunsan/bike_routes_refined.csv, bike_route_points_refined.csv 의 컬럼명만 소문자로 바꿈)

CREATE TABLE BIKE_ROUTE (
    ROUTE_ID NUMBER(5) PRIMARY KEY,
    ROUTE_NAME VARCHAR2(200 CHAR) NOT NULL,
    DISTANCE_KM NUMBER(6,1),
    MUNICIPALITY VARCHAR2(30 CHAR) NOT NULL,
    ROUTE_PATH VARCHAR2(1000 CHAR)
);

CREATE TABLE BIKE_ROUTE_POINT (
    ROUTE_ID NUMBER(5) NOT NULL,
    POINT_ORDER NUMBER(3) NOT NULL,
    PLACE_NAME VARCHAR2(200 CHAR) NOT NULL,
    LATITUDE NUMBER(18,13) NOT NULL,
    LONGITUDE NUMBER(18,13) NOT NULL,
    PARCEL_ADDRESS VARCHAR2(500 CHAR),
    CONSTRAINT PK_BIKE_ROUTE_POINT PRIMARY KEY (ROUTE_ID, POINT_ORDER),
    CONSTRAINT FK_BRP_ROUTE FOREIGN KEY (ROUTE_ID) REFERENCES BIKE_ROUTE (ROUTE_ID)
);
