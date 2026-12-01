"""회원별 기본 위치·지도 마커·즐겨찾기. 모든 요청은 로그인한 본인 데이터만 다룬다."""
import uuid

from fastapi import APIRouter, HTTPException, Path, Request, Response
from pydantic import BaseModel, Field, field_validator

from .app.db import get_pool
from .auth import current_id, write_guard

router = APIRouter(prefix="/api/me", tags=["개인화·저장"])
KST_FORMAT = "'YYYY-MM-DD\"T\"HH24:MI:SSTZH:TZM'"


class LocationInput(BaseModel):
    model_config = {"extra": "forbid"}
    name: str = Field(min_length=1, max_length=100)
    lat: float = Field(ge=-90, le=90, allow_inf_nan=False)
    lng: float = Field(ge=-180, le=180, allow_inf_nan=False)

    @field_validator("name")
    @classmethod
    def trim_name(cls, value):
        value = value.strip()
        if not value:
            raise ValueError("위치 이름을 입력해 주세요.")
        return value


class BaseLocation(BaseModel):
    name: str
    lat: float
    lng: float
    updatedAt: str


class BaseLocationResult(BaseModel):
    location: BaseLocation | None


class MarkerInput(LocationInput):
    memo: str = Field(default='', max_length=200)


class Marker(BaseLocation):
    memo: str = ''
    id: str
    createdAt: str


class MarkerResult(BaseModel):
    marker: Marker


class MarkerList(BaseModel):
    items: list[Marker]


class SavedItem(BaseModel):
    key: str
    kind: str
    placeId: str
    sportCode: str
    routeId: int | None
    savedAt: str


class SavedList(BaseModel):
    items: list[SavedItem]


def lock_owner(cur, user_id):
    """최초 설정과 중복 저장 요청을 회원 단위로 직렬화한다."""
    cur.execute("SELECT USER_ID FROM APP_USER WHERE USER_ID=:u FOR UPDATE WAIT 5", u=user_id)
    if cur.fetchone() is None:
        raise HTTPException(401, "로그인이 필요합니다.")


def read_base_location(cur, user_id):
    cur.execute(
        f"""SELECT NAME,LATITUDE,LONGITUDE,
        TO_CHAR(UPDATED_AT AT TIME ZONE 'Asia/Seoul', {KST_FORMAT})
        FROM USER_BASE_LOCATION WHERE USER_ID=:u""", u=user_id,
    )
    row = cur.fetchone()
    return None if row is None else dict(zip(("name", "lat", "lng", "updatedAt"), row))


MARKER_SELECT = f"""SELECT MARKER_ID,NAME,LATITUDE,LONGITUDE,
    TO_CHAR(CREATED_AT AT TIME ZONE 'Asia/Seoul', {KST_FORMAT}),
    TO_CHAR(UPDATED_AT AT TIME ZONE 'Asia/Seoul', {KST_FORMAT}),
    MEMO FROM USER_SAVED_MARKER"""


def serialize_marker(row):
    result = dict(zip(("id", "name", "lat", "lng", "createdAt", "updatedAt", "memo"), row))
    result["memo"] = result.get("memo") or ""
    return result


def read_marker(cur, user_id, marker_id):
    cur.execute(MARKER_SELECT + " WHERE USER_ID=:u AND MARKER_ID=:id", u=user_id, id=marker_id)
    row = cur.fetchone()
    if row is None:
        raise HTTPException(404, "저장한 마커를 찾을 수 없습니다.")
    return serialize_marker(row)


@router.get("/base-location", response_model=BaseLocationResult)
def get_base_location(request: Request, response: Response):
    """설정이 없으면 location=null. 화면은 기본 기준 위치를 사용하면 된다."""
    response.headers["Cache-Control"] = "no-store"
    with get_pool().acquire() as conn, conn.cursor() as cur:
        user_id = current_id(cur, request)
        return {"location": read_base_location(cur, user_id)}


@router.put("/base-location", response_model=BaseLocationResult)
def set_base_location(data: LocationInput, request: Request, response: Response):
    write_guard(request)
    response.headers["Cache-Control"] = "no-store"
    with get_pool().acquire() as conn, conn.cursor() as cur:
        user_id = current_id(cur, request)
        lock_owner(cur, user_id)
        cur.execute(
            """MERGE INTO USER_BASE_LOCATION target
            USING (SELECT :u USER_ID FROM dual) source ON (target.USER_ID=source.USER_ID)
            WHEN MATCHED THEN UPDATE SET target.NAME=:name,target.LATITUDE=:lat,
                target.LONGITUDE=:lng,target.UPDATED_AT=SYSTIMESTAMP
            WHEN NOT MATCHED THEN INSERT (USER_ID,NAME,LATITUDE,LONGITUDE)
                VALUES (source.USER_ID,:name,:lat,:lng)""",
            u=user_id, name=data.name, lat=data.lat, lng=data.lng,
        )
        result = read_base_location(cur, user_id)
        conn.commit()
        return {"location": result}


@router.delete("/base-location", response_model=BaseLocationResult)
def clear_base_location(request: Request):
    write_guard(request)
    with get_pool().acquire() as conn, conn.cursor() as cur:
        user_id = current_id(cur, request)
        lock_owner(cur, user_id)
        cur.execute("DELETE FROM USER_BASE_LOCATION WHERE USER_ID=:u", u=user_id)
        conn.commit()
        return {"location": None}


@router.get("/markers", response_model=MarkerList)
def list_markers(request: Request, response: Response):
    response.headers["Cache-Control"] = "no-store"
    with get_pool().acquire() as conn, conn.cursor() as cur:
        user_id = current_id(cur, request)
        cur.execute(MARKER_SELECT + " WHERE USER_ID=:u ORDER BY CREATED_AT DESC,MARKER_ID", u=user_id)
        return {"items": [serialize_marker(row) for row in cur]}


@router.post("/markers", status_code=201, response_model=MarkerResult)
def create_marker(data: MarkerInput, request: Request, response: Response):
    write_guard(request)
    response.headers["Cache-Control"] = "no-store"
    with get_pool().acquire() as conn, conn.cursor() as cur:
        user_id = current_id(cur, request)
        marker_id = uuid.uuid4().hex
        cur.execute(
            """INSERT INTO USER_SAVED_MARKER (MARKER_ID,USER_ID,NAME,LATITUDE,LONGITUDE,MEMO)
            VALUES (:id,:u,:name,:lat,:lng,:memo)""",
            id=marker_id, u=user_id, name=data.name, lat=data.lat, lng=data.lng, memo=data.memo or None,
        )
        marker = read_marker(cur, user_id, marker_id)
        conn.commit()
        return {"marker": marker}


@router.put("/markers/{marker_id}", response_model=MarkerResult)
def update_marker(data: MarkerInput, request: Request, response: Response,
                  marker_id: str = Path(min_length=1, max_length=32)):
    write_guard(request)
    response.headers["Cache-Control"] = "no-store"
    with get_pool().acquire() as conn, conn.cursor() as cur:
        user_id = current_id(cur, request)
        cur.execute(
            """UPDATE USER_SAVED_MARKER SET NAME=:name,LATITUDE=:lat,LONGITUDE=:lng,MEMO=:memo,
            UPDATED_AT=SYSTIMESTAMP WHERE MARKER_ID=:id AND USER_ID=:u""",
            id=marker_id, u=user_id, name=data.name, lat=data.lat, lng=data.lng, memo=data.memo or None,
        )
        if cur.rowcount != 1:
            raise HTTPException(404, "저장한 마커를 찾을 수 없습니다.")
        marker = read_marker(cur, user_id, marker_id)
        conn.commit()
        return {"marker": marker}


@router.delete("/markers/{marker_id}")
def delete_marker(request: Request, marker_id: str = Path(min_length=1, max_length=32)):
    write_guard(request)
    with get_pool().acquire() as conn, conn.cursor() as cur:
        user_id = current_id(cur, request)
        cur.execute("DELETE FROM USER_SAVED_MARKER WHERE MARKER_ID=:id AND USER_ID=:u", id=marker_id, u=user_id)
        if cur.rowcount != 1:
            raise HTTPException(404, "저장한 마커를 찾을 수 없습니다.")
        conn.commit()
        return {"status": "ok"}


@router.get("/saved-places", response_model=SavedList)
def list_saved_places(request: Request, response: Response):
    """장소·종목과 자전거 코스를 함께 반환한다. key는 기존 React keyOf 형식이다."""
    response.headers["Cache-Control"] = "no-store"
    with get_pool().acquire() as conn, conn.cursor() as cur:
        user_id = current_id(cur, request)
        cur.execute(
            f"""SELECT KIND,PLACE_ID,SPORT_CODE,ROUTE_ID,
            TO_CHAR(SAVED_AT AT TIME ZONE 'Asia/Seoul', {KST_FORMAT})
            FROM (
                SELECT 'PLACE' KIND,PLACE_ID,SPORT_CODE,CAST(NULL AS NUMBER) ROUTE_ID,SAVED_AT
                FROM USER_SAVED_PLACE WHERE USER_ID=:u
                UNION ALL
                SELECT 'ROUTE','ROUTE_' || TO_CHAR(ROUTE_ID,'FM99999'),'CYCLING',ROUTE_ID,SAVED_AT
                FROM USER_SAVED_ROUTE WHERE USER_ID=:u
            ) ORDER BY SAVED_AT DESC,KIND,PLACE_ID,SPORT_CODE""", u=user_id,
        )
        items = []
        for kind, place_id, sport_code, route_id, saved_at in cur:
            items.append(dict(key=place_id + ":" + sport_code, kind=kind, placeId=place_id,
                              sportCode=sport_code, routeId=route_id, savedAt=saved_at))
        return {"items": items}


@router.put("/saved-places/{place_id}/{sport_code}")
def save_place(request: Request, place_id: str = Path(min_length=1, max_length=32),
               sport_code: str = Path(min_length=1, max_length=32)):
    """같은 장소·종목을 여러 번 저장해도 회원별 한 행만 유지한다."""
    write_guard(request)
    with get_pool().acquire() as conn, conn.cursor() as cur:
        user_id = current_id(cur, request)
        lock_owner(cur, user_id)
        cur.execute("SELECT COUNT(*) FROM N_PLACE_SPORT WHERE PLACE_ID=:p AND SPORT_CODE=:s", p=place_id, s=sport_code)
        if not cur.fetchone()[0]:
            raise HTTPException(404, "존재하는 장소와 운동 종목 조합을 골라 주세요.")
        cur.execute(
            """MERGE INTO USER_SAVED_PLACE target
            USING (SELECT :u USER_ID,:p PLACE_ID,:s SPORT_CODE FROM dual) source
            ON (target.USER_ID=source.USER_ID AND target.PLACE_ID=source.PLACE_ID AND target.SPORT_CODE=source.SPORT_CODE)
            WHEN NOT MATCHED THEN INSERT (USER_ID,PLACE_ID,SPORT_CODE)
            VALUES (source.USER_ID,source.PLACE_ID,source.SPORT_CODE)""",
            u=user_id, p=place_id, s=sport_code,
        )
        conn.commit()
        return {"status": "ok"}


@router.delete('/saved-places')
def clear_saved_places(request: Request):
    """설정의 전체 삭제. 장소와 코스를 한 트랜잭션으로 지운다."""
    write_guard(request)
    with get_pool().acquire() as conn, conn.cursor() as cur:
        user_id = current_id(cur, request)
        lock_owner(cur, user_id)
        cur.execute('DELETE FROM USER_SAVED_PLACE WHERE USER_ID=:u', u=user_id)
        cur.execute('DELETE FROM USER_SAVED_ROUTE WHERE USER_ID=:u', u=user_id)
        conn.commit()
        return {'status': 'ok'}


@router.delete("/saved-places/{place_id}/{sport_code}")
def unsave_place(request: Request, place_id: str = Path(min_length=1, max_length=32),
                 sport_code: str = Path(min_length=1, max_length=32)):
    write_guard(request)
    with get_pool().acquire() as conn, conn.cursor() as cur:
        user_id = current_id(cur, request)
        lock_owner(cur, user_id)
        cur.execute("DELETE FROM USER_SAVED_PLACE WHERE USER_ID=:u AND PLACE_ID=:p AND SPORT_CODE=:s",
                    u=user_id, p=place_id, s=sport_code)
        conn.commit()
        return {"status": "ok"}


@router.put("/saved-routes/{route_id}")
def save_route(request: Request, route_id: int = Path(ge=1, le=99999)):
    write_guard(request)
    with get_pool().acquire() as conn, conn.cursor() as cur:
        user_id = current_id(cur, request)
        lock_owner(cur, user_id)
        cur.execute("SELECT COUNT(*) FROM N_BIKE_ROUTE WHERE ROUTE_ID=:r", r=route_id)
        if not cur.fetchone()[0]:
            raise HTTPException(404, "존재하는 자전거 코스를 골라 주세요.")
        cur.execute(
            """MERGE INTO USER_SAVED_ROUTE target
            USING (SELECT :u USER_ID,:r ROUTE_ID FROM dual) source
            ON (target.USER_ID=source.USER_ID AND target.ROUTE_ID=source.ROUTE_ID)
            WHEN NOT MATCHED THEN INSERT (USER_ID,ROUTE_ID) VALUES (source.USER_ID,source.ROUTE_ID)""",
            u=user_id, r=route_id,
        )
        conn.commit()
        return {"status": "ok"}


@router.delete("/saved-routes/{route_id}")
def unsave_route(request: Request, route_id: int = Path(ge=1, le=99999)):
    write_guard(request)
    with get_pool().acquire() as conn, conn.cursor() as cur:
        user_id = current_id(cur, request)
        lock_owner(cur, user_id)
        cur.execute("DELETE FROM USER_SAVED_ROUTE WHERE USER_ID=:u AND ROUTE_ID=:r", u=user_id, r=route_id)
        conn.commit()
        return {"status": "ok"}
