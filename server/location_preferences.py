"""기본 위치 설정: GPS 사용 여부와 고정 좌표를 회원 계정에 저장한다."""
from typing import Annotated, Literal
from fastapi import APIRouter, Request, Response
from pydantic import BaseModel, Field
from .app.db import get_pool
from .auth import current_id, write_guard
from .personalization import LocationInput, lock_owner, read_base_location

router = APIRouter(prefix='/api/me/location-preference', tags=['개인화·저장'])


class GpsPreference(BaseModel):
    model_config = {'extra': 'forbid'}
    kind: Literal['gps']


class FixedPreference(LocationInput):
    kind: Literal['fixed']


Preference = Annotated[GpsPreference | FixedPreference, Field(discriminator='kind')]


def read_preference(cur, user):
    cur.execute('SELECT LOCATION_MODE FROM USER_LOCATION_PREFERENCE WHERE USER_ID=:u', u=user)
    row = cur.fetchone()
    if row and row[0] == 'GPS':
        return {'kind': 'gps'}
    location = read_base_location(cur, user)
    return {'kind': 'fixed', **location} if location else None


@router.get('')
def get_preference(request: Request, response: Response):
    response.headers['Cache-Control'] = 'no-store'
    with get_pool().acquire() as conn, conn.cursor() as cur:
        return {'location': read_preference(cur, current_id(cur, request))}


@router.put('')
def set_preference(data: Preference, request: Request):
    write_guard(request)
    with get_pool().acquire() as conn, conn.cursor() as cur:
        user = current_id(cur, request)
        lock_owner(cur, user)
        if data.kind == 'fixed':
            cur.execute('''MERGE INTO USER_BASE_LOCATION t USING (SELECT :u USER_ID FROM dual) s
                ON (t.USER_ID=s.USER_ID)
                WHEN MATCHED THEN UPDATE SET t.NAME=:name,t.LATITUDE=:lat,t.LONGITUDE=:lng,t.UPDATED_AT=SYSTIMESTAMP
                WHEN NOT MATCHED THEN INSERT (USER_ID,NAME,LATITUDE,LONGITUDE) VALUES(s.USER_ID,:name,:lat,:lng)''',
                u=user, name=data.name, lat=data.lat, lng=data.lng)
        cur.execute('''MERGE INTO USER_LOCATION_PREFERENCE t USING (SELECT :u USER_ID FROM dual) s
            ON (t.USER_ID=s.USER_ID) WHEN MATCHED THEN UPDATE SET t.LOCATION_MODE=:location_mode
            WHEN NOT MATCHED THEN INSERT (USER_ID,LOCATION_MODE) VALUES(s.USER_ID,:location_mode)''',
            u=user, location_mode=data.kind.upper())
        result = read_preference(cur, user)
        conn.commit()
        return {'location': result}


@router.delete('')
def clear_preference(request: Request):
    write_guard(request)
    with get_pool().acquire() as conn, conn.cursor() as cur:
        user = current_id(cur, request)
        lock_owner(cur, user)
        cur.execute('DELETE FROM USER_LOCATION_PREFERENCE WHERE USER_ID=:u', u=user)
        cur.execute('DELETE FROM USER_BASE_LOCATION WHERE USER_ID=:u', u=user)
        conn.commit()
        return {'location': None}
